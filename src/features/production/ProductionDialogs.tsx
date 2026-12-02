import { useState } from 'react';
import { Alert, Box, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '../../components/FormDialog';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import { useGetInventoryItemsQuery, useGetItemRollsQuery } from '../../services/inventoryApi';
import {
  useAddProductionMaterialMutation,
  useCancelProductionOrderMutation,
  useCompleteProductionOrderMutation,
} from '../../services/productionApi';
import type { ProductionOrder } from '../../types/production';
import { formatQty } from '../inventory/inventoryFormat';
import { ItemPicker } from '../suppliers/shared';

const NUM = /^\d+(\.\d{1,3})?$/;

// ============================================================================ complete

export function CompleteDialog({ order, onClose }: { order: ProductionOrder; onClose: () => void }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [complete, { isLoading }] = useCompleteProductionOrderMutation();
  const [rows, setRows] = useState(() => order.materials.map((m) => ({ id: m.id, used: String(m.baseQuantity), wasted: '0' })));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const parsed = order.materials.map((m, i) => {
    const used = NUM.test(rows[i].used) ? Number(rows[i].used) : NaN;
    const wasted = rows[i].wasted === '' ? 0 : NUM.test(rows[i].wasted) ? Number(rows[i].wasted) : NaN;
    return { m, used, wasted, diff: Math.round((used - m.baseQuantity) * 1000) / 1000 };
  });
  const invalid = parsed.some((p) => Number.isNaN(p.used) || Number.isNaN(p.wasted) || p.wasted > p.used);

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (invalid) return setError(t('production.completeInvalid'));
    try {
      await complete({ orderId: order.id, lines: parsed.map((p) => ({ materialId: p.m.id, actualUsed: p.used, wasted: p.wasted })), note: note.trim() || null }).unwrap();
      dispatch(showToast(t('production.completed', { number: order.number })));
      onClose();
    } catch (err) {
      setError(toApiError(err).message);
    }
  };

  return (
    <FormDialog open title={t('production.completeTitle')} subtitle={`${order.number} — ${order.jobName}`} saving={isLoading} submitLabel={t('production.completeSubmit')} submitColor="success" rootError={error ?? undefined} maxWidth="md" onClose={onClose} onSubmit={submit}>
      <Alert severity="info" sx={{ mb: 2 }}>{t('production.completeHint')}</Alert>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small" sx={{ minWidth: 640 }}>
          <TableHead>
            <TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', whiteSpace: 'nowrap' } }}>
              <TableCell>{t('inventory.item')}</TableCell>
              <TableCell>{t('production.issued')}</TableCell>
              <TableCell>{t('production.actualUsed')}</TableCell>
              <TableCell>{t('production.ofWhichWaste')}</TableCell>
              <TableCell>{t('production.effect')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {parsed.map((p, i) => (
              <TableRow key={p.m.id}>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.m.itemName}</Typography>
                  {p.m.rollCode && <Typography variant="caption" color="text.secondary" dir="ltr">{p.m.rollCode}</Typography>}
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatQty(p.m.baseQuantity)} {p.m.baseUnitName}</TableCell>
                <TableCell sx={{ minWidth: 120 }}>
                  <TextField
                    value={rows[i].used}
                    onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? { ...x, used: e.target.value } : x)))}
                    error={Number.isNaN(p.used)}
                    slotProps={{ htmlInput: { inputMode: 'decimal', dir: 'ltr', 'aria-label': `${t('production.actualUsed')} ${p.m.itemName}` } }}
                  />
                </TableCell>
                <TableCell sx={{ minWidth: 110 }}>
                  <TextField
                    value={rows[i].wasted}
                    onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? { ...x, wasted: e.target.value } : x)))}
                    error={Number.isNaN(p.wasted) || p.wasted > p.used}
                    slotProps={{ htmlInput: { inputMode: 'decimal', dir: 'ltr', 'aria-label': `${t('production.ofWhichWaste')} ${p.m.itemName}` } }}
                  />
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 700, color: p.diff > 0 ? 'error.main' : p.diff < 0 ? 'success.main' : 'text.secondary' }}>
                  {Number.isNaN(p.diff) || p.diff === 0
                    ? t('production.noChange')
                    : p.diff > 0
                      ? t('production.extraIssue', { qty: formatQty(p.diff), unit: p.m.baseUnitName })
                      : t('production.returnToStock', { qty: formatQty(-p.diff), unit: p.m.baseUnitName })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      <TextField value={note} onChange={(e) => setNote(e.target.value)} label={t('customerForm.notes')} fullWidth sx={{ mt: 2 }} />
    </FormDialog>
  );
}

// ============================================================================ add material

export function AddMaterialDialog({ order, onClose }: { order: ProductionOrder; onClose: () => void }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { data: items = [] } = useGetInventoryItemsQuery();
  const [add, { isLoading }] = useAddProductionMaterialMutation();
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitId, setUnitId] = useState('');
  const [rollId, setRollId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const item = items.find((i) => String(i.id) === itemId);
  const { data: rolls = [] } = useGetItemRollsQuery(item?.id ?? 0, { skip: item?.trackingMode !== 'roll' });

  const selectItem = (id: string) => {
    const next = items.find((i) => String(i.id) === id);
    setItemId(id);
    setUnitId(next ? String(next.baseUnitId) : '');
    setRollId('');
  };

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    setError(null);
    if (!item || !NUM.test(quantity) || Number(quantity) <= 0) return setError(t('production.addMaterialInvalid'));
    try {
      await add({
        id: order.id,
        material: { itemId: item.id, quantity: Number(quantity), unitId: item.trackingMode === 'quantity' ? Number(unitId) : null, rollId: item.trackingMode === 'roll' ? Number(rollId) || null : null },
      }).unwrap();
      dispatch(showToast(t('production.materialAdded')));
      onClose();
    } catch (err) {
      setError(toApiError(err).message);
    }
  };

  return (
    <FormDialog open title={t('production.addMaterialTitle')} subtitle={`${order.number} — ${order.jobName}`} saving={isLoading} submitLabel={t('production.issue')} rootError={error ?? undefined} onClose={onClose} onSubmit={submit}>
      <Stack spacing={2}>
        <ItemPicker items={items.filter((i) => i.isActive)} value={itemId} onChange={selectItem} label={t('inventory.item')} />
        {item && (
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
            {item.trackingMode === 'roll' ? (
              <TextField select value={rollId} onChange={(e) => setRollId(e.target.value)} label={t('inventory.roll')}>
                {rolls.filter((r) => r.status === 'open').map((r) => (
                  <MenuItem key={r.id} value={String(r.id)}>{r.code} — {formatQty(r.remaining, 2)} {item.baseUnitName}</MenuItem>
                ))}
              </TextField>
            ) : (
              <TextField select value={unitId} onChange={(e) => setUnitId(e.target.value)} label={t('inventory.unit')}>
                {[{ unitId: item.baseUnitId, unitName: item.baseUnitName }, ...item.conversions].map((u) => (
                  <MenuItem key={u.unitId} value={String(u.unitId)}>{u.unitName}</MenuItem>
                ))}
              </TextField>
            )}
            <TextField
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              label={item.trackingMode === 'roll' ? t('inventory.length', { unit: item.baseUnitName }) : t('inventory.quantity')}
              slotProps={{ htmlInput: { inputMode: 'decimal', dir: 'ltr' } }}
            />
          </Box>
        )}
      </Stack>
    </FormDialog>
  );
}

// ============================================================================ cancel

export function CancelOrderDialog({ order, onClose }: { order: ProductionOrder; onClose: () => void }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [cancel, { isLoading }] = useCancelProductionOrderMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    try {
      await cancel({ id: order.id, reason }).unwrap();
      dispatch(showToast(t('production.cancelled', { number: order.number })));
      onClose();
    } catch (err) {
      setError(toApiError(err).fieldErrors?.reason ?? toApiError(err).message);
    }
  };
  return (
    <FormDialog open title={t('production.cancelTitle')} subtitle={`${order.number} — ${order.jobName}`} saving={isLoading} submitLabel={t('production.cancelSubmit')} submitColor="error" rootError={error ?? undefined} onClose={onClose} onSubmit={submit}>
      <Alert severity="warning" sx={{ mb: 2 }}>{t('production.cancelHint')}</Alert>
      <TextField value={reason} onChange={(e) => setReason(e.target.value)} label={t('production.cancelReason')} required fullWidth autoFocus />
    </FormDialog>
  );
}
