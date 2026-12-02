import { useEffect } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { useTranslation } from 'react-i18next';
import { FormTextField } from '../../components/form/FormTextField';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError, useGetAccountsQuery } from '../../services/api';
import { useGetInventoryItemsQuery, useGetItemRollsQuery } from '../../services/inventoryApi';
import {
  useCreatePurchaseReturnMutation,
  useCreateSupplierMutation,
  useCreateSupplierPaymentMutation,
  useGetPurchasesQuery,
  useUpdateSupplierMutation,
} from '../../services/suppliersApi';
import type { InventoryItem } from '../../types/inventory';
import type { Supplier } from '../../types/suppliers';
import { formatMoney } from '../../utils/format';
import { formatQty } from '../inventory/inventoryFormat';
import {
  emptySupplierForm,
  purchaseReturnSchema,
  supplierPaymentSchema,
  supplierSchema,
  todayIso,
  type PurchaseReturnFormValues,
  type SupplierFormValues,
  type SupplierPaymentFormValues,
} from './supplierSchemas';
import { ItemPicker, SupplierBalanceText } from './shared';

function useDialogLayout() {
  const theme = useTheme();
  return useMediaQuery(theme.breakpoints.down('sm'));
}

const applyErrors = (err: unknown, setError: (name: never, e: { message: string }) => void) => {
  const e = toApiError(err);
  if (e.fieldErrors) Object.entries(e.fieldErrors).forEach(([f, message]) => setError(f as never, { message }));
  else setError('root' as never, { message: e.message });
};

// ============================================================================ supplier form

export function SupplierFormDialog({
  open,
  onClose,
  supplier,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  supplier?: Supplier | null;
  onSaved?: (s: Supplier) => void;
}) {
  const { t } = useTranslation();
  const fullScreen = useDialogLayout();
  const dispatch = useAppDispatch();
  const isEdit = Boolean(supplier);
  const [createSupplier, createState] = useCreateSupplierMutation();
  const [updateSupplier, updateState] = useUpdateSupplierMutation();
  const saving = createState.isLoading || updateState.isLoading;

  const { control, handleSubmit, reset, setError, formState } = useForm<SupplierFormValues, unknown, z.output<typeof supplierSchema>>({
    resolver: zodResolver(supplierSchema),
    defaultValues: emptySupplierForm,
  });

  useEffect(() => {
    if (!open) return;
    reset(
      supplier
        ? { ...emptySupplierForm, name: supplier.name, phone: supplier.phone, phone2: supplier.phone2 ?? '', address: supplier.address ?? '', notes: supplier.notes ?? '' }
        : emptySupplierForm,
    );
  }, [open, supplier, reset]);

  const submit = handleSubmit(async ({ openingBalance, openingBalanceDirection, ...data }) => {
    try {
      const saved = isEdit
        ? await updateSupplier({ id: supplier!.id, data }).unwrap()
        : await createSupplier({ ...data, openingBalance, openingBalanceDirection }).unwrap();
      dispatch(showToast(isEdit ? t('customerForm.updated') : t('suppliers.created')));
      onSaved?.(saved);
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  return (
    <Dialog open={open} onClose={() => !saving && onClose()} fullScreen={fullScreen} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={submit} noValidate>
        <DialogTitle sx={{ fontWeight: 700 }}>{isEdit ? t('suppliers.editTitle') : t('suppliers.addTitle')}</DialogTitle>
        <DialogContent dividers>
          {formState.errors.root?.message && <Alert severity="error" sx={{ mb: 2 }}>{formState.errors.root.message}</Alert>}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormTextField control={control} name="name" label={t('suppliers.name')} required autoFocus sx={{ gridColumn: '1 / -1' }} />
            <FormTextField control={control} name="phone" kind="phone" label={t('suppliers.phone')} required />
            <FormTextField control={control} name="phone2" kind="phone" label={t('customerForm.phone2')} />
            <FormTextField control={control} name="address" label={t('customerForm.address')} sx={{ gridColumn: '1 / -1' }} />
            <FormTextField control={control} name="notes" label={t('customerForm.notes')} multiline minRows={2} sx={{ gridColumn: '1 / -1' }} />
          </Box>
          {!isEdit && (
            <>
              <Divider sx={{ my: 2.5 }} />
              <Typography variant="subtitle2">{t('customerForm.openingBalance')}</Typography>
              <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
                {t('suppliers.openingHint')}
              </Typography>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, alignItems: 'start' }}>
                <FormTextField control={control} name="openingBalance" kind="money" label={t('customerForm.amount')} placeholder="0" />
                <Controller
                  name="openingBalanceDirection"
                  control={control}
                  render={({ field }) => (
                    <RadioGroup value={field.value} onChange={(e) => field.onChange(e.target.value)}>
                      <FormControlLabel value="owes" control={<Radio size="small" />} label={t('suppliers.directionOwes')} />
                      <FormControlLabel value="credit" control={<Radio size="small" />} label={t('suppliers.directionCredit')} />
                    </RadioGroup>
                  )}
                />
              </Box>
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={saving}>{t('common.cancel')}</Button>
          <Button type="submit" variant="contained" loading={saving}>{isEdit ? t('common.saveChanges') : t('suppliers.add')}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

// ============================================================================ payment

export function SupplierPaymentDialog({
  open,
  onClose,
  supplier,
  purchaseId,
}: {
  open: boolean;
  onClose: () => void;
  supplier: Supplier;
  purchaseId?: number | null;
}) {
  const { t } = useTranslation();
  const fullScreen = useDialogLayout();
  const dispatch = useAppDispatch();
  const { data: accounts = [] } = useGetAccountsQuery(undefined, { skip: !open });
  const { data: purchases = [] } = useGetPurchasesQuery({ supplierId: supplier.id }, { skip: !open });
  const openPurchases = purchases.filter((p) => p.remaining > 0);
  const [pay, { isLoading }] = useCreateSupplierPaymentMutation();

  const defaults = (): SupplierPaymentFormValues => ({
    amount: '',
    accountId: '1',
    purchaseId: purchaseId ? String(purchaseId) : '',
    date: todayIso(),
    reference: '',
    notes: '',
  });
  const { control, handleSubmit, reset, setError, formState } = useForm<
    SupplierPaymentFormValues,
    unknown,
    z.output<typeof supplierPaymentSchema>
  >({ resolver: zodResolver(supplierPaymentSchema), defaultValues: defaults() });

  useEffect(() => {
    if (open) reset(defaults());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only on open
  }, [open, purchaseId]);

  const [amountRaw, purchaseIdRaw, accountIdRaw] = useWatch({ control, name: ['amount', 'purchaseId', 'accountId'] });
  const amount = Number(amountRaw) || 0;
  const selected = openPurchases.find((p) => String(p.id) === purchaseIdRaw);
  const account = accounts.find((a) => String(a.id) === accountIdRaw);

  const submit = handleSubmit(async (values) => {
    try {
      await pay({ supplierId: supplier.id, ...values }).unwrap();
      dispatch(showToast(t('suppliers.paymentSaved', { amount: formatMoney(values.amount) })));
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  return (
    <Dialog open={open} onClose={() => !isLoading && onClose()} fullScreen={fullScreen} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={submit} noValidate>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {t('suppliers.payTitle')}
          <Typography variant="body2" color="text.secondary">{supplier.name}</Typography>
        </DialogTitle>
        <DialogContent dividers>
          {formState.errors.root?.message && <Alert severity="error" sx={{ mb: 2 }}>{formState.errors.root.message}</Alert>}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormTextField control={control} name="amount" kind="money" label={t('payment.amount')} required autoFocus />
            <FormTextField control={control} name="accountId" select label={t('suppliers.payFrom')} required>
              {accounts.map((a) => (
                <MenuItem key={a.id} value={String(a.id)}>
                  {a.name} — {formatMoney(a.balance)}
                </MenuItem>
              ))}
            </FormTextField>
            <FormTextField
              control={control}
              name="purchaseId"
              select
              label={t('suppliers.onInvoice')}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
              helperText={selected ? t('suppliers.invoiceRemaining', { amount: formatMoney(selected.remaining) }) : t('suppliers.onAccountHint')}
              sx={{ gridColumn: '1 / -1' }}
            >
              <MenuItem value="">{t('payment.onAccount')}</MenuItem>
              {openPurchases.map((p) => (
                <MenuItem key={p.id} value={String(p.id)}>
                  {p.number} — {t('orders.remaining')} {formatMoney(p.remaining)}
                </MenuItem>
              ))}
            </FormTextField>
            <FormTextField control={control} name="date" type="date" label={t('payment.date')} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayIso() } }} />
            <FormTextField control={control} name="reference" label={t('payment.reference')} />
            <FormTextField control={control} name="notes" label={t('customerForm.notes')} sx={{ gridColumn: '1 / -1' }} />
          </Box>
          {account && amount > account.balance && (
            <Alert severity="warning" sx={{ mt: 2 }}>{t('suppliers.accountInsufficient', { balance: formatMoney(account.balance) })}</Alert>
          )}
          <Stack spacing={1} sx={{ mt: 2.5, p: 2, borderRadius: 3, bgcolor: 'background.default', border: 1, borderColor: 'divider' }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2" color="text.secondary">{t('payment.currentBalance')}</Typography>
              <SupplierBalanceText value={supplier.balance} />
            </Stack>
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{t('payment.balanceAfter')}</Typography>
              <SupplierBalanceText value={supplier.balance - amount} />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={isLoading}>{t('common.cancel')}</Button>
          <Button type="submit" variant="contained" color="secondary" loading={isLoading}>{t('suppliers.paySubmit')}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

// ============================================================================ return

function ReturnLine({
  index,
  control,
  items,
  usedIds,
  onRemove,
  canRemove,
  setValue,
}: {
  index: number;
  control: ReturnType<typeof useForm<PurchaseReturnFormValues, unknown, z.output<typeof purchaseReturnSchema>>>['control'];
  items: InventoryItem[];
  usedIds: string[];
  onRemove: () => void;
  canRemove: boolean;
  setValue: (name: `lines.${number}.${'trackingMode' | 'unitId' | 'rollId'}`, value: string) => void;
}) {
  const { t } = useTranslation();
  const line = useWatch({ control, name: `lines.${index}` });
  const item = items.find((i) => String(i.id) === line?.itemId);
  const { data: rolls = [] } = useGetItemRollsQuery(item?.id ?? 0, { skip: !item || item.trackingMode !== 'roll' });
  const openRolls = rolls.filter((r) => r.status === 'open');

  return (
    <Box sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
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
                  const next = items.find((i) => String(i.id) === id);
                  setValue(`lines.${index}.trackingMode`, next?.trackingMode ?? 'quantity');
                  setValue(`lines.${index}.unitId`, next ? String(next.baseUnitId) : '');
                  setValue(`lines.${index}.rollId`, '');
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
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 1fr', sm: '1.4fr 1fr 1fr' }, mt: 1.5 }}>
          {item.trackingMode === 'roll' ? (
            <>
              <FormTextField control={control} name={`lines.${index}.rollId`} select label={t('inventory.roll')}>
                {openRolls.map((r) => (
                  <MenuItem key={r.id} value={String(r.id)}>
                    {r.code} — {formatQty(r.remaining, 2)} {item.baseUnitName}
                  </MenuItem>
                ))}
              </FormTextField>
              <FormTextField control={control} name={`lines.${index}.length`} kind="money" label={t('inventory.length', { unit: item.baseUnitName })} />
              <FormTextField control={control} name={`lines.${index}.unitPrice`} kind="money" label={t('suppliers.pricePer', { unit: item.baseUnitName })} />
            </>
          ) : (
            <>
              <FormTextField control={control} name={`lines.${index}.unitId`} select label={t('inventory.unit')}>
                {[{ unitId: item.baseUnitId, unitName: item.baseUnitName }, ...item.conversions].map((u) => (
                  <MenuItem key={u.unitId} value={String(u.unitId)}>{u.unitName}</MenuItem>
                ))}
              </FormTextField>
              <FormTextField control={control} name={`lines.${index}.quantity`} kind="money" label={t('inventory.quantity')} />
              <FormTextField control={control} name={`lines.${index}.unitPrice`} kind="money" label={t('suppliers.unitPrice')} />
            </>
          )}
        </Box>
      )}
    </Box>
  );
}

export function PurchaseReturnDialog({ open, onClose, supplier }: { open: boolean; onClose: () => void; supplier: Supplier }) {
  const { t } = useTranslation();
  const fullScreen = useDialogLayout();
  const dispatch = useAppDispatch();
  const { data: items = [] } = useGetInventoryItemsQuery(undefined, { skip: !open });
  const { data: purchases = [] } = useGetPurchasesQuery({ supplierId: supplier.id }, { skip: !open });
  const [createReturn, { isLoading }] = useCreatePurchaseReturnMutation();

  const emptyLine = { itemId: '', trackingMode: 'quantity' as const, quantity: '', unitId: '', rollId: '', length: '', unitPrice: '' };
  const { control, handleSubmit, reset, setValue, setError, formState } = useForm<
    PurchaseReturnFormValues,
    unknown,
    z.output<typeof purchaseReturnSchema>
  >({
    resolver: zodResolver(purchaseReturnSchema),
    defaultValues: { purchaseId: '', date: todayIso(), reason: '', lines: [emptyLine] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });

  useEffect(() => {
    if (open) reset({ purchaseId: '', date: todayIso(), reason: '', lines: [emptyLine] });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only on open
  }, [open]);

  const lines = useWatch({ control, name: 'lines' }) ?? [];
  const total = lines.reduce((sum, l) => {
    const qty = l.trackingMode === 'roll' ? Number(l.length) : Number(l.quantity);
    return sum + (qty || 0) * (Number(l.unitPrice) || 0);
  }, 0);

  const submit = handleSubmit(async (values) => {
    try {
      const res = await createReturn({ supplierId: supplier.id, ...values }).unwrap();
      dispatch(showToast(t('suppliers.returnSaved', { number: res.number, amount: formatMoney(res.total) })));
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  return (
    <Dialog open={open} onClose={() => !isLoading && onClose()} fullScreen={fullScreen} maxWidth="md" fullWidth>
      <Box component="form" onSubmit={submit} noValidate>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {t('suppliers.returnTitle')}
          <Typography variant="body2" color="text.secondary">{supplier.name}</Typography>
        </DialogTitle>
        <DialogContent dividers>
          <Alert severity="info" sx={{ mb: 2 }}>{t('suppliers.returnHint')}</Alert>
          {(formState.errors.root?.message || formState.errors.lines?.root?.message) && (
            <Alert severity="error" sx={{ mb: 2 }}>{formState.errors.root?.message ?? formState.errors.lines?.root?.message}</Alert>
          )}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, mb: 2 }}>
            <FormTextField
              control={control}
              name="purchaseId"
              select
              label={t('suppliers.onInvoice')}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
            >
              <MenuItem value="">{t('suppliers.noInvoice')}</MenuItem>
              {purchases.map((p) => (
                <MenuItem key={p.id} value={String(p.id)}>{p.number} — {formatMoney(p.total)}</MenuItem>
              ))}
            </FormTextField>
            <FormTextField control={control} name="date" type="date" label={t('payment.date')} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayIso() } }} />
            <FormTextField control={control} name="reason" label={t('suppliers.returnReason')} required placeholder={t('suppliers.returnReasonPlaceholder')} sx={{ gridColumn: '1 / -1' }} />
          </Box>
          <Stack spacing={1.5}>
            {fields.map((f, index) => (
              <ReturnLine
                key={f.id}
                index={index}
                control={control}
                items={items}
                usedIds={lines.map((l) => l.itemId).filter(Boolean)}
                canRemove={fields.length > 1}
                onRemove={() => remove(index)}
                setValue={(name, value) => setValue(name, value as never)}
              />
            ))}
          </Stack>
          <Button size="small" startIcon={<AddRounded />} sx={{ mt: 1 }} onClick={() => append(emptyLine)}>
            {t('suppliers.addLine')}
          </Button>
          <Stack direction="row" sx={{ mt: 2, p: 2, borderRadius: 3, bgcolor: 'background.default', justifyContent: 'space-between' }}>
            <Typography sx={{ fontWeight: 700 }}>{t('suppliers.returnTotal')}</Typography>
            <Typography sx={{ fontWeight: 800 }}>{formatMoney(total)}</Typography>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={isLoading}>{t('common.cancel')}</Button>
          <Button type="submit" variant="contained" color="warning" loading={isLoading}>{t('suppliers.returnSubmit')}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
