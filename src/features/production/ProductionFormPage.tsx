import { useEffect } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { Controller, useFieldArray, useForm, useWatch, type Control, type UseFormSetValue } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  FormControlLabel,
  IconButton,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import AutoFixHighRounded from '@mui/icons-material/AutoFixHighRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { FormTextField } from '../../components/form/FormTextField';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError, useGetCustomersQuery } from '../../services/api';
import { useGetInventoryItemsQuery, useGetItemRollsQuery } from '../../services/inventoryApi';
import {
  useCreateProductionOrderMutation,
  useGetMachinesQuery,
  useGetOperationsQuery,
  useGetProductionSettingsQuery,
} from '../../services/productionApi';
import { useGetOrderQuery } from '../../services/ordersApi';
import type { InventoryItem } from '../../types/inventory';
import type { ProductionType } from '../../types/production';
import { ItemPicker } from '../suppliers/shared';
import { formatBase, formatQty } from '../inventory/inventoryFormat';
import { emptyMaterial, emptyProductionForm, productionFormSchema, type ProductionFormValues } from './productionSchemas';

type FormControl = Control<ProductionFormValues, unknown, z.output<typeof productionFormSchema>>;

const COLOR_PRESETS = ['1 لون', '2 لون', '4 لون', '4 لون + بانتون'];
const PAPER_SIZES = ['A4', 'A3', 'A5', 'B5'];

// ---------------------------------------------------------------------------- material row

function MaterialRow({
  index,
  control,
  items,
  usedIds,
  canRemove,
  onRemove,
  setValue,
}: {
  index: number;
  control: FormControl;
  items: InventoryItem[];
  usedIds: string[];
  canRemove: boolean;
  onRemove: () => void;
  setValue: UseFormSetValue<ProductionFormValues>;
}) {
  const { t } = useTranslation();
  const line = useWatch({ control, name: `materials.${index}` });
  const item = items.find((i) => String(i.id) === line?.itemId);
  const isRoll = item?.trackingMode === 'roll';
  const { data: rolls = [] } = useGetItemRollsQuery(item?.id ?? 0, { skip: !isRoll });
  const openRolls = rolls.filter((r) => r.status === 'open').sort((a, b) => a.remaining - b.remaining);
  const roll = openRolls.find((r) => String(r.id) === line?.rollId);
  const factor = !item || isRoll ? 1 : line.unitId === String(item.baseUnitId) ? 1 : item.conversions.find((c) => String(c.unitId) === line.unitId)?.factor ?? 1;
  const baseQty = (Number(line?.quantity) || 0) * factor;
  const exceeds = item && !isRoll && baseQty > item.stock;

  return (
    <Box sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 3 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1 }}>
          <Controller
            name={`materials.${index}.itemId`}
            control={control}
            render={({ field, fieldState }) => (
              <ItemPicker
                items={items}
                value={field.value}
                disabledIds={usedIds.filter((id) => items.find((i) => String(i.id) === id)?.trackingMode !== 'roll')}
                label={t('inventory.item')}
                error={fieldState.error?.message}
                onChange={(id) => {
                  field.onChange(id);
                  const next = items.find((i) => String(i.id) === id);
                  setValue(`materials.${index}.trackingMode`, next?.trackingMode ?? 'quantity');
                  setValue(`materials.${index}.unitId`, next ? String(next.baseUnitId) : '');
                  setValue(`materials.${index}.rollId`, '');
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
        <Box sx={{ display: 'grid', gap: 1.5, mt: 1.5, gridTemplateColumns: { xs: '1fr 1fr', md: '1.4fr 1fr 1.2fr' }, alignItems: 'start' }}>
          {isRoll ? (
            <>
              <FormTextField control={control} name={`materials.${index}.rollId`} select label={t('inventory.roll')}>
                {openRolls.map((r) => (
                  <MenuItem key={r.id} value={String(r.id)}>
                    {r.code} — {t('inventory.remainingOf', { remaining: formatQty(r.remaining, 2), total: formatQty(r.initialLength, 2), unit: item.baseUnitName })}
                  </MenuItem>
                ))}
              </FormTextField>
              <FormTextField
                control={control}
                name={`materials.${index}.quantity`}
                kind="money"
                label={t('inventory.length', { unit: item.baseUnitName })}
                helperText={roll ? t('inventory.maxLength', { max: formatQty(roll.remaining, 2) }) : undefined}
              />
            </>
          ) : (
            <>
              <FormTextField control={control} name={`materials.${index}.quantity`} kind="money" label={t('inventory.quantity')} />
              <FormTextField control={control} name={`materials.${index}.unitId`} select label={t('inventory.unit')}>
                {[{ unitId: item.baseUnitId, unitName: item.baseUnitName, factor: 1 }, ...item.conversions].map((u) => (
                  <MenuItem key={u.unitId} value={String(u.unitId)}>
                    {u.unitName}
                    {u.factor !== 1 && ` (${formatQty(u.factor)} ${item.baseUnitName})`}
                  </MenuItem>
                ))}
              </FormTextField>
            </>
          )}
          <Stack sx={{ justifyContent: 'center', gridColumn: { xs: '1 / -1', md: 'auto' } }}>
            <Typography variant="caption" color="text.secondary">{t('production.inStock')}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700, color: item.stock <= 0 ? 'error.main' : 'text.primary' }}>{formatBase(item)}</Typography>
          </Stack>
          {baseQty > 0 && !isRoll && factor !== 1 && (
            <Typography variant="caption" color="text.secondary" sx={{ gridColumn: '1 / -1' }}>
              {t('production.willIssue', { qty: formatQty(baseQty, item.baseUnitDecimals), unit: item.baseUnitName })}
            </Typography>
          )}
          {exceeds && <Alert severity="warning" sx={{ gridColumn: '1 / -1' }}>{t('production.exceedsStock')}</Alert>}
        </Box>
      )}
    </Box>
  );
}

// ---------------------------------------------------------------------------- page

export default function ProductionFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [params, setParams] = useSearchParams();
  const initialType = (['offset', 'banner', 'photocopy'].includes(params.get('type') ?? '') ? params.get('type') : 'offset') as ProductionType;

  const { data: settings } = useGetProductionSettingsQuery();
  const { data: machines = [] } = useGetMachinesQuery();
  const { data: operations = [] } = useGetOperationsQuery();
  const { data: items = [] } = useGetInventoryItemsQuery();
  const { data: customers = [] } = useGetCustomersQuery();
  const [create, { isLoading }] = useCreateProductionOrderMutation();

  const linkedOrderId = Number(params.get('orderId')) || null;
  const { data: linkedOrder } = useGetOrderQuery(linkedOrderId ?? 0, { skip: !linkedOrderId });

  const { control, handleSubmit, setValue, setError, formState } = useForm<
    ProductionFormValues,
    unknown,
    z.output<typeof productionFormSchema>
  >({
    resolver: zodResolver(productionFormSchema),
    defaultValues: emptyProductionForm(initialType),
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'materials' });

  // Opened from a customer order: link it and pre-fill the job name and customer.
  useEffect(() => {
    if (!linkedOrder) return;
    setValue('orderId', String(linkedOrder.id));
    setValue('customerName', linkedOrder.customerName);
    const line = linkedOrder.lines.find((l) => l.department === initialType) ?? linkedOrder.lines[0];
    setValue('jobName', line?.description ?? '');
  }, [linkedOrder, initialType, setValue]);


  const values = useWatch({ control });
  const type = values.type ?? initialType;
  const typeMachines = machines.filter((m) => m.type === type && m.isActive);
  const typeOps = operations.filter((o) => o.type === type && o.isActive);

  // Helpers: how much material the job needs.
  const offsetSheets = (() => {
    const q = Number(values.quantity) || 0;
    const per = Number(values.perSheet) || 0;
    return q > 0 && per > 0 ? Math.ceil(q / per) : null;
  })();
  const bannerMeters = (() => {
    const len = Number(values.pieceLength) || 0;
    const n = Number(values.pieces) || 0;
    return len > 0 && n > 0 ? Math.round(len * n * 100) / 100 : null;
  })();

  const applySuggestion = (qty: number) => {
    setValue('materials.0.quantity', String(qty), { shouldValidate: true });
    const first = items.find((i) => String(i.id) === values.materials?.[0]?.itemId);
    if (first && first.trackingMode === 'quantity') setValue('materials.0.unitId', String(first.baseUnitId));
  };

  const submit = handleSubmit(async (input) => {
    try {
      const order = await create(input).unwrap();
      dispatch(showToast(t('production.created', { number: order.number })));
      navigate(`/production-orders/${order.id}`, { replace: true });
    } catch (err) {
      const e = toApiError(err);
      if (e.fieldErrors) Object.entries(e.fieldErrors).forEach(([f, m]) => setError(f as never, { message: m }));
      else setError('root', { message: e.message });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  const materialsError = formState.errors.materials?.message ?? formState.errors.materials?.root?.message;

  return (
    <Box component="form" onSubmit={submit} noValidate>
      <Button component={RouterLink} to="/production-orders" startIcon={<ArrowForwardRounded />} color="inherit" sx={{ mb: 2 }}>
        {t('nav.productionOrders')}
      </Button>
      {linkedOrder && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {t('production.linkedToOrder', { number: linkedOrder.orderNumber, customer: linkedOrder.customerName })}
        </Alert>
      )}
      <PageHeader
        title={t('production.newTitle')}
        subtitle={settings ? t('production.nextNumber', { number: String(settings.nextNumber).padStart(settings.numberWidth, '0') }) : undefined}
      />

      <ToggleButtonGroup
        exclusive
        color="primary"
        value={type}
        onChange={(_, v: ProductionType | null) => {
          if (!v) return;
          // Keep what was typed; only reset fields that depend on the type.
          setValue('type', v);
          setValue('machineId', '');
          setValue('operations', {});
          setParams(linkedOrderId ? { type: v, orderId: String(linkedOrderId) } : { type: v }, { replace: true });
        }}
        sx={{ mb: 2.5, bgcolor: 'background.paper' }}
      >
        {(['offset', 'banner', 'photocopy'] as const).map((k) => (
          <ToggleButton key={k} value={k} sx={{ px: 3, fontWeight: 700 }}>{t(`production.types.${k}`)}</ToggleButton>
        ))}
      </ToggleButtonGroup>

      {formState.errors.root?.message && <Alert severity="error" sx={{ mb: 2.5 }}>{formState.errors.root.message}</Alert>}

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1.6fr 1fr' }, alignItems: 'start' }}>
        <Stack spacing={2.5}>
          <Card>
            <CardHeader title={t('production.jobCard')} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <FormTextField control={control} name="jobName" required autoFocus label={t('production.jobName')} placeholder={t('production.jobNamePlaceholder')} sx={{ gridColumn: '1 / -1' }} />
              <Controller
                name="customerName"
                control={control}
                render={({ field }) => (
                  <Autocomplete
                    freeSolo
                    options={customers.filter((c) => c.isActive).map((c) => c.name)}
                    inputValue={field.value}
                    onInputChange={(_, v) => field.onChange(v)}
                    renderInput={(p) => <TextField {...p} label={t('production.customer')} helperText={t('production.customerHint')} size="small" />}
                  />
                )}
              />
              <FormTextField control={control} name="date" type="date" label={t('production.date')} slotProps={{ inputLabel: { shrink: true } }} />
              <FormTextField control={control} name="machineId" select label={t('production.machine')} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
                <MenuItem value="">{t('production.noMachine')}</MenuItem>
                {typeMachines.map((m) => <MenuItem key={m.id} value={String(m.id)}>{m.name}</MenuItem>)}
              </FormTextField>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={t('production.specs')} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0 }}>
              {type === 'offset' && (
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
                  <Controller
                    name="colors"
                    control={control}
                    render={({ field, fieldState }) => (
                      <Autocomplete
                        freeSolo
                        options={COLOR_PRESETS}
                        inputValue={field.value}
                        onInputChange={(_, v) => field.onChange(v)}
                        renderInput={(p) => <TextField {...p} label={t('production.colors')} error={Boolean(fieldState.error)} helperText={fieldState.error?.message} size="small" />}
                      />
                    )}
                  />
                  <FormTextField control={control} name="quantity" kind="money" required label={t('production.quantity')} />
                  <FormTextField control={control} name="printWidth" kind="money" label={t('production.printWidth')} />
                  <FormTextField control={control} name="printHeight" kind="money" label={t('production.printHeight')} />
                  <Controller
                    name="sides"
                    control={control}
                    render={({ field }) => (
                      <RadioGroup row value={field.value} onChange={(e) => field.onChange(e.target.value)} sx={{ gridColumn: '1 / -1' }}>
                        <FormControlLabel value="one" control={<Radio size="small" />} label={t('production.sidesOne')} />
                        <FormControlLabel value="two" control={<Radio size="small" />} label={t('production.sidesTwo')} />
                      </RadioGroup>
                    )}
                  />
                  <FormTextField control={control} name="cutWidth" kind="money" label={t('production.cutWidth')} />
                  <FormTextField control={control} name="cutHeight" kind="money" label={t('production.cutHeight')} />
                  <FormTextField control={control} name="perSheet" kind="money" label={t('production.perSheet')} sx={{ gridColumn: { md: 'span 2' } }} />
                  <Controller
                    name="plates"
                    control={control}
                    render={({ field }) => (
                      <RadioGroup row value={field.value} onChange={(e) => field.onChange(e.target.value)} sx={{ gridColumn: { xs: '1 / -1', md: 'span 2' } }}>
                        <FormControlLabel value="new" control={<Radio size="small" />} label={t('production.platesNew')} />
                        <FormControlLabel value="old" control={<Radio size="small" />} label={t('production.platesOld')} />
                      </RadioGroup>
                    )}
                  />
                  <FormTextField control={control} name="platesNote" label={t('production.platesNote')} placeholder={t('production.platesNotePlaceholder')} sx={{ gridColumn: { xs: '1 / -1', md: 'span 2' } }} />
                  {offsetSheets !== null && (
                    <Alert
                      severity="info"
                      icon={<AutoFixHighRounded />}
                      sx={{ gridColumn: '1 / -1' }}
                      action={<Button color="inherit" size="small" onClick={() => applySuggestion(offsetSheets)}>{t('production.useIt')}</Button>}
                    >
                      {t('production.sheetsSuggestion', { sheets: offsetSheets })}
                    </Alert>
                  )}
                </Box>
              )}

              {type === 'banner' && (
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)' } }}>
                  <FormTextField control={control} name="pieceWidth" kind="money" required label={t('production.pieceWidth')} />
                  <FormTextField control={control} name="pieceLength" kind="money" required label={t('production.pieceLength')} />
                  <FormTextField control={control} name="pieces" kind="money" required label={t('production.pieces')} />
                  {bannerMeters !== null && (
                    <Alert
                      severity="info"
                      icon={<AutoFixHighRounded />}
                      sx={{ gridColumn: '1 / -1' }}
                      action={<Button color="inherit" size="small" onClick={() => applySuggestion(bannerMeters)}>{t('production.useIt')}</Button>}
                    >
                      {t('production.metersSuggestion', { meters: bannerMeters })}
                    </Alert>
                  )}
                </Box>
              )}

              {type === 'photocopy' && (
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)' }, alignItems: 'center' }}>
                  <FormTextField control={control} name="copies" kind="money" required label={t('production.copies')} />
                  <Controller
                    name="paperSize"
                    control={control}
                    render={({ field, fieldState }) => (
                      <Autocomplete
                        freeSolo
                        options={PAPER_SIZES}
                        inputValue={field.value}
                        onInputChange={(_, v) => field.onChange(v)}
                        renderInput={(p) => <TextField {...p} label={t('production.paperSize')} error={Boolean(fieldState.error)} helperText={fieldState.error?.message} size="small" />}
                      />
                    )}
                  />
                  <Controller
                    name="color"
                    control={control}
                    render={({ field }) => (
                      <FormControlLabel control={<Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />} label={t('production.colorCopy')} />
                    )}
                  />
                  <Controller
                    name="sides"
                    control={control}
                    render={({ field }) => (
                      <RadioGroup row value={field.value} onChange={(e) => field.onChange(e.target.value)} sx={{ gridColumn: '1 / -1' }}>
                        <FormControlLabel value="one" control={<Radio size="small" />} label={t('production.sidesOne')} />
                        <FormControlLabel value="two" control={<Radio size="small" />} label={t('production.sidesTwo')} />
                      </RadioGroup>
                    )}
                  />
                </Box>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={t('production.materials')} subheader={t('production.materialsHint')} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0 }}>
              {materialsError && <Alert severity="error" sx={{ mb: 1.5 }}>{materialsError}</Alert>}
              <Stack spacing={1.5}>
                {fields.map((f, i) => (
                  <MaterialRow
                    key={f.id}
                    index={i}
                    control={control}
                    items={items.filter((it) => it.isActive)}
                    usedIds={(values.materials ?? []).map((m) => m.itemId ?? '').filter(Boolean)}
                    canRemove={fields.length > 1}
                    onRemove={() => remove(i)}
                    setValue={setValue}
                  />
                ))}
              </Stack>
              <Button startIcon={<AddRounded />} sx={{ mt: 1.5 }} onClick={() => append(emptyMaterial)}>{t('production.addMaterial')}</Button>
            </CardContent>
          </Card>
        </Stack>

        <Stack spacing={2.5} sx={{ position: { lg: 'sticky' }, top: { lg: 88 } }}>
          <Card>
            <CardHeader title={t('production.finishing')} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0 }}>
              <Controller
                name="operations"
                control={control}
                render={({ field }) => (
                  <Stack spacing={0.5}>
                    {typeOps.length === 0 && <Typography variant="body2" color="text.secondary">{t('production.noOperations')}</Typography>}
                    {typeOps.map((o) => {
                      const key = String(o.id);
                      const checked = key in (field.value ?? {});
                      return (
                        <Box key={o.id}>
                          <FormControlLabel
                            control={
                              <Checkbox
                                checked={checked}
                                onChange={(e) => {
                                  const next = { ...field.value };
                                  if (e.target.checked) next[key] = '';
                                  else delete next[key];
                                  field.onChange(next);
                                }}
                              />
                            }
                            label={o.name}
                          />
                          {checked && (
                            <TextField
                              value={field.value[key]}
                              onChange={(e) => field.onChange({ ...field.value, [key]: e.target.value })}
                              placeholder={t('production.operationNote')}
                              slotProps={{ htmlInput: { 'aria-label': `${o.name} — ${t('production.operationNote')}` } }}
                              fullWidth
                              sx={{ mb: 1, ps: 4 }}
                            />
                          )}
                        </Box>
                      );
                    })}
                  </Stack>
                )}
              />
            </CardContent>
          </Card>
          <Card>
            <CardContent sx={{ display: 'grid', gap: 2 }}>
              <FormTextField control={control} name="finalNote" label={t('production.finalNote')} multiline minRows={2} />
              <FormTextField control={control} name="notes" label={t('customerForm.notes')} multiline minRows={2} />
              <Button type="submit" variant="contained" size="large" loading={isLoading}>{t('production.save')}</Button>
              <Typography variant="caption" color="text.secondary">{t('production.saveHint')}</Typography>
            </CardContent>
          </Card>
        </Stack>
      </Box>
    </Box>
  );
}
