import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  IconButton,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import RestoreRounded from '@mui/icons-material/RestoreRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { ErrorState } from '../../components/States';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import {
  useAddOptionMutation,
  useGetInventoryCategoriesQuery,
  useGetUnitsQuery,
  useRemoveAttributeMutation,
  useRemoveCategoryMutation,
  useRemoveOptionMutation,
  useRemoveUnitMutation,
} from '../../services/inventoryApi';
import type { CategoryAttribute, InventoryCategory, Unit } from '../../types/inventory';
import { AttributeDialog, CategoryDialog, UnitDialog } from './SettingsDialogs';
import { optionText } from './inventoryFormat';

type RemoveResult = 'deleted' | 'deactivated' | 'activated';

const useRemoveFeedback = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  return async (action: () => Promise<RemoveResult>) => {
    try {
      const result = await action();
      dispatch(showToast(t(`inventory.result.${result}`), result === 'deactivated' ? 'info' : 'success'));
      return true;
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
      return false;
    }
  };
};

// ---------------------------------------------------------------------------- option add form

function AddOptionForm({ attribute }: { attribute: CategoryAttribute }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [addOption, { isLoading }] = useAddOptionMutation();
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [error, setError] = useState<string | null>(null);

  const num = (v: string) => (/^\d+(\.\d+)?$/.test(v.trim()) && Number(v) > 0 ? Number(v) : null);

  const submit = async () => {
    setError(null);
    let data;
    if (attribute.kind === 'list') {
      if (!label.trim()) return setError(t('inventory.optionRequired'));
      data = { label: label.trim(), value: null, width: null, height: null };
    } else if (attribute.kind === 'measure') {
      const v = num(value);
      if (v === null) return setError(t('inventory.numberRequired'));
      data = { label: null, value: v, width: null, height: null };
    } else {
      const w = num(width);
      const h = num(height);
      if (w === null || h === null) return setError(t('inventory.sizeRequired'));
      data = { label: label.trim() || null, value: null, width: w, height: h };
    }
    try {
      await addOption({ attributeId: attribute.id, data }).unwrap();
      setLabel('');
      setValue('');
      setWidth('');
      setHeight('');
      dispatch(showToast(t('inventory.optionAdded')));
    } catch (err) {
      setError(toApiError(err).message);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submit();
    }
  };

  const numericProps = { htmlInput: { inputMode: 'decimal' as const, dir: 'ltr' } };

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', flexWrap: 'wrap', rowGap: 1 }}>
      {attribute.kind !== 'measure' && (
        <TextField
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={attribute.kind === 'size' ? t('inventory.sizeNamePlaceholder') : t('inventory.newOption')}
          slotProps={{ htmlInput: { 'aria-label': t('inventory.newOption') } }}
          sx={{ width: attribute.kind === 'size' ? 140 : 200 }}
        />
      )}
      {attribute.kind === 'measure' && (
        <TextField
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={attribute.unitLabel ?? ''}
          slotProps={{ htmlInput: { ...numericProps.htmlInput, 'aria-label': t('inventory.newOption') } }}
          sx={{ width: 120 }}
        />
      )}
      {attribute.kind === 'size' && (
        <>
          <TextField value={width} onChange={(e) => setWidth(e.target.value)} onKeyDown={onKeyDown} placeholder={t('inventory.width')} slotProps={{ htmlInput: { ...numericProps.htmlInput, 'aria-label': t('inventory.width') } }} sx={{ width: 90 }} />
          <Typography sx={{ pt: 1 }}>×</Typography>
          <TextField value={height} onChange={(e) => setHeight(e.target.value)} onKeyDown={onKeyDown} placeholder={t('inventory.height')} slotProps={{ htmlInput: { ...numericProps.htmlInput, 'aria-label': t('inventory.height') } }} sx={{ width: 90 }} />
          <Typography sx={{ pt: 1 }} color="text.secondary">سم</Typography>
        </>
      )}
      <Button variant="outlined" size="small" onClick={submit} loading={isLoading} startIcon={<AddRounded />} sx={{ mt: 0.25 }}>
        {t('common.add')}
      </Button>
      {error && (
        <Typography variant="caption" color="error.main" sx={{ width: '100%' }}>
          {error}
        </Typography>
      )}
    </Stack>
  );
}

// ---------------------------------------------------------------------------- attribute row

function AttributeRow({ attribute, onEdit, onRemove }: { attribute: CategoryAttribute; onEdit: () => void; onRemove: () => void }) {
  const { t } = useTranslation();
  const [removeOption] = useRemoveOptionMutation();
  const feedback = useRemoveFeedback();

  return (
    <Box sx={{ py: 2, opacity: attribute.isActive ? 1 : 0.55 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
        <Typography sx={{ fontWeight: 700 }}>{attribute.name}</Typography>
        <Chip size="small" variant="outlined" label={t(`inventory.kind.${attribute.kind}`)} />
        {!attribute.isActive && <Chip size="small" color="error" label={t('customers.inactive')} />}
        <Box sx={{ flex: 1 }} />
        <Tooltip title={t('common.edit')}>
          <IconButton size="small" onClick={onEdit} aria-label={t('common.edit')}>
            <EditRounded fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title={attribute.isActive ? t('inventory.removeHint') : t('inventory.reactivate')}>
          <IconButton size="small" onClick={onRemove} aria-label={attribute.isActive ? t('common.delete') : t('inventory.reactivate')}>
            {attribute.isActive ? <DeleteOutlineRounded fontSize="small" /> : <RestoreRounded fontSize="small" />}
          </IconButton>
        </Tooltip>
      </Stack>

      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
        {attribute.options.length === 0 && (
          <Typography variant="body2" color="text.secondary">{t('inventory.noOptions')}</Typography>
        )}
        {attribute.options.map((o) => {
          const text = optionText(o, attribute);
          return (
            <Tooltip
              key={o.id}
              describeChild
              title={
                !o.isActive
                  ? t('inventory.optionInactiveHint')
                  : o.usageCount > 0
                    ? t('inventory.optionUsedHint', { count: o.usageCount })
                    : t('inventory.optionUnusedHint')
              }
            >
              <Chip
                label={text}
                icon={o.usageCount > 0 && o.isActive ? <LockRounded sx={{ fontSize: 14 }} /> : undefined}
                color={o.isActive ? 'primary' : 'default'}
                variant={o.isActive ? 'outlined' : 'filled'}
                sx={{ textDecoration: o.isActive ? 'none' : 'line-through' }}
                onClick={!o.isActive ? () => feedback(() => removeOption(o.id).unwrap()) : undefined}
                onDelete={o.isActive ? () => feedback(() => removeOption(o.id).unwrap()) : undefined}
              />
            </Tooltip>
          );
        })}
      </Stack>

      {attribute.isActive && <AddOptionForm attribute={attribute} />}
    </Box>
  );
}

// ---------------------------------------------------------------------------- category card

function CategoryCard({ category, units, onEdit }: { category: InventoryCategory; units: Unit[]; onEdit: () => void }) {
  const { t } = useTranslation();
  const [attrDialog, setAttrDialog] = useState<{ open: boolean; attribute: CategoryAttribute | null }>({ open: false, attribute: null });
  const [confirm, setConfirm] = useState<'category' | CategoryAttribute | null>(null);
  const [removeCategory, removeCategoryState] = useRemoveCategoryMutation();
  const [removeAttribute, removeAttributeState] = useRemoveAttributeMutation();
  const feedback = useRemoveFeedback();
  const baseUnit = units.find((u) => u.id === category.baseUnitId)?.name ?? '—';

  const runRemove = async () => {
    const ok =
      confirm === 'category'
        ? await feedback(() => removeCategory(category.id).unwrap())
        : confirm
          ? await feedback(() => removeAttribute(confirm.id).unwrap())
          : false;
    if (ok) setConfirm(null);
  };

  return (
    <Card sx={{ opacity: category.isActive ? 1 : 0.6 }}>
      <CardContent sx={{ pb: 1 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
            <Typography variant="h6">{category.name}</Typography>
            <Chip size="small" color="secondary" variant="outlined" label={category.trackingMode === 'roll' ? t('inventory.byRoll') : t('inventory.byQuantity')} />
            <Chip size="small" variant="outlined" label={`${t('inventory.baseUnit')}: ${baseUnit}`} />
            {category.defaultConversions.map((c) => (
              <Chip key={c.unitId} size="small" variant="outlined" label={`${units.find((u) => u.id === c.unitId)?.name} = ${c.factor} ${baseUnit}`} />
            ))}
            <Chip size="small" label={t('inventory.itemsCount', { count: category.itemsCount })} />
            {!category.isActive && <Chip size="small" color="error" label={t('customers.inactive')} />}
          </Stack>
          <Stack direction="row" spacing={1}>
            <Button size="small" startIcon={<EditRounded />} onClick={onEdit}>{t('common.edit')}</Button>
            <Button
              size="small"
              color={category.isActive ? 'error' : 'success'}
              startIcon={category.isActive ? <DeleteOutlineRounded /> : <RestoreRounded />}
              onClick={() => (category.isActive ? setConfirm('category') : feedback(() => removeCategory(category.id).unwrap()))}
            >
              {category.isActive ? t('common.delete') : t('inventory.reactivate')}
            </Button>
          </Stack>
        </Stack>

        <Divider sx={{ mt: 2 }} />
        <Stack divider={<Divider flexItem />}>
          {category.attributes.map((a) => (
            <AttributeRow
              key={a.id}
              attribute={a}
              onEdit={() => setAttrDialog({ open: true, attribute: a })}
              onRemove={() => (a.isActive ? setConfirm(a) : feedback(() => removeAttribute(a.id).unwrap()))}
            />
          ))}
        </Stack>
        {category.isActive && (
          <Button startIcon={<AddRounded />} sx={{ my: 1 }} onClick={() => setAttrDialog({ open: true, attribute: null })}>
            {t('inventory.addAttribute')}
          </Button>
        )}
      </CardContent>

      <AttributeDialog
        open={attrDialog.open}
        onClose={() => setAttrDialog({ open: false, attribute: null })}
        categoryId={category.id}
        attribute={attrDialog.attribute}
      />
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'category' ? t('inventory.removeCategoryTitle', { name: category.name }) : t('inventory.removeAttributeTitle', { name: confirm ? confirm.name : '' })}
        message={t('inventory.removeExplain')}
        confirmLabel={t('common.delete')}
        color="error"
        loading={removeCategoryState.isLoading || removeAttributeState.isLoading}
        onConfirm={runRemove}
        onClose={() => setConfirm(null)}
      />
    </Card>
  );
}

// ---------------------------------------------------------------------------- units panel

function UnitsPanel({ units }: { units: Unit[] }) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<{ open: boolean; unit: Unit | null }>({ open: false, unit: null });
  const [removeUnit] = useRemoveUnitMutation();
  const feedback = useRemoveFeedback();

  return (
    <Card>
      <Stack direction="row" sx={{ p: 2, justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="body2" color="text.secondary">{t('inventory.unitsHint')}</Typography>
        <Button variant="contained" startIcon={<AddRounded />} onClick={() => setDialog({ open: true, unit: null })}>
          {t('inventory.addUnit')}
        </Button>
      </Stack>
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default' } }}>
              <TableCell>{t('inventory.unitName')}</TableCell>
              <TableCell>{t('inventory.decimals')}</TableCell>
              <TableCell>{t('inventory.usage')}</TableCell>
              <TableCell align="left" />
            </TableRow>
          </TableHead>
          <TableBody>
            {units.map((u) => (
              <TableRow key={u.id} hover sx={{ opacity: u.isActive ? 1 : 0.55 }}>
                <TableCell sx={{ fontWeight: 700 }}>
                  {u.name} {!u.isActive && <Chip size="small" color="error" label={t('customers.inactive')} sx={{ ms: 1 }} />}
                </TableCell>
                <TableCell>{u.decimals === 0 ? t('inventory.wholeOnly') : t('inventory.decimalPlaces', { count: u.decimals })}</TableCell>
                <TableCell>{u.usageCount ? t('inventory.usedIn', { count: u.usageCount }) : t('inventory.notUsed')}</TableCell>
                <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>
                  <IconButton size="small" onClick={() => setDialog({ open: true, unit: u })} aria-label={t('common.edit')}>
                    <EditRounded fontSize="small" />
                  </IconButton>
                  <Tooltip title={u.isActive ? t('inventory.removeHint') : t('inventory.reactivate')}>
                    <IconButton size="small" onClick={() => feedback(() => removeUnit(u.id).unwrap())} aria-label={u.isActive ? t('common.delete') : t('inventory.reactivate')}>
                      {u.isActive ? <DeleteOutlineRounded fontSize="small" /> : <RestoreRounded fontSize="small" />}
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <UnitDialog open={dialog.open} unit={dialog.unit} onClose={() => setDialog({ open: false, unit: null })} />
    </Card>
  );
}

// ---------------------------------------------------------------------------- page

export default function InventorySettingsPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'categories' | 'units'>('categories');
  const [categoryDialog, setCategoryDialog] = useState<{ open: boolean; category: InventoryCategory | null }>({ open: false, category: null });
  const categoriesQuery = useGetInventoryCategoriesQuery();
  const unitsQuery = useGetUnitsQuery();
  const units = unitsQuery.data ?? [];
  const loading = categoriesQuery.isLoading || unitsQuery.isLoading;

  return (
    <>
      <Button component={RouterLink} to="/inventory" startIcon={<ArrowForwardRounded />} color="inherit" sx={{ mb: 2 }}>
        {t('nav.inventory')}
      </Button>
      <PageHeader
        title={t('inventory.settingsTitle')}
        subtitle={t('inventory.settingsSubtitle')}
        actions={
          tab === 'categories' && (
            <Button variant="contained" startIcon={<AddRounded />} onClick={() => setCategoryDialog({ open: true, category: null })}>
              {t('inventory.addCategory')}
            </Button>
          )
        }
      />

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2.5 }} indicatorColor="secondary">
        <Tab value="categories" label={t('inventory.categoriesTab')} sx={{ fontWeight: 700 }} />
        <Tab value="units" label={t('inventory.unitsTab')} sx={{ fontWeight: 700 }} />
      </Tabs>

      {(categoriesQuery.isError || unitsQuery.isError) && (
        <ErrorState onRetry={() => { void categoriesQuery.refetch(); void unitsQuery.refetch(); }} />
      )}

      {loading && <Skeleton variant="rounded" height={320} />}

      {!loading && tab === 'categories' && (
        <Stack spacing={2.5}>
          {categoriesQuery.data?.map((c) => (
            <CategoryCard key={c.id} category={c} units={units} onEdit={() => setCategoryDialog({ open: true, category: c })} />
          ))}
        </Stack>
      )}

      {!loading && tab === 'units' && <UnitsPanel units={units} />}

      <CategoryDialog
        open={categoryDialog.open}
        category={categoryDialog.category}
        units={units}
        onClose={() => setCategoryDialog({ open: false, category: null })}
      />
    </>
  );
}
