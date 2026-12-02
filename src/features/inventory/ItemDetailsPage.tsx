import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  LinearProgress,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import AddCircleOutlineRounded from '@mui/icons-material/AddCircleOutlineRounded';
import RemoveCircleOutlineRounded from '@mui/icons-material/RemoveCircleOutlineRounded';
import FactCheckRounded from '@mui/icons-material/FactCheckRounded';
import DeleteSweepRounded from '@mui/icons-material/DeleteSweepRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../../components/States';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import {
  useCloseRollMutation,
  useGetInventoryItemQuery,
  useGetItemMovementsQuery,
  useGetItemRollsQuery,
  useGetUnitsQuery,
  useSetItemActiveMutation,
} from '../../services/inventoryApi';
import type { ManualMovementType, Roll } from '../../types/inventory';
import { formatDate, formatRelative } from '../../utils/format';
import { AddRollsDialog, EditItemDialog, IssueRollsDialog, QuantityMovementDialog } from './ItemDialogs';
import { formatBase, formatQty, formatStock, MOVEMENT_COLOR, STOCK_LEVEL_COLOR, stockLevel } from './inventoryFormat';

type DialogState =
  | { kind: 'quantity'; type: ManualMovementType }
  | { kind: 'addRolls' }
  | { kind: 'issueRolls'; type: 'out' | 'waste' }
  | { kind: 'edit' }
  | { kind: 'closeRoll'; roll: Roll }
  | { kind: 'toggleActive' }
  | null;

export default function ItemDetailsPage() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const itemId = Number(useParams().id);
  const validId = Number.isInteger(itemId) && itemId > 0;

  const itemQuery = useGetInventoryItemQuery(itemId, { skip: !validId });
  const movementsQuery = useGetItemMovementsQuery(itemId, { skip: !validId });
  const rollsQuery = useGetItemRollsQuery(itemId, { skip: !validId || itemQuery.data?.trackingMode !== 'roll' });
  const { data: units = [] } = useGetUnitsQuery();
  const [closeRoll, closeRollState] = useCloseRollMutation();
  const [setActive, setActiveState] = useSetItemActiveMutation();

  const [dialog, setDialog] = useState<DialogState>(null);
  const close = () => setDialog(null);
  const item = itemQuery.data;

  const back = (
    <Button component={RouterLink} to="/inventory" startIcon={<ArrowForwardRounded />} color="inherit" sx={{ mb: 2 }}>
      {t('nav.inventory')}
    </Button>
  );

  if (!validId || (itemQuery.isError && toApiError(itemQuery.error).status === 404)) {
    return <>{back}<Alert severity="warning">{t('inventory.itemNotFound')}</Alert></>;
  }
  if (itemQuery.isError) return <>{back}<ErrorState onRetry={itemQuery.refetch} /></>;
  if (!item) {
    return <>{back}<Skeleton variant="rounded" height={140} sx={{ mb: 2.5 }} /><Skeleton variant="rounded" height={360} /></>;
  }

  const level = stockLevel(item);
  const rolls = rollsQuery.data ?? [];
  const openRolls = rolls.filter((r) => r.status === 'open');

  const runCloseRoll = async (roll: Roll) => {
    try {
      await closeRoll({ rollId: roll.id, note: null }).unwrap();
      dispatch(showToast(t('inventory.rollClosed', { code: roll.code })));
      close();
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    }
  };

  const runToggleActive = async () => {
    try {
      await setActive({ id: item.id, isActive: !item.isActive }).unwrap();
      dispatch(showToast(item.isActive ? t('inventory.itemDeactivated') : t('inventory.itemActivated')));
      close();
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    }
  };

  return (
    <>
      {back}

      {/* Header */}
      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: { xs: 2, md: 3 } }}>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { lg: 'center' } }}>
            <Box>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                <Typography variant="h4" component="h1">{item.name}</Typography>
                <Chip size="small" variant="outlined" color="primary" label={item.categoryName} />
                <Chip size="small" color={STOCK_LEVEL_COLOR[level]} variant={level === 'ok' ? 'outlined' : 'filled'} label={t(`inventory.level.${level}`)} />
                {!item.isActive && <Chip size="small" color="error" label={t('customers.inactive')} />}
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {t('inventory.lastMovement')}: {formatRelative(item.lastMovementAt)}
              </Typography>
            </Box>

            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              {item.trackingMode === 'quantity' ? (
                <>
                  <Button variant="contained" color="secondary" startIcon={<AddCircleOutlineRounded />} onClick={() => setDialog({ kind: 'quantity', type: 'in' })}>
                    {t('inventory.actions.in')}
                  </Button>
                  <Button variant="contained" startIcon={<RemoveCircleOutlineRounded />} onClick={() => setDialog({ kind: 'quantity', type: 'out' })}>
                    {t('inventory.actions.out')}
                  </Button>
                  <Button variant="outlined" startIcon={<FactCheckRounded />} onClick={() => setDialog({ kind: 'quantity', type: 'stocktake' })}>
                    {t('inventory.actions.stocktake')}
                  </Button>
                  <Button variant="outlined" color="error" startIcon={<DeleteSweepRounded />} onClick={() => setDialog({ kind: 'quantity', type: 'waste' })}>
                    {t('inventory.actions.waste')}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="contained" color="secondary" startIcon={<AddCircleOutlineRounded />} onClick={() => setDialog({ kind: 'addRolls' })}>
                    {t('inventory.addRolls')}
                  </Button>
                  <Button variant="contained" startIcon={<RemoveCircleOutlineRounded />} disabled={!openRolls.length} onClick={() => setDialog({ kind: 'issueRolls', type: 'out' })}>
                    {t('inventory.actions.out')}
                  </Button>
                  <Button variant="outlined" color="error" startIcon={<DeleteSweepRounded />} disabled={!openRolls.length} onClick={() => setDialog({ kind: 'issueRolls', type: 'waste' })}>
                    {t('inventory.actions.waste')}
                  </Button>
                </>
              )}
              <Button variant="outlined" color="inherit" startIcon={<EditRounded />} onClick={() => setDialog({ kind: 'edit' })}>
                {t('common.edit')}
              </Button>
              <Button
                color={item.isActive ? 'error' : 'success'}
                startIcon={item.isActive ? <BlockRounded /> : <CheckCircleRounded />}
                onClick={() => setDialog({ kind: 'toggleActive' })}
              >
                {item.isActive ? t('customerDetails.deactivate') : t('customerDetails.activate')}
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {/* Summary */}
      <Box sx={{ display: 'grid', gap: 2.5, mb: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
        <Card>
          <CardContent>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1 }}>{t('inventory.currentStock')}</Typography>
            <Typography variant="h5" color={item.stock < 0 ? 'error.main' : 'text.primary'}>{formatStock(item)}</Typography>
            <Typography variant="caption" color="text.secondary">{formatBase(item)}</Typography>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1 }}>{t('inventory.minStockShort')}</Typography>
            <Typography variant="h6">{item.minStock === null ? t('inventory.noMinStock') : formatBase(item, item.minStock)}</Typography>
            {item.trackingMode === 'roll' && (
              <Typography variant="caption" color="text.secondary">{t('inventory.openRolls', { count: openRolls.length })}</Typography>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1 }}>{t('inventory.units')}</Typography>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Chip size="small" color="primary" label={`${t('inventory.baseUnit')}: ${item.baseUnitName}`} />
              {item.conversions.map((c) => (
                <Chip key={c.unitId} size="small" variant="outlined" label={`1 ${c.unitName} = ${formatQty(c.factor)} ${item.baseUnitName}`} />
              ))}
            </Stack>
          </CardContent>
        </Card>
      </Box>

      {/* Rolls */}
      {item.trackingMode === 'roll' && (
        <Card sx={{ mb: 2.5 }}>
          <CardHeader title={t('inventory.rolls')} slotProps={{ title: { variant: 'h6' } }} />
          <TableContainer>
            <Table size="small" sx={{ minWidth: 640 }}>
              <TableHead>
                <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default' } }}>
                  <TableCell>{t('inventory.roll')}</TableCell>
                  <TableCell>{t('inventory.receivedAt')}</TableCell>
                  <TableCell sx={{ width: '35%' }}>{t('inventory.remaining')}</TableCell>
                  <TableCell>{t('inventory.status')}</TableCell>
                  <TableCell align="left" />
                </TableRow>
              </TableHead>
              <TableBody>
                {rollsQuery.isLoading && <TableRow><TableCell colSpan={5}><Skeleton /></TableCell></TableRow>}
                {!rollsQuery.isLoading && rolls.length === 0 && (
                  <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>{t('inventory.noRolls')}</TableCell></TableRow>
                )}
                {[...rolls].sort((a, b) => (a.status === b.status ? a.id - b.id : a.status === 'open' ? -1 : 1)).map((r) => {
                  const pct = r.initialLength ? (r.remaining / r.initialLength) * 100 : 0;
                  return (
                    <TableRow key={r.id} hover sx={{ opacity: r.status === 'closed' ? 0.55 : 1 }}>
                      <TableCell sx={{ fontWeight: 700 }} dir="ltr">{r.code}</TableCell>
                      <TableCell>{formatDate(r.receivedAt)}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                          <LinearProgress
                            variant="determinate"
                            value={pct}
                            color={pct <= 20 ? 'warning' : 'success'}
                            aria-label={t('inventory.remaining')}
                            sx={{ flex: 1, height: 8, borderRadius: 4 }}
                          />
                          <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                            {t('inventory.remainingOf', { remaining: formatQty(r.remaining, 2), total: formatQty(r.initialLength, 2), unit: item.baseUnitName })}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Chip size="small" color={r.status === 'open' ? 'success' : 'default'} variant="outlined" label={t(`inventory.rollStatus.${r.status}`)} />
                      </TableCell>
                      <TableCell align="left">
                        {r.status === 'open' && (
                          <Tooltip describeChild title={t('inventory.closeRollHint')}>
                            <Button size="small" color="error" onClick={() => setDialog({ kind: 'closeRoll', roll: r })}>
                              {t('inventory.closeRoll')}
                            </Button>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {/* Movements */}
      <Card>
        <CardHeader title={t('inventory.itemCard')} subheader={t('inventory.itemCardHint')} slotProps={{ title: { variant: 'h6' } }} />
        {movementsQuery.isError ? (
          <Box sx={{ p: 2 }}><ErrorState onRetry={movementsQuery.refetch} /></Box>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ minWidth: 760 }}>
              <TableHead>
                <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default', whiteSpace: 'nowrap' } }}>
                  <TableCell>{t('statement.date')}</TableCell>
                  <TableCell>{t('inventory.movementType')}</TableCell>
                  <TableCell>{t('inventory.quantity')}</TableCell>
                  {item.trackingMode === 'roll' && <TableCell>{t('inventory.roll')}</TableCell>}
                  <TableCell>{t('customerForm.notes')}</TableCell>
                  <TableCell align="left">{t('statement.balance')}</TableCell>
                  <TableCell>{t('inventory.by')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {movementsQuery.isLoading &&
                  Array.from({ length: 4 }).map((_, i) => <TableRow key={i}><TableCell colSpan={7}><Skeleton /></TableCell></TableRow>)}
                {movementsQuery.data?.length === 0 && (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>{t('inventory.noMovements')}</TableCell></TableRow>
                )}
                {movementsQuery.data?.map((m) => (
                  <TableRow key={m.id} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(m.date)}</TableCell>
                    <TableCell><Chip size="small" variant="outlined" color={MOVEMENT_COLOR[m.type]} label={t(`inventory.movement.${m.type}`)} /></TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700, color: m.quantity < 0 ? 'error.main' : 'success.main' }}>
                        {m.quantity > 0 ? '+' : '−'}
                        {formatBase(item, Math.abs(m.quantity))}
                      </Typography>
                      {m.enteredUnitName !== item.baseUnitName && (
                        <Typography variant="caption" color="text.secondary">
                          {formatQty(m.enteredQuantity)} {m.enteredUnitName}
                        </Typography>
                      )}
                    </TableCell>
                    {item.trackingMode === 'roll' && <TableCell dir="ltr" sx={{ textAlign: 'right' }}>{m.rollCode ?? '—'}</TableCell>}
                    <TableCell sx={{ color: 'text.secondary', maxWidth: 260 }}>{m.note ?? '—'}</TableCell>
                    <TableCell align="left" sx={{ fontWeight: 700, whiteSpace: 'nowrap', color: m.balanceAfter < 0 ? 'error.main' : 'text.primary' }}>
                      {formatBase(item, m.balanceAfter)}
                    </TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>{m.createdBy}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* Dialogs */}
      {dialog?.kind === 'quantity' && <QuantityMovementDialog open onClose={close} item={item} type={dialog.type} />}
      {dialog?.kind === 'addRolls' && <AddRollsDialog open onClose={close} item={item} />}
      {dialog?.kind === 'issueRolls' && <IssueRollsDialog open onClose={close} item={item} rolls={rolls} type={dialog.type} />}
      {dialog?.kind === 'edit' && <EditItemDialog open onClose={close} item={item} units={units} />}
      <ConfirmDialog
        open={dialog?.kind === 'closeRoll'}
        title={t('inventory.closeRollTitle', { code: dialog?.kind === 'closeRoll' ? dialog.roll.code : '' })}
        message={
          dialog?.kind === 'closeRoll'
            ? t('inventory.closeRollBody', { remaining: formatBase(item, dialog.roll.remaining) })
            : ''
        }
        confirmLabel={t('inventory.closeRoll')}
        color="error"
        loading={closeRollState.isLoading}
        onConfirm={() => dialog?.kind === 'closeRoll' && runCloseRoll(dialog.roll)}
        onClose={close}
      />
      <ConfirmDialog
        open={dialog?.kind === 'toggleActive'}
        title={item.isActive ? t('inventory.deactivateItemTitle') : t('inventory.activateItemTitle')}
        message={item.isActive ? t('inventory.deactivateItemBody') : t('inventory.activateItemBody')}
        confirmLabel={item.isActive ? t('customerDetails.deactivate') : t('customerDetails.activate')}
        color={item.isActive ? 'error' : 'success'}
        loading={setActiveState.isLoading}
        onConfirm={runToggleActive}
        onClose={close}
      />
    </>
  );
}
