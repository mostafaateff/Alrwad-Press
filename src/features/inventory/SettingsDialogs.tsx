import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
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
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import { FormTextField } from '../../components/form/FormTextField';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import { useSaveAttributeMutation, useSaveCategoryMutation, useSaveUnitMutation } from '../../services/inventoryApi';
import type { CategoryAttribute, InventoryCategory, Unit } from '../../types/inventory';
import {
  attributeSchema,
  categorySchema,
  unitSchema,
  type AttributeFormValues,
  type CategoryFormValues,
  type UnitFormValues,
} from './inventorySchemas';
import { ConversionsEditor } from './ConversionsEditor';

interface FormShellProps {
  open: boolean;
  title: string;
  saving: boolean;
  rootError?: string;
  onClose: () => void;
  onSubmit: () => void;
  children: React.ReactNode;
}

function FormShell({ open, title, saving, rootError, onClose, onSubmit, children }: FormShellProps) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={() => !saving && onClose()} maxWidth="sm" fullWidth>
      <Box
        component="form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <DialogTitle sx={{ fontWeight: 700 }}>{title}</DialogTitle>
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
          <Button type="submit" variant="contained" loading={saving}>
            {t('common.save')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

const applyApiError = (
  err: unknown,
  setError: (name: never, e: { message: string }) => void,
  setRoot: (message: string) => void,
) => {
  const apiError = toApiError(err);
  if (apiError.fieldErrors) {
    Object.entries(apiError.fieldErrors).forEach(([f, message]) => setError(f as never, { message }));
  } else {
    setRoot(apiError.message);
  }
};

// ============================================================================ Unit

export function UnitDialog({ open, onClose, unit }: { open: boolean; onClose: () => void; unit: Unit | null }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [saveUnit, { isLoading }] = useSaveUnitMutation();
  const { control, handleSubmit, reset, setError, formState } = useForm<UnitFormValues, unknown, z.output<typeof unitSchema>>({
    resolver: zodResolver(unitSchema),
    defaultValues: { name: '', decimals: '0' },
  });

  useEffect(() => {
    if (open) reset({ name: unit?.name ?? '', decimals: String(unit?.decimals ?? 0) });
  }, [open, unit, reset]);

  const submit = handleSubmit(async (data) => {
    try {
      await saveUnit({ id: unit?.id, data }).unwrap();
      dispatch(showToast(t('common.saved')));
      onClose();
    } catch (err) {
      applyApiError(err, setError as never, (m) => setError('root', { message: m }));
    }
  });

  return (
    <FormShell
      open={open}
      title={unit ? t('inventory.editUnit') : t('inventory.addUnit')}
      saving={isLoading}
      rootError={formState.errors.root?.message}
      onClose={onClose}
      onSubmit={submit}
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
        <FormTextField control={control} name="name" label={t('inventory.unitName')} required autoFocus placeholder="علبة، كرتونة…" />
        <FormTextField control={control} name="decimals" select label={t('inventory.decimals')} helperText={t('inventory.decimalsHint')}>
          {[0, 1, 2, 3].map((d) => (
            <MenuItem key={d} value={String(d)}>
              {d === 0 ? t('inventory.wholeOnly') : t('inventory.decimalPlaces', { count: d })}
            </MenuItem>
          ))}
        </FormTextField>
      </Box>
    </FormShell>
  );
}

// ============================================================================ Category

const categoryDefaults: CategoryFormValues = { name: '', trackingMode: 'quantity', baseUnitId: '', defaultConversions: [] };

export function CategoryDialog({
  open,
  onClose,
  category,
  units,
}: {
  open: boolean;
  onClose: () => void;
  category: InventoryCategory | null;
  units: Unit[];
}) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [saveCategory, { isLoading }] = useSaveCategoryMutation();
  const { control, handleSubmit, reset, setError, formState } = useForm<
    CategoryFormValues,
    unknown,
    z.output<typeof categorySchema>
  >({
    resolver: zodResolver(categorySchema),
    defaultValues: categoryDefaults,
  });

  useEffect(() => {
    if (!open) return;
    reset(
      category
        ? {
            name: category.name,
            trackingMode: category.trackingMode,
            baseUnitId: String(category.baseUnitId),
            defaultConversions: category.defaultConversions.map((c) => ({ unitId: String(c.unitId), factor: String(c.factor) })),
          }
        : categoryDefaults,
    );
  }, [open, category, reset]);

  const [trackingMode, baseUnitId] = useWatch({ control, name: ['trackingMode', 'baseUnitId'] });
  const baseUnitName = units.find((u) => String(u.id) === baseUnitId)?.name ?? null;
  const locked = Boolean(category && category.itemsCount > 0);

  const submit = handleSubmit(async (data) => {
    try {
      await saveCategory({ id: category?.id, data: { ...data, defaultConversions: data.trackingMode === 'roll' ? [] : data.defaultConversions } }).unwrap();
      dispatch(showToast(t('common.saved')));
      onClose();
    } catch (err) {
      applyApiError(err, setError as never, (m) => setError('root', { message: m }));
    }
  });

  return (
    <FormShell
      open={open}
      title={category ? t('inventory.editCategory') : t('inventory.addCategory')}
      saving={isLoading}
      rootError={formState.errors.root?.message}
      onClose={onClose}
      onSubmit={submit}
    >
      <Box sx={{ display: 'grid', gap: 2.5 }}>
        <FormTextField control={control} name="name" label={t('inventory.categoryName')} required autoFocus />

        <Box>
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>{t('inventory.trackingMode')}</Typography>
          {locked && (
            <Typography variant="caption" color="warning.main" component="p">
              {t('inventory.lockedHint')}
            </Typography>
          )}
          <Controller
            name="trackingMode"
            control={control}
            render={({ field }) => (
              <RadioGroup value={field.value} onChange={(e) => field.onChange(e.target.value)}>
                <FormControlLabel value="quantity" disabled={locked} control={<Radio size="small" />} label={t('inventory.modeQuantity')} />
                <FormControlLabel value="roll" disabled={locked} control={<Radio size="small" />} label={t('inventory.modeRoll')} />
              </RadioGroup>
            )}
          />
        </Box>

        <FormTextField
          control={control}
          name="baseUnitId"
          select
          required
          disabled={locked}
          label={t('inventory.baseUnit')}
          helperText={t('inventory.baseUnitHint')}
        >
          {units
            .filter((u) => u.isActive || String(u.id) === baseUnitId)
            .map((u) => (
              <MenuItem key={u.id} value={String(u.id)}>
                {u.name}
              </MenuItem>
            ))}
        </FormTextField>

        {trackingMode === 'quantity' && (
          <ConversionsEditor control={control} name="defaultConversions" units={units} baseUnitName={baseUnitName} />
        )}
      </Box>
    </FormShell>
  );
}

// ============================================================================ Attribute

export function AttributeDialog({
  open,
  onClose,
  categoryId,
  attribute,
}: {
  open: boolean;
  onClose: () => void;
  categoryId: number;
  attribute: CategoryAttribute | null;
}) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [saveAttribute, { isLoading }] = useSaveAttributeMutation();
  const { control, handleSubmit, reset, setError, formState } = useForm<
    AttributeFormValues,
    unknown,
    z.output<typeof attributeSchema>
  >({
    resolver: zodResolver(attributeSchema),
    defaultValues: { name: '', kind: 'list', unitLabel: '' },
  });

  useEffect(() => {
    if (open) {
      reset({ name: attribute?.name ?? '', kind: attribute?.kind ?? 'list', unitLabel: attribute?.unitLabel ?? '' });
    }
  }, [open, attribute, reset]);

  const kind = useWatch({ control, name: 'kind' });
  const locked = Boolean(attribute && attribute.options.length > 0);

  const submit = handleSubmit(async (data) => {
    try {
      await saveAttribute({ categoryId, id: attribute?.id, data }).unwrap();
      dispatch(showToast(t('common.saved')));
      onClose();
    } catch (err) {
      applyApiError(err, setError as never, (m) => setError('root', { message: m }));
    }
  });

  return (
    <FormShell
      open={open}
      title={attribute ? t('inventory.editAttribute') : t('inventory.addAttribute')}
      saving={isLoading}
      rootError={formState.errors.root?.message}
      onClose={onClose}
      onSubmit={submit}
    >
      <Box sx={{ display: 'grid', gap: 2.5 }}>
        <FormTextField control={control} name="name" label={t('inventory.attributeName')} required autoFocus placeholder="النوع، الجرام، المقاس…" />
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>{t('inventory.attributeKind')}</Typography>
          <Controller
            name="kind"
            control={control}
            render={({ field }) => (
              <RadioGroup value={field.value} onChange={(e) => field.onChange(e.target.value)}>
                <FormControlLabel value="list" disabled={locked} control={<Radio size="small" />} label={t('inventory.kindList')} />
                <FormControlLabel value="measure" disabled={locked} control={<Radio size="small" />} label={t('inventory.kindMeasure')} />
                <FormControlLabel value="size" disabled={locked} control={<Radio size="small" />} label={t('inventory.kindSize')} />
              </RadioGroup>
            )}
          />
        </Box>
        {kind === 'measure' && (
          <FormTextField control={control} name="unitLabel" label={t('inventory.measureUnit')} required placeholder="جرام، سم، ميكرون" />
        )}
      </Box>
    </FormShell>
  );
}
