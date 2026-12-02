import { useEffect } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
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
  IconButton,
  MenuItem,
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
import { toApiError } from '../../services/api';
import {
  useAddRollsMutation,
  useCreateQuantityMovementMutation,
  useIssueFromRollsMutation,
  useUpdateItemMutation,
} from '../../services/inventoryApi';
import type { InventoryItem, ManualMovementType, Roll, Unit } from '../../types/inventory';
import { ConversionsEditor } from './ConversionsEditor';
import {
  addRollsSchema,
  editItemSchema,
  issueRollsSchema,
  quantityMovementSchema,
  todayIso,
  type AddRollsFormValues,
  type EditItemFormValues,
  type IssueRollsFormValues,
  type QuantityMovementFormValues,
} from './inventorySchemas';
import { formatBase, formatQty } from './inventoryFormat';

interface ShellProps {
  open: boolean;
  title: string;
  subtitle: string;
  saving: boolean;
  submitLabel: string;
  submitColor?: 'primary' | 'secondary' | 'error';
  rootError?: string;
  onClose: () => void;
  onSubmit: (e?: React.BaseSyntheticEvent) => Promise<void>;
  children: React.ReactNode;
}

function Shell({ open, title, subtitle, saving, submitLabel, submitColor = 'primary', rootError, onClose, onSubmit, children }: ShellProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  return (
    <Dialog open={open} onClose={() => !saving && onClose()} fullScreen={fullScreen} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={onSubmit} noValidate>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {title}
          <Typography variant="body2" color="text.secondary">{subtitle}</Typography>
        </DialogTitle>
        <DialogContent dividers>
          {rootError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {rootError}
            </Alert>
          )}
          {children}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="contained" color={submitColor} loading={saving}>
            {submitLabel}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function SummaryBox({ rows }: { rows: { label: string; value: string; strong?: boolean; color?: string }[] }) {
  return (
    <Stack spacing={1} sx={{ mt: 2.5, p: 2, borderRadius: 3, bgcolor: 'background.default', border: 1, borderColor: 'divider' }}>
      {rows.map((r) => (
        <Stack key={r.label} direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography variant="body2" sx={{ fontWeight: r.strong ? 700 : 400 }} color={r.strong ? 'text.primary' : 'text.secondary'}>
            {r.label}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 700, color: r.color }}>
            {r.value}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}

const itemUnits = (item: InventoryItem) => [
  { id: item.baseUnitId, name: item.baseUnitName, factor: 1 },
  ...item.conversions.map((c) => ({ id: c.unitId, name: c.unitName, factor: c.factor })),
];

// ============================================================================ quantity movement

export function QuantityMovementDialog({
  open,
  onClose,
  item,
  type,
}: {
  open: boolean;
  onClose: () => void;
  item: InventoryItem;
  type: ManualMovementType;
}) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [createMovement, { isLoading }] = useCreateQuantityMovementMutation();
  const unitsList = itemUnits(item);

  const defaults = (): QuantityMovementFormValues => ({
    type,
    quantity: '',
    unitId: String(type === 'stocktake' ? item.baseUnitId : (unitsList[1]?.id ?? item.baseUnitId)),
    date: todayIso(),
    note: '',
  });

  const { control, handleSubmit, reset, setError, formState } = useForm<
    QuantityMovementFormValues,
    unknown,
    z.output<typeof quantityMovementSchema>
  >({ resolver: zodResolver(quantityMovementSchema), defaultValues: defaults() });

  useEffect(() => {
    if (open) reset(defaults());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open, type]);

  const [qtyRaw, unitIdRaw] = useWatch({ control, name: ['quantity', 'unitId'] });
  const factor = unitsList.find((u) => String(u.id) === unitIdRaw)?.factor ?? 1;
  const base = (Number(qtyRaw) || 0) * factor;
  const after =
    type === 'stocktake' ? base : type === 'in' ? item.stock + base : item.stock - base;
  const diff = after - item.stock;

  const onSubmit = handleSubmit(async (values) => {
    try {
      await createMovement({ itemId: item.id, ...values }).unwrap();
      dispatch(showToast(t('inventory.movementSaved')));
      onClose();
    } catch (err) {
      const e = toApiError(err);
      if (e.fieldErrors) Object.entries(e.fieldErrors).forEach(([f, m]) => setError(f as never, { message: m }));
      else setError('root', { message: e.message });
    }
  });

  return (
    <Shell
      open={open}
      title={t(`inventory.movementTitle.${type}`)}
      subtitle={item.name}
      saving={isLoading}
      submitLabel={t('common.save')}
      submitColor={type === 'waste' ? 'error' : type === 'in' ? 'secondary' : 'primary'}
      rootError={formState.errors.root?.message}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      {type === 'in' && <Alert severity="info" sx={{ mb: 2 }}>{t('inventory.manualInHint')}</Alert>}
      {type === 'stocktake' && <Alert severity="info" sx={{ mb: 2 }}>{t('inventory.stocktakeHint')}</Alert>}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormTextField
          control={control}
          name="quantity"
          kind="money"
          required
          autoFocus
          label={type === 'stocktake' ? t('inventory.countedQuantity') : t('inventory.quantity')}
        />
        <FormTextField control={control} name="unitId" select label={t('inventory.unit')}>
          {unitsList.map((u) => (
            <MenuItem key={u.id} value={String(u.id)}>
              {u.name}
              {u.factor !== 1 && ` (${formatQty(u.factor)} ${item.baseUnitName})`}
            </MenuItem>
          ))}
        </FormTextField>
        <FormTextField
          control={control}
          name="date"
          type="date"
          label={t('payment.date')}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayIso() } }}
        />
        <FormTextField control={control} name="note" label={t('customerForm.notes')} />
      </Box>

      {after < 0 && base > 0 && (
        <Alert severity="warning" sx={{ mt: 2 }}>
          {t('inventory.negativeWarning')}
        </Alert>
      )}

      <SummaryBox
        rows={[
          { label: t('inventory.currentStock'), value: formatBase(item) },
          ...(type === 'stocktake' && base > 0
            ? [{ label: t('inventory.difference'), value: `${diff > 0 ? '+' : ''}${formatBase(item, diff)}`, color: diff < 0 ? 'error.main' : 'success.main' }]
            : []),
          { label: t('inventory.stockAfter'), value: formatBase(item, Math.round(after * 1000) / 1000), strong: true, color: after < 0 ? 'error.main' : undefined },
        ]}
      />
    </Shell>
  );
}

// ============================================================================ add rolls

export function AddRollsDialog({ open, onClose, item }: { open: boolean; onClose: () => void; item: InventoryItem }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [addRolls, { isLoading }] = useAddRollsMutation();
  const defaults: AddRollsFormValues = { count: '1', length: '', date: todayIso(), note: '' };
  const { control, handleSubmit, reset, setError, formState } = useForm<AddRollsFormValues, unknown, z.output<typeof addRollsSchema>>({
    resolver: zodResolver(addRollsSchema),
    defaultValues: defaults,
  });

  useEffect(() => {
    if (open) reset({ count: '1', length: '', date: todayIso(), note: '' });
  }, [open, reset]);

  const [countRaw, lengthRaw] = useWatch({ control, name: ['count', 'length'] });
  const total = (Number(countRaw) || 0) * (Number(lengthRaw) || 0);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await addRolls({ itemId: item.id, ...values }).unwrap();
      dispatch(showToast(t('inventory.rollsAdded', { count: values.count })));
      onClose();
    } catch (err) {
      setError('root', { message: toApiError(err).message });
    }
  });

  return (
    <Shell
      open={open}
      title={t('inventory.addRolls')}
      subtitle={item.name}
      saving={isLoading}
      submitLabel={t('inventory.addRolls')}
      submitColor="secondary"
      rootError={formState.errors.root?.message}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Alert severity="info" sx={{ mb: 2 }}>{t('inventory.manualInHint')}</Alert>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormTextField control={control} name="count" kind="money" required label={t('inventory.rollCount')} />
        <FormTextField control={control} name="length" kind="money" required autoFocus label={t('inventory.rollLength', { unit: item.baseUnitName })} />
        <FormTextField control={control} name="date" type="date" label={t('payment.date')} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayIso() } }} />
        <FormTextField control={control} name="note" label={t('customerForm.notes')} />
      </Box>
      <SummaryBox
        rows={[
          { label: t('inventory.totalAdded'), value: formatBase(item, total) },
          { label: t('inventory.stockAfter'), value: formatBase(item, item.stock + total), strong: true },
        ]}
      />
    </Shell>
  );
}

// ============================================================================ issue from rolls

export function IssueRollsDialog({
  open,
  onClose,
  item,
  rolls,
  type,
}: {
  open: boolean;
  onClose: () => void;
  item: InventoryItem;
  rolls: Roll[];
  type: 'out' | 'waste';
}) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [issue, { isLoading }] = useIssueFromRollsMutation();
  const openRolls = rolls.filter((r) => r.status === 'open');
  // Suggest the most-used open roll first (finish partial rolls before cutting new ones).
  const suggested = [...openRolls].sort((a, b) => a.remaining - b.remaining)[0];

  const { control, handleSubmit, reset, setError, formState } = useForm<
    IssueRollsFormValues,
    unknown,
    z.output<typeof issueRollsSchema>
  >({
    resolver: zodResolver(issueRollsSchema),
    defaultValues: { type, lines: [], date: todayIso(), note: '' },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });

  useEffect(() => {
    if (open) reset({ type, lines: [{ rollId: suggested ? String(suggested.id) : '', length: '' }], date: todayIso(), note: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open, type]);

  const lines = useWatch({ control, name: 'lines' }) ?? [];
  const total = lines.reduce((s, l) => s + (Number(l.length) || 0), 0);
  const overRoll = lines.some((l) => {
    const r = openRolls.find((x) => String(x.id) === l.rollId);
    return r && Number(l.length) > r.remaining;
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await issue({ itemId: item.id, ...values }).unwrap();
      dispatch(showToast(t('inventory.movementSaved')));
      onClose();
    } catch (err) {
      setError('root', { message: toApiError(err).message });
    }
  });

  return (
    <Shell
      open={open}
      title={t(type === 'out' ? 'inventory.issueFromRolls' : 'inventory.wasteFromRolls')}
      subtitle={item.name}
      saving={isLoading}
      submitLabel={t('common.save')}
      submitColor={type === 'waste' ? 'error' : 'primary'}
      rootError={formState.errors.root?.message ?? formState.errors.lines?.root?.message ?? formState.errors.lines?.message}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      {openRolls.length === 0 ? (
        <Alert severity="warning">{t('inventory.noOpenRolls')}</Alert>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{t('inventory.multiRollHint')}</Typography>
          <Stack spacing={1.5}>
            {fields.map((field, index) => {
              const selected = openRolls.find((r) => String(r.id) === lines[index]?.rollId);
              return (
                <Stack key={field.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                  <FormTextField control={control} name={`lines.${index}.rollId`} select label={t('inventory.roll')} sx={{ flex: 1.4 }}>
                    {openRolls.map((r) => (
                      <MenuItem key={r.id} value={String(r.id)}>
                        {r.code} — {t('inventory.remainingOf', { remaining: formatQty(r.remaining, 2), total: formatQty(r.initialLength, 2), unit: item.baseUnitName })}
                      </MenuItem>
                    ))}
                  </FormTextField>
                  <FormTextField
                    control={control}
                    name={`lines.${index}.length`}
                    kind="money"
                    label={t('inventory.length', { unit: item.baseUnitName })}
                    helperText={selected ? t('inventory.maxLength', { max: formatQty(selected.remaining, 2) }) : undefined}
                    sx={{ flex: 1 }}
                  />
                  <IconButton onClick={() => remove(index)} disabled={fields.length === 1} aria-label={t('common.delete')} sx={{ mt: 0.25 }}>
                    <DeleteOutlineRounded />
                  </IconButton>
                </Stack>
              );
            })}
          </Stack>
          {fields.length < openRolls.length && (
            <Button size="small" startIcon={<AddRounded />} sx={{ mt: 1 }} onClick={() => append({ rollId: '', length: '' })}>
              {t('inventory.addAnotherRoll')}
            </Button>
          )}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, mt: 2 }}>
            <FormTextField control={control} name="date" type="date" label={t('payment.date')} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayIso() } }} />
            <FormTextField control={control} name="note" label={t('customerForm.notes')} />
          </Box>
          {overRoll && <Alert severity="error" sx={{ mt: 2 }}>{t('inventory.overRoll')}</Alert>}
          <SummaryBox
            rows={[
              { label: t('inventory.totalIssued'), value: formatBase(item, total) },
              { label: t('inventory.stockAfter'), value: formatBase(item, Math.round((item.stock - total) * 1000) / 1000), strong: true },
            ]}
          />
        </>
      )}
    </Shell>
  );
}

// ============================================================================ edit item

export function EditItemDialog({ open, onClose, item, units }: { open: boolean; onClose: () => void; item: InventoryItem; units: Unit[] }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [updateItem, { isLoading }] = useUpdateItemMutation();
  const toValues = (): EditItemFormValues => ({
    conversions: item.conversions.map((c) => ({ unitId: String(c.unitId), factor: String(c.factor) })),
    minStock: item.minStock === null ? '' : String(item.minStock),
  });
  const { control, handleSubmit, reset, setError, formState } = useForm<EditItemFormValues, unknown, z.output<typeof editItemSchema>>({
    resolver: zodResolver(editItemSchema),
    defaultValues: toValues(),
  });

  useEffect(() => {
    if (open) reset(toValues());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updateItem({ id: item.id, data: values }).unwrap();
      dispatch(showToast(t('common.saved')));
      onClose();
    } catch (err) {
      setError('root', { message: toApiError(err).message });
    }
  });

  return (
    <Shell
      open={open}
      title={t('inventory.editItem')}
      subtitle={item.name}
      saving={isLoading}
      submitLabel={t('common.saveChanges')}
      rootError={formState.errors.root?.message}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      {item.trackingMode === 'quantity' && (
        <Box sx={{ mb: 2.5 }}>
          <ConversionsEditor control={control} name="conversions" units={units} baseUnitName={item.baseUnitName} />
          <Typography variant="caption" color="warning.main" component="p" sx={{ mt: 1 }}>
            {t('inventory.conversionChangeHint')}
          </Typography>
        </Box>
      )}
      <FormTextField
        control={control}
        name="minStock"
        kind="money"
        label={t('inventory.minStock', { unit: item.baseUnitName })}
        helperText={t('inventory.minStockHint')}
      />
    </Shell>
  );
}
