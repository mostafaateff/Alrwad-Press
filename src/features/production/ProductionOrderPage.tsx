import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Divider,
  Skeleton,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import PrintRounded from '@mui/icons-material/PrintRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import CancelRounded from '@mui/icons-material/CancelRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../../components/States';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import { useGetProductionOrderQuery, useSetProductionStatusMutation } from '../../services/productionApi';
import { PRODUCTION_FLOW, type ProductionOrder } from '../../types/production';
import { formatDate } from '../../utils/format';
import { formatQty } from '../inventory/inventoryFormat';
import { AddMaterialDialog, CancelOrderDialog, CompleteDialog } from './ProductionDialogs';
import { nextStatus, prevStatus, STATUS_COLOR, TYPE_COLOR } from './productionFormat';

const dims = (w: number | null, h: number | null) => (w && h ? `⁦${w}×${h}⁩` : '—');

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Stack direction="row" spacing={1} sx={{ py: 0.75, borderBottom: '1px dashed', borderColor: 'divider', alignItems: 'baseline' }}>
      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 150, fontWeight: 600 }}>{label}:</Typography>
      <Typography variant="body2" sx={{ fontWeight: 700 }}>{value || '—'}</Typography>
    </Stack>
  );
}

function SpecsBlock({ order }: { order: ProductionOrder }) {
  const { t } = useTranslation();
  const s = order.specs;
  if (s.type === 'offset') {
    const o = s.offset;
    return (
      <>
        <Field label={t('production.colors')} value={o.colors} />
        <Field label={t('production.sides')} value={o.sides === 'two' ? t('production.sidesTwo') : t('production.sidesOne')} />
        <Field label={t('production.printSize')} value={dims(o.printWidth, o.printHeight)} />
        <Field label={t('production.quantity')} value={formatQty(o.quantity)} />
        <Field label={t('production.cutSize')} value={`${dims(o.cutWidth, o.cutHeight)}${o.perSheet ? ` — ${t('production.perSheetValue', { n: o.perSheet })}` : ''}`} />
        <Field label={t('production.plates')} value={`${o.plates === 'new' ? t('production.platesNew') : t('production.platesOld')}${o.platesNote ? ` — ${o.platesNote}` : ''}`} />
      </>
    );
  }
  if (s.type === 'banner') {
    return (
      <>
        <Field label={t('production.pieceSize')} value={`${dims(s.banner.pieceWidth, s.banner.pieceLength)} ${t('production.meter')}`} />
        <Field label={t('production.pieces')} value={formatQty(s.banner.pieces)} />
      </>
    );
  }
  return (
    <>
      <Field label={t('production.copies')} value={formatQty(s.photocopy.copies)} />
      <Field label={t('production.paperSize')} value={s.photocopy.size} />
      <Field label={t('production.colorMode')} value={s.photocopy.color ? t('production.colorCopy') : t('production.bwCopy')} />
      <Field label={t('production.sides')} value={s.photocopy.sides === 'two' ? t('production.sidesTwo') : t('production.sidesOne')} />
    </>
  );
}

type DialogKind = 'complete' | 'material' | 'cancel' | null;

export default function ProductionOrderPage() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const id = Number(useParams().id);
  const valid = Number.isInteger(id) && id > 0;
  const { data: order, isError, error, refetch } = useGetProductionOrderQuery(id, { skip: !valid });
  const [setStatus, statusState] = useSetProductionStatusMutation();
  const [dialog, setDialog] = useState<DialogKind>(null);

  const back = (
    <Button component={RouterLink} to="/production-orders" startIcon={<ArrowForwardRounded />} color="inherit" className="no-print" sx={{ mb: 2 }}>
      {t('nav.productionOrders')}
    </Button>
  );
  if (!valid || (isError && toApiError(error).status === 404)) return <>{back}<Alert severity="warning">{t('production.notFound')}</Alert></>;
  if (isError) return <>{back}<ErrorState onRetry={refetch} /></>;
  if (!order) return <>{back}<Skeleton variant="rounded" height={520} /></>;

  const open = order.status !== 'done' && order.status !== 'cancelled';
  const next = nextStatus(order.status);
  const prev = prevStatus(order.status);
  const move = async (status: NonNullable<typeof next>) => {
    try {
      await setStatus({ id: order.id, status }).unwrap();
      dispatch(showToast(t('production.movedTo', { status: t(`production.status.${status}`) })));
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    }
  };

  return (
    <>
      {back}

      {/* Actions (screen only) */}
      <Card className="no-print" sx={{ mb: 2.5 }}>
        <CardContent>
          {order.status === 'cancelled' ? (
            <Alert severity="error">{t('production.isCancelled')}</Alert>
          ) : (
            <Stepper activeStep={PRODUCTION_FLOW.indexOf(order.status)} alternativeLabel sx={{ mb: 2.5 }}>
              {PRODUCTION_FLOW.map((s) => (
                <Step key={s} completed={PRODUCTION_FLOW.indexOf(s) < PRODUCTION_FLOW.indexOf(order.status) || order.status === 'done'}>
                  <StepLabel>{t(`production.status.${s}`)}</StepLabel>
                </Step>
              ))}
            </Stepper>
          )}
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {open && next && next !== 'done' && (
              <Button variant="contained" onClick={() => move(next)} loading={statusState.isLoading}>
                {t('production.moveTo', { status: t(`production.status.${next}`) })}
              </Button>
            )}
            {open && (order.status === 'printing' || order.status === 'finishing') && (
              <Button variant="contained" color="success" startIcon={<TaskAltRounded />} onClick={() => setDialog('complete')}>{t('production.completeTitle')}</Button>
            )}
            {open && prev && (
              <Button color="inherit" startIcon={<UndoRounded />} onClick={() => move(prev)} disabled={statusState.isLoading}>
                {t('production.backTo', { status: t(`production.status.${prev}`) })}
              </Button>
            )}
            {open && <Button variant="outlined" startIcon={<AddRounded />} onClick={() => setDialog('material')}>{t('production.addMaterialTitle')}</Button>}
            <Box sx={{ flex: 1 }} />
            <Button variant="outlined" startIcon={<PrintRounded />} onClick={() => window.print()}>{t('statement.print')}</Button>
            {open && <Button color="error" startIcon={<CancelRounded />} onClick={() => setDialog('cancel')}>{t('production.cancelTitle')}</Button>}
          </Stack>
        </CardContent>
      </Card>

      {/* The sheet (printed for the floor) */}
      <Card sx={{ maxWidth: 900, mx: 'auto', '@media print': { border: 0, maxWidth: '100%' } }}>
        <CardContent sx={{ p: { xs: 2, md: 4 } }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', p: 2, borderRadius: 2, bgcolor: 'primary.main', color: 'primary.contrastText', mb: 3 }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <img src="/logo.png" alt="" width={48} height={48} style={{ borderRadius: '50%', border: '2px solid #fff' }} />
              <Box>
                <Typography variant="h6" sx={{ lineHeight: 1.2 }}>{t('app.name')}</Typography>
                <Typography variant="caption" sx={{ opacity: 0.85 }}>{t('production.sheetTitle', { type: t(`production.types.${order.type}`) })}</Typography>
              </Box>
            </Stack>
            <Box sx={{ textAlign: 'end' }}>
              <Typography variant="caption" sx={{ opacity: 0.85 }}>{t('production.orderNo')}</Typography>
              <Typography variant="h5" dir="ltr" sx={{ fontWeight: 800, letterSpacing: 1 }}>{order.number}</Typography>
            </Box>
          </Stack>

          <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: 'wrap', rowGap: 1 }}>
            <Chip size="small" label={t(`production.types.${order.type}`)} sx={{ bgcolor: alpha(TYPE_COLOR[order.type], 0.1), color: TYPE_COLOR[order.type], fontWeight: 700 }} />
            <Chip size="small" label={t(`production.status.${order.status}`)} sx={{ bgcolor: alpha(STATUS_COLOR[order.status], 0.12), color: STATUS_COLOR[order.status], fontWeight: 700 }} />
          </Stack>

          <Box sx={{ display: 'grid', gap: { xs: 0, md: 4 }, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
            <Box>
              <Field label={t('production.jobName')} value={order.jobName} />
              <Field label={t('production.customer')} value={order.customerName} />
              {order.orderNumber && (
                <Field label={t('production.linkedOrder')} value={<RouterLink to={`/orders/${order.orderId}`} dir="ltr">#{order.orderNumber}</RouterLink>} />
              )}
              <Field label={t('production.date')} value={formatDate(order.date)} />
              <Field label={t('production.machine')} value={order.machineName} />
            </Box>
            <Box>
              <SpecsBlock order={order} />
            </Box>
          </Box>

          <Typography variant="subtitle1" sx={{ mt: 3, mb: 1 }}>{t('production.materials')}</Typography>
          <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ '& th': { fontWeight: 700, bgcolor: 'background.default', whiteSpace: 'nowrap' } }}>
                  <TableCell>{t('inventory.item')}</TableCell>
                  <TableCell>{t('production.issued')}</TableCell>
                  {order.status === 'done' && <TableCell>{t('production.actualUsed')}</TableCell>}
                  {order.status === 'done' && <TableCell>{t('production.waste')}</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {order.materials.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {m.itemName}
                        {m.extra && <Chip size="small" label={t('production.extra')} sx={{ ms: 1 }} />}
                      </Typography>
                      {m.rollCode && <Typography variant="caption" color="text.secondary">{t('inventory.roll')} <span dir="ltr">{m.rollCode}</span></Typography>}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                      {formatQty(m.quantity)} {m.unitName}
                      {m.unitName !== m.baseUnitName && <Typography variant="caption" color="text.secondary" component="span"> ({formatQty(m.baseQuantity)} {m.baseUnitName})</Typography>}
                    </TableCell>
                    {order.status === 'done' && <TableCell sx={{ whiteSpace: 'nowrap' }}>{m.actualUsed === null ? '—' : `${formatQty(m.actualUsed)} ${m.baseUnitName}`}</TableCell>}
                    {order.status === 'done' && <TableCell sx={{ whiteSpace: 'nowrap', color: m.wasted ? 'error.main' : 'text.secondary' }}>{m.wasted ? `${formatQty(m.wasted)} ${m.baseUnitName}` : '—'}</TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <Typography variant="subtitle1" sx={{ mt: 3, mb: 1 }}>{t('production.finishing')}</Typography>
          {order.operations.length === 0 ? (
            <Typography variant="body2" color="text.secondary">—</Typography>
          ) : (
            <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              {order.operations.map((o) => (
                <Stack key={o.operationId} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <Checkbox checked size="small" disabled sx={{ p: 0.5 }} slotProps={{ input: { 'aria-label': o.name } }} />
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{o.name}</Typography>
                  {o.note && <Typography variant="body2" color="text.secondary">— {o.note}</Typography>}
                </Stack>
              ))}
            </Box>
          )}

          <Divider sx={{ my: 2.5 }} />
          <Field label={t('production.finalNote')} value={order.finalNote} />
          {order.notes && <Field label={t('customerForm.notes')} value={<span style={{ whiteSpace: 'pre-line' }}>{order.notes}</span>} />}

          <Box className="no-print" sx={{ mt: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('production.history')}</Typography>
            <Stack spacing={0.5}>
              {order.history.map((h, i) => (
                <Typography key={i} variant="caption" color="text.secondary">
                  {dayjs(h.at).format('DD/MM/YYYY hh:mm A')} — {t(`production.status.${h.status}`)} — {h.by}
                </Typography>
              ))}
            </Stack>
          </Box>
          <Box className="print-only" sx={{ mt: 4 }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2">{t('production.signOperator')}: ..................</Typography>
              <Typography variant="body2">{t('production.signManager')}: ..................</Typography>
            </Stack>
          </Box>
        </CardContent>
      </Card>

      {dialog === 'complete' && <CompleteDialog order={order} onClose={() => setDialog(null)} />}
      {dialog === 'material' && <AddMaterialDialog order={order} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <CancelOrderDialog order={order} onClose={() => setDialog(null)} />}
    </>
  );
}
