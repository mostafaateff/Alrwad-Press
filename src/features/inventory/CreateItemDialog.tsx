import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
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
  MenuItem,
  Paper,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';
import { FormTextField } from '../../components/form/FormTextField';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import { useCreateItemMutation } from '../../services/inventoryApi';
import type { InventoryCategory, InventoryItem, Unit } from '../../types/inventory';
import { ConversionsEditor } from './ConversionsEditor';
import { itemSchema, type ItemFormValues } from './inventorySchemas';
import { optionText } from './inventoryFormat';

interface CreateItemDialogProps {
  open: boolean;
  onClose: () => void;
  categories: InventoryCategory[];
  units: Unit[];
  initialCategoryId?: number | null;
  onCreated?: (item: InventoryItem) => void;
}

const empty = (categoryId = ''): ItemFormValues => ({
  categoryId,
  selections: {},
  conversions: [],
  minStock: '',
  openingQuantity: '',
  openingUnitId: '',
  rollCount: '',
  rollLength: '',
});

export function CreateItemDialog({ open, onClose, categories, units, initialCategoryId, onCreated }: CreateItemDialogProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const dispatch = useAppDispatch();
  const [createItem, { isLoading }] = useCreateItemMutation();
  const activeCategories = categories.filter((c) => c.isActive);

  const { control, handleSubmit, reset, setValue, setError, formState } = useForm<
    ItemFormValues,
    unknown,
    z.output<typeof itemSchema>
  >({
    resolver: zodResolver(itemSchema),
    defaultValues: empty(),
  });

  useEffect(() => {
    if (open) reset(empty(initialCategoryId ? String(initialCategoryId) : ''));
  }, [open, initialCategoryId, reset]);

  const [categoryId, selections, conversions] = useWatch({ control, name: ['categoryId', 'selections', 'conversions'] });
  const category = activeCategories.find((c) => String(c.id) === categoryId) ?? null;
  const activeAttributes = category?.attributes.filter((a) => a.isActive) ?? [];
  const baseUnit = units.find((u) => u.id === category?.baseUnitId) ?? null;

  // When the category changes, start from its default conversions and base unit.
  useEffect(() => {
    if (!category) return;
    setValue('selections', {});
    setValue('conversions', category.defaultConversions.map((c) => ({ unitId: String(c.unitId), factor: String(c.factor) })));
    setValue('openingUnitId', String(category.baseUnitId));
  }, [category, setValue]);

  const previewName = activeAttributes
    .map((a) => {
      const o = a.options.find((x) => String(x.id) === selections?.[a.id]);
      return o ? optionText(o, a) : null;
    })
    .filter(Boolean)
    .join(' ');

  const openingUnits = [
    ...(baseUnit ? [baseUnit] : []),
    ...(conversions ?? [])
      .map((c) => units.find((u) => String(u.id) === c.unitId))
      .filter((u): u is Unit => Boolean(u)),
  ];

  const onSubmit = handleSubmit(async (values) => {
    if (!category) return;
    const missing = activeAttributes.filter((a) => !values.selections[a.id]);
    if (missing.length) {
      missing.forEach((a) => setError(`selections.${a.id}` as never, { message: t('inventory.chooseValue') }));
      return;
    }
    try {
      const item = await createItem({
        categoryId: category.id,
        optionIds: activeAttributes.map((a) => Number(values.selections[a.id])),
        conversions: category.trackingMode === 'quantity' ? values.conversions : [],
        minStock: values.minStock,
        opening:
          category.trackingMode === 'quantity' && values.openingQuantity
            ? { quantity: values.openingQuantity, unitId: Number(values.openingUnitId) }
            : null,
        openingRolls:
          category.trackingMode === 'roll' && values.rollCount > 0 && values.rollLength
            ? { count: values.rollCount, length: values.rollLength }
            : null,
      }).unwrap();
      dispatch(showToast(t('inventory.itemCreated', { name: item.name })));
      onCreated?.(item);
      onClose();
    } catch (err) {
      setError('root', { message: toApiError(err).message });
    }
  });

  return (
    <Dialog open={open} onClose={() => !isLoading && onClose()} fullScreen={fullScreen} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={onSubmit} noValidate>
        <DialogTitle sx={{ fontWeight: 700 }}>{t('inventory.addItem')}</DialogTitle>
        <DialogContent dividers>
          {formState.errors.root?.message && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {formState.errors.root.message}
            </Alert>
          )}

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormTextField control={control} name="categoryId" select required label={t('inventory.category')} sx={{ gridColumn: '1 / -1' }}>
              {activeCategories.map((c) => (
                <MenuItem key={c.id} value={String(c.id)}>
                  {c.name}
                </MenuItem>
              ))}
            </FormTextField>

            {activeAttributes.map((a) => (
              <FormTextField
                key={a.id}
                control={control}
                name={`selections.${a.id}` as `selections.${string}`}
                select
                required
                label={a.name}
              >
                {a.options
                  .filter((o) => o.isActive)
                  .map((o) => (
                    <MenuItem key={o.id} value={String(o.id)}>
                      {optionText(o, a)}
                    </MenuItem>
                  ))}
              </FormTextField>
            ))}
          </Box>

          {category && activeAttributes.length === 0 && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {t('inventory.noAttributesWarning')}
            </Alert>
          )}

          {category && (
            <Paper variant="outlined" sx={{ mt: 2, p: 1.5, bgcolor: 'background.default' }}>
              <Typography variant="caption" color="text.secondary">{t('inventory.itemNamePreview')}</Typography>
              <Typography sx={{ fontWeight: 700 }}>{previewName || '—'}</Typography>
            </Paper>
          )}

          {category && (
            <>
              <Divider sx={{ my: 2.5 }} />
              {category.trackingMode === 'quantity' && (
                <Box sx={{ mb: 2.5 }}>
                  <ConversionsEditor control={control} name="conversions" units={units} baseUnitName={baseUnit?.name ?? null} />
                </Box>
              )}

              <FormTextField
                control={control}
                name="minStock"
                kind="money"
                label={t('inventory.minStock', { unit: baseUnit?.name ?? '' })}
                helperText={t('inventory.minStockHint')}
              />

              <Divider sx={{ my: 2.5 }} />
              <Typography variant="subtitle2">{t('inventory.openingStock')}</Typography>
              <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
                {t('inventory.openingStockHint')}
              </Typography>

              {category.trackingMode === 'quantity' ? (
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
                  <FormTextField control={control} name="openingQuantity" kind="money" label={t('inventory.quantity')} placeholder="0" />
                  <FormTextField control={control} name="openingUnitId" select label={t('inventory.unit')}>
                    {openingUnits.map((u) => (
                      <MenuItem key={u.id} value={String(u.id)}>
                        {u.name}
                      </MenuItem>
                    ))}
                  </FormTextField>
                </Box>
              ) : (
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
                  <FormTextField control={control} name="rollCount" kind="money" label={t('inventory.rollCount')} placeholder="0" />
                  <FormTextField control={control} name="rollLength" kind="money" label={t('inventory.rollLength', { unit: baseUnit?.name ?? '' })} />
                </Box>
              )}
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={isLoading}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="contained" loading={isLoading} disabled={!category}>
            {t('inventory.addItem')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
