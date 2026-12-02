import { useEffect } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { Controller, useFieldArray, useForm, useWatch, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { FormTextField } from '../../components/form/FormTextField';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError, useGetAccountsQuery } from '../../services/api';
import { useGetInventoryItemsQuery } from '../../services/inventoryApi';
import { useCreatePurchaseMutation, useGetSuppliersQuery } from '../../services/suppliersApi';
import type { InventoryItem } from '../../types/inventory';
import { formatMoney } from '../../utils/format';
import { formatQty } from '../inventory/inventoryFormat';
import { purchaseSchema, todayIso, type PurchaseFormValues } from './supplierSchemas';
import { ItemPicker, SupplierBalanceText } from './shared';

type FormControl = Control<PurchaseFormValues, unknown, z.output<typeof purchaseSchema>>;

const emptyLine = { itemId: '', trackingMode: 'quantity' as const, quantity: '', unitId: '', rollLength: '', unitPrice: '' };

const lineTotalOf = (l: PurchaseFormValues['lines'][number]) => (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0);

function PurchaseLineRow({
  index,
  control,
  items,
  usedIds,
  canRemove,
  onRemove,
  onItemChange,
}: {
  index: number;
  control: FormControl;
  items: InventoryItem[];
  usedIds: string[];
  canRemove: boolean;
  onRemove: () => void;
  onItemChange: (item: InventoryItem | undefined) => void;
}) {
  const { t } = useTranslation();
  const line = useWatch({ control, name: `lines.${index}` });
  const item = items.find((i) => String(i.id) === line?.itemId);
  const isRoll = item?.trackingMode === 'roll';
  const factor = !item ? 0 : isRoll ? Number(line.rollLength) || 0 : line.unitId === String(item.baseUnitId) ? 1 : item.conversions.find((c) => String(c.unitId) === line.unitId)?.factor ?? 0;
  const baseQty = (Number(line?.quantity) || 0) * factor;

  return (
    <Box sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 3 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <Typography sx={{ fontWeight: 800, color: 'text.secondary', pt: 1, width: 20 }}>{index + 1}</Typography>
        <Box sx={{ flex: 1 }}>
          <Controller
            name={`lines.${index}.itemId`}
            control={control}
            render={({ field, fieldState }) => (
              <ItemPicker
                items={items}
                value={field.value}
                disabledIds={usedIds}
                label={t('inventory.item')}
                error={fieldState.error?.message}
                onChange={(id) => {
                  field.onChange(id);
                  onItemChange(items.find((i) => String(i.id) === id));
                }}
              />
            )}
          />
        </Box>
        <IconButton onClick={onRemove} disabled={!canRemove} aria-label={t('common.delete')}>
          <DeleteOutlineRounded />
        </IconButton>
      </Stack>

      {item && (
        <Box sx={{ display: 'grid', gap: 1.5, mt: 1.5, ps: { sm: 3.5 }, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
          {isRoll ? (
            <>
              <FormTextField control={control} name={`lines.${index}.quantity`} kind="money" label={t('inventory.rollCount')} />
              <FormTextField control={control} name={`lines.${index}.rollLength`} kind="money" label={t('inventory.rollLength', { unit: item.baseUnitName })} />
              <FormTextField control={control} name={`lines.${index}.unitPrice`} kind="money" label={t('suppliers.pricePerRoll')} />
            </>
          ) : (
            <>
              <FormTextField control={control} name={`lines.${index}.quantity`} kind="money" label={t('inventory.quantity')} />
              <FormTextField control={control} name={`lines.${index}.unitId`} select label={t('inventory.unit')}>
                {[{ unitId: item.baseUnitId, unitName: item.baseUnitName, factor: 1 }, ...item.conversions].map((u) => (
                  <MenuItem key={u.unitId} value={String(u.unitId)}>
                    {u.unitName}
                    {u.factor !== 1 && ` (${formatQty(u.factor)} ${item.baseUnitName})`}
                  </MenuItem>
                ))}
              </FormTextField>
              <FormTextField control={control} name={`lines.${index}.unitPrice`} kind="money" label={t('suppliers.unitPrice')} />
            </>
          )}
          <Stack sx={{ justifyContent: 'center', alignItems: { xs: 'flex-start', md: 'flex-end' }, gridColumn: { xs: '1 / -1', md: 'auto' } }}>
            <Typography variant="caption" color="text.secondary">{t('suppliers.lineTotal')}</Typography>
            <Typography sx={{ fontWeight: 800 }}>{formatMoney(lineTotalOf(line))}</Typography>
          </Stack>
          {baseQty > 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ gridColumn: '1 / -1' }}>
              {t('suppliers.addsToStock', { qty: formatQty(baseQty, item.baseUnitDecimals), unit: item.baseUnitName })}
              {isRoll && ` — ${t('suppliers.newRolls', { count: Number(line.quantity) || 0 })}`}
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
}

export default function PurchaseFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [params] = useSearchParams();
  const presetSupplier = params.get('supplierId') ?? '';

  const { data: suppliers = [] } = useGetSuppliersQuery();
  const { data: items = [] } = useGetInventoryItemsQuery();
  const { data: accounts = [] } = useGetAccountsQuery();
  const [createPurchase, { isLoading }] = useCreatePurchaseMutation();

  const { control, handleSubmit, setValue, setError, formState } = useForm<PurchaseFormValues, unknown, z.output<typeof purchaseSchema>>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: {
      supplierId: presetSupplier,
      supplierInvoiceNo: '',
      date: todayIso(),
      lines: [emptyLine],
      discount: '',
      paidNow: '',
      accountId: '1',
      notes: '',
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });

  const [supplierId, lines, discountRaw, paidRaw] = useWatch({ control, name: ['supplierId', 'lines', 'discount', 'paidNow'] });
  const supplier = suppliers.find((s) => String(s.id) === supplierId);
  const subtotal = (lines ?? []).reduce((s, l) => s + lineTotalOf(l), 0);
  const discount = Number(discountRaw) || 0;
  const total = Math.max(subtotal - discount, 0);
  const paid = Number(paidRaw) || 0;
  const remaining = total - paid;

  useEffect(() => {
    if (presetSupplier) setValue('supplierId', presetSupplier);
  }, [presetSupplier, setValue]);

  const submit = handleSubmit(async (values) => {
    try {
      const purchase = await createPurchase(values).unwrap();
      dispatch(showToast(t('suppliers.purchaseSaved', { number: purchase.number })));
      navigate(`/purchases/${purchase.id}`, { replace: true });
    } catch (err) {
      const e = toApiError(err);
      if (e.fieldErrors) Object.entries(e.fieldErrors).forEach(([f, m]) => setError(f as never, { message: m }));
      else setError('root', { message: e.message });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  return (
    <Box component="form" onSubmit={submit} noValidate>
      <Button component={RouterLink} to={supplier ? `/suppliers/${supplier.id}` : '/suppliers'} startIcon={<ArrowForwardRounded />} color="inherit" sx={{ mb: 2 }}>
        {supplier ? supplier.name : t('nav.suppliers')}
      </Button>
      <PageHeader title={t('suppliers.newPurchase')} subtitle={t('suppliers.purchaseSubtitle')} />

      {(formState.errors.root?.message || formState.errors.lines?.root?.message || formState.errors.lines?.message) && (
        <Alert severity="error" sx={{ mb: 2.5 }}>
          {formState.errors.root?.message ?? formState.errors.lines?.root?.message ?? formState.errors.lines?.message}
        </Alert>
      )}

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' }, alignItems: 'start' }}>
        <Stack spacing={2.5}>
          <Card>
            <CardContent sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr 1fr' } }}>
              <FormTextField control={control} name="supplierId" select required label={t('suppliers.supplier')}>
                {suppliers.filter((s) => s.isActive).map((s) => (
                  <MenuItem key={s.id} value={String(s.id)}>{s.name}</MenuItem>
                ))}
              </FormTextField>
              <FormTextField control={control} name="supplierInvoiceNo" label={t('suppliers.supplierInvoiceNo')} />
              <FormTextField control={control} name="date" type="date" label={t('payment.date')} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayIso() } }} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={t('suppliers.items')} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={1.5}>
                {fields.map((f, index) => (
                  <PurchaseLineRow
                    key={f.id}
                    index={index}
                    control={control}
                    items={items}
                    usedIds={(lines ?? []).map((l) => l.itemId).filter(Boolean)}
                    canRemove={fields.length > 1}
                    onRemove={() => remove(index)}
                    onItemChange={(item) => {
                      setValue(`lines.${index}.trackingMode`, item?.trackingMode ?? 'quantity');
                      // Default to the largest purchase unit (رزمة) — suppliers sell in bulk.
                      const largest = item?.conversions.slice().sort((a, b) => b.factor - a.factor)[0];
                      setValue(`lines.${index}.unitId`, item ? String(largest?.unitId ?? item.baseUnitId) : '');
                    }}
                  />
                ))}
              </Stack>
              <Button startIcon={<AddRounded />} sx={{ mt: 1.5 }} onClick={() => append(emptyLine)}>
                {t('suppliers.addLine')}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <FormTextField control={control} name="notes" label={t('customerForm.notes')} multiline minRows={2} />
            </CardContent>
          </Card>
        </Stack>

        {/* Totals & payment */}
        <Card sx={{ position: { lg: 'sticky' }, top: { lg: 88 } }}>
          <CardHeader title={t('suppliers.summary')} slotProps={{ title: { variant: 'h6' } }} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={1.5}>
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography color="text.secondary">{t('suppliers.subtotal')}</Typography>
                <Typography sx={{ fontWeight: 700 }}>{formatMoney(subtotal)}</Typography>
              </Stack>
              <FormTextField control={control} name="discount" kind="money" label={t('suppliers.discount')} placeholder="0" />
              <Stack direction="row" sx={{ justifyContent: 'space-between', p: 1.5, borderRadius: 2, bgcolor: 'background.default' }}>
                <Typography sx={{ fontWeight: 800 }}>{t('orders.total')}</Typography>
                <Typography variant="h6" color="primary.main">{formatMoney(total)}</Typography>
              </Stack>
              <Divider />
              <FormTextField
                control={control}
                name="paidNow"
                kind="money"
                label={t('suppliers.paidNow')}
                placeholder="0"
                helperText={t('suppliers.paidNowHint')}
              />
              <Stack direction="row" spacing={1}>
                <Button size="small" variant="outlined" onClick={() => setValue('paidNow', String(Math.round(total * 100) / 100), { shouldValidate: true })}>
                  {t('suppliers.payAll')}
                </Button>
                <Button size="small" variant="outlined" color="inherit" onClick={() => setValue('paidNow', '', { shouldValidate: true })}>
                  {t('suppliers.onCredit')}
                </Button>
              </Stack>
              {paid > 0 && (
                <FormTextField control={control} name="accountId" select label={t('suppliers.payFrom')}>
                  {accounts.map((a) => (
                    <MenuItem key={a.id} value={String(a.id)}>{a.name} — {formatMoney(a.balance)}</MenuItem>
                  ))}
                </FormTextField>
              )}
              {paid > total + 0.001 && <Alert severity="error">{t('suppliers.paidMoreThanTotal')}</Alert>}
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography sx={{ fontWeight: 700 }}>{t('suppliers.remainingOnUs')}</Typography>
                <Typography sx={{ fontWeight: 800, color: remaining > 0 ? 'error.main' : 'success.main' }}>{formatMoney(Math.max(remaining, 0))}</Typography>
              </Stack>
              {supplier && (
                <Stack spacing={0.5} sx={{ p: 1.5, borderRadius: 2, border: 1, borderColor: 'divider' }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">{t('suppliers.balanceBefore')}</Typography>
                    <SupplierBalanceText value={supplier.balance} />
                  </Stack>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{t('suppliers.balanceAfterInvoice')}</Typography>
                    <SupplierBalanceText value={supplier.balance + remaining} />
                  </Stack>
                </Stack>
              )}
              <Button type="submit" variant="contained" size="large" loading={isLoading} disabled={paid > total + 0.001}>
                {t('suppliers.savePurchase')}
              </Button>
              <Typography variant="caption" color="text.secondary">{t('suppliers.saveHint')}</Typography>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    </Box>
  );
}
