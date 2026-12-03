import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Divider,
  Menu,
  MenuItem,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import PrecisionManufacturingRounded from '@mui/icons-material/PrecisionManufacturingRounded';
import WhatsApp from '@mui/icons-material/WhatsApp';
import CancelRounded from '@mui/icons-material/CancelRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../../components/States';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormDialog } from '../../components/FormDialog';
import { DepartmentChips } from '../../components/OrderChips';
import { ORDER_STATUS_COLORS } from '../../components/orderColors';
import { BalanceText } from '../../components/BalanceText';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError, useGetCustomerQuery } from '../../services/api';
import { useCancelOrderMutation, useGetOrderQuery, useSetOrderStatusMutation } from '../../services/ordersApi';
import { ORDER_STATUS_FLOW, type OrderStatus } from '../../types/domain';
import { formatDate, formatMoney, isOverdue } from '../../utils/format';
import { whatsappLink } from '../../utils/phone';
import { PaymentDialog } from '../customers/PaymentDialog';
import { formatQty } from '../inventory/inventoryFormat';
import { STATUS_COLOR as PRODUCTION_STATUS_COLOR } from '../production/productionFormat';

type DialogKind = 'pay' | 'cancel' | 'deliverUnpaid' | null;

export default function OrderPage() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const id = Number(useParams().id);
  const [params, setParams] = useSearchParams();
  const justCreated = params.get('created') === '1';
  const valid = Number.isInteger(id) && id > 0;
  const { data: order, isError, error, refetch } = useGetOrderQuery(id, { skip: !valid });
  const { data: customer } = useGetCustomerQuery(order?.customerId ?? 0, { skip: !order });
  const [setStatus, statusState] = useSetOrderStatusMutation();
  const [cancelOrder, cancelState] = useCancelOrderMutation();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [prodMenu, setProdMenu] = useState<HTMLElement | null>(null);

  const back = (
    <Button component={RouterLink} to="/orders" startIcon={<ArrowForwardRounded />} color="inherit" sx={{ mb: 2 }}>
      {t('nav.orders')}
    </Button>
  );
  if (!valid || (isError && toApiError(error).status === 404)) return <>{back}<Alert severity="warning">{t('ordersPage.notFound')}</Alert></>;
  if (isError) return <>{back}<ErrorState onRetry={refetch} /></>;
  if (!order) return <>{back}<Skeleton variant="rounded" height={520} /></>;

  const open = order.status !== 'cancelled';
  const idx = ORDER_STATUS_FLOW.indexOf(order.status);
  const next = open && idx >= 0 && idx < ORDER_STATUS_FLOW.length - 1 ? ORDER_STATUS_FLOW[idx + 1] : null;
  const prev = open && idx > 0 ? ORDER_STATUS_FLOW[idx - 1] : null;
  const editable = open && order.status !== 'delivered';
  const overdue = isOverdue(order.dueDate, order.status);

  const move = async (status: OrderStatus) => {
    try {
      await setStatus({ id: order.id, status }).unwrap();
      dispatch(showToast(t('production.movedTo', { status: t(`orderStatus.${status}`) })));
      setDialog(null);
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    }
  };
  const requestMove = (status: OrderStatus) => {
    if (status === 'delivered' && order.remaining > 0) setDialog('deliverUnpaid');
    else void move(status);
  };
  const runCancel = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    try {
      await cancelOrder({ id: order.id, reason }).unwrap();
      dispatch(showToast(t('ordersPage.cancelled')));
      setDialog(null);
    } catch (err) {
      setReasonError(toApiError(err).fieldErrors?.reason ?? toApiError(err).message);
    }
  };

  return (
    <>
      {back}
      {justCreated && (
        <Alert
          severity="success"
          sx={{ mb: 2.5 }}
          onClose={() => setParams({}, { replace: true })}
          action={<Button color="inherit" startIcon={<ReceiptLongRounded />} component={RouterLink} to={`/orders/${order.id}/receipt`}>{t('ordersPage.printReceipt')}</Button>}
        >
          {t('ordersPage.createdBanner', { number: order.orderNumber })}
        </Alert>
      )}

      {/* Header */}
      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: { xs: 2, md: 3 } }}>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
            <Box>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                <Typography variant="h4" component="h1" dir="ltr">#{order.orderNumber}</Typography>
                <Chip label={t(`orderStatus.${order.status}`)} sx={{ bgcolor: alpha(ORDER_STATUS_COLORS[order.status], 0.12), color: ORDER_STATUS_COLORS[order.status], fontWeight: 800 }} />
                <DepartmentChips departments={order.departments} />
                {order.taxInvoiceNumber && <Chip size="small" variant="outlined" label={`${t('orders.taxInvoice')} ${order.taxInvoiceNumber}`} />}
              </Stack>
              <Typography sx={{ mt: 0.75 }}>
                <Box component={RouterLink} to={`/customers/${order.customerId}`} sx={{ color: 'primary.main', fontWeight: 700, textDecoration: 'none' }}>{order.customerName}</Box>
                <Box component="span" dir="ltr" sx={{ color: 'text.secondary', ms: 1 }}>{order.customerPhone}</Box>
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {formatDate(order.date)}
                {order.dueDate && (
                  <Box component="span" sx={{ color: overdue ? 'error.main' : 'text.secondary', fontWeight: overdue ? 700 : 400 }}>
                    {' · '}{t('ordersPage.dueOn', { date: dayjs(order.dueDate).format('dddd DD/MM') })}{overdue && ` (${t('ordersPage.late')})`}
                  </Box>
                )}
              </Typography>
            </Box>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'flex-start' }}>
              <Button variant="contained" startIcon={<ReceiptLongRounded />} component={RouterLink} to={`/orders/${order.id}/receipt`}>{t('ordersPage.printReceipt')}</Button>
              {open && order.remaining > 0 && (
                <Button variant="contained" color="secondary" startIcon={<PaymentsRounded />} onClick={() => setDialog('pay')} disabled={!customer}>{t('payment.title')}</Button>
              )}
              {editable && <Button variant="outlined" startIcon={<EditRounded />} onClick={() => navigate(`/orders/${order.id}/edit`)}>{t('common.edit')}</Button>}
              {open && (
                <>
                  <Button variant="outlined" startIcon={<PrecisionManufacturingRounded />} onClick={(e) => setProdMenu(e.currentTarget)} aria-haspopup="menu">{t('ordersPage.productionOrder')}</Button>
                  <Menu anchorEl={prodMenu} open={Boolean(prodMenu)} onClose={() => setProdMenu(null)}>
                    {(['offset', 'banner', 'photocopy'] as const).map((k) => (
                      <MenuItem key={k} onClick={() => navigate(`/production-orders/new?type=${k}&orderId=${order.id}`)}>{t('production.newOf', { type: t(`production.types.${k}`) })}</MenuItem>
                    ))}
                  </Menu>
                </>
              )}
              <Button
                color="success"
                startIcon={<WhatsApp />}
                component="a"
                href={whatsappLink(order.customerPhone, t('receipt.whatsappText', { name: order.customerName, number: order.orderNumber, total: formatMoney(order.total), paid: formatMoney(order.paid), remaining: formatMoney(order.remaining), due: order.dueDate ? formatDate(order.dueDate) : '—' }))}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('customerDetails.whatsapp')}
              </Button>
              {editable && <Button color="error" startIcon={<CancelRounded />} onClick={() => { setReason(''); setReasonError(null); setDialog('cancel'); }}>{t('ordersPage.cancel')}</Button>}
            </Stack>
          </Stack>

          {/* Status track */}
          {open ? (
            <>
              <Divider sx={{ my: 2.5 }} />
              <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, flex: 1 }}>
                  {ORDER_STATUS_FLOW.map((s, i) => {
                    const done = i < idx;
                    const current = i === idx;
                    const c = ORDER_STATUS_COLORS[s];
                    return (
                      <Chip
                        key={s}
                        size="small"
                        label={t(`orderStatus.${s}`)}
                        sx={{
                          fontWeight: current ? 800 : 600,
                          bgcolor: current ? c : done ? alpha(c, 0.12) : 'transparent',
                          color: current ? '#fff' : done ? c : 'text.disabled',
                          border: 1,
                          borderColor: current || done ? c : 'divider',
                        }}
                      />
                    );
                  })}
                </Stack>
                {prev && (
                  <Button size="small" color="inherit" startIcon={<UndoRounded />} onClick={() => move(prev)} disabled={statusState.isLoading}>
                    {t('production.backTo', { status: t(`orderStatus.${prev}`) })}
                  </Button>
                )}
                {next && (
                  <Button size="small" variant="contained" endIcon={<ArrowBackRounded />} onClick={() => requestMove(next)} loading={statusState.isLoading}>
                    {t('production.moveTo', { status: t(`orderStatus.${next}`) })}
                  </Button>
                )}
              </Stack>
            </>
          ) : (
            <Alert severity="error" sx={{ mt: 2 }}>{t('ordersPage.isCancelled', { reason: order.cancelReason ?? '' })}</Alert>
          )}
        </CardContent>
      </Card>

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1.7fr 1fr' }, alignItems: 'start' }}>
        <Stack spacing={2.5}>
          <Card>
            <CardHeader title={t('ordersPage.workCard')} slotProps={{ title: { variant: 'h6' } }} />
            <TableContainer>
              <Table size="small" sx={{ minWidth: 560 }}>
                <TableHead>
                  <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default' } }}>
                    <TableCell>#</TableCell>
                    <TableCell>{t('ordersPage.lineDescription')}</TableCell>
                    <TableCell>{t('ordersPage.quantity')}</TableCell>
                    <TableCell align="left">{t('payment.amount')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {order.lines.map((l, i) => (
                    <TableRow key={l.id}>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{l.description}</Typography>
                        <Typography variant="caption" color="text.secondary">{t(`department.${l.department}`)}</Typography>
                      </TableCell>
                      <TableCell>{l.quantity ? formatQty(l.quantity) : '—'}</TableCell>
                      <TableCell align="left" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{formatMoney(l.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            {order.notes && <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>{t('customerForm.notes')}: {order.notes}</Typography>}
          </Card>

          <Card>
            <CardHeader title={t('ordersPage.productionOrders')} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0 }}>
              {order.productionOrders.length === 0 ? (
                <Typography variant="body2" color="text.secondary">{t('ordersPage.noProductionOrders')}</Typography>
              ) : (
                <Stack spacing={1}>
                  {order.productionOrders.map((p) => (
                    <Stack
                      key={p.id}
                      component={RouterLink}
                      to={`/production-orders/${p.id}`}
                      direction="row"
                      spacing={1.5}
                      sx={{ alignItems: 'center', p: 1.25, borderRadius: 2, border: 1, borderColor: 'divider', textDecoration: 'none', color: 'inherit', '&:hover': { bgcolor: 'action.hover' } }}
                    >
                      <Typography dir="ltr" sx={{ fontWeight: 800 }}>#{p.number}</Typography>
                      <Typography variant="body2" sx={{ flex: 1 }}>{p.jobName}</Typography>
                      <Chip size="small" label={t(`production.types.${p.type}`)} variant="outlined" />
                      <Chip size="small" label={t(`production.status.${p.status}`)} sx={{ bgcolor: alpha(PRODUCTION_STATUS_COLOR[p.status], 0.12), color: PRODUCTION_STATUS_COLOR[p.status], fontWeight: 700 }} />
                    </Stack>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={t('production.history')} slotProps={{ title: { variant: 'subtitle1' } }} />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={0.5}>
                {order.history.map((h, i) => (
                  <Typography key={i} variant="caption" color="text.secondary">
                    {dayjs(h.at).format('DD/MM/YYYY hh:mm A')} — {h.status === 'edited' ? t('ordersPage.edited') : t(`orderStatus.${h.status}`)} — {h.by}
                    {h.note && ` (${h.note})`}
                  </Typography>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Stack>

        <Stack spacing={2.5}>
          <Card>
            <CardHeader title={t('suppliers.summary')} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={1}>
                {[
                  [t('suppliers.subtotal'), formatMoney(order.subtotal), undefined],
                  ...(order.discount ? [[t('suppliers.discount'), `− ${formatMoney(order.discount)}`, undefined]] : []),
                  ...(order.taxAmount ? [[t('ordersPage.tax', { rate: order.taxRate }), formatMoney(order.taxAmount), undefined]] : []),
                ].map(([label, value]) => (
                  <Stack key={label} direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography color="text.secondary">{label}</Typography>
                    <Typography sx={{ fontWeight: 600 }}>{value}</Typography>
                  </Stack>
                ))}
                <Stack direction="row" sx={{ justifyContent: 'space-between', p: 1.25, borderRadius: 2, bgcolor: 'background.default' }}>
                  <Typography sx={{ fontWeight: 800 }}>{t('orders.total')}</Typography>
                  <Typography variant="h6" color="primary.main">{formatMoney(order.total)}</Typography>
                </Stack>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography color="text.secondary">{t('orders.paid')}</Typography>
                  <Typography sx={{ fontWeight: 700, color: 'success.main' }}>{formatMoney(order.paid)}</Typography>
                </Stack>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography sx={{ fontWeight: 800 }}>{t('orders.remaining')}</Typography>
                  <Typography sx={{ fontWeight: 800, color: order.remaining > 0 ? 'error.main' : 'success.main' }}>{formatMoney(order.remaining)}</Typography>
                </Stack>
                <Divider />
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">{t('ordersPage.customerTotalDue')}</Typography>
                  <BalanceText value={order.totalDue} showLabel />
                </Stack>
              </Stack>
            </CardContent>
          </Card>
          <Card>
            <CardHeader title={t('receipt.payments')} slotProps={{ title: { variant: 'subtitle1' } }} />
            <CardContent sx={{ pt: 0 }}>
              {order.payments.length === 0 ? (
                <Typography variant="body2" color="text.secondary">{t('ordersPage.noPayments')}</Typography>
              ) : (
                <Stack spacing={1}>
                  {order.payments.map((p) => (
                    <Stack key={p.id} direction="row" sx={{ justifyContent: 'space-between' }}>
                      <Box>
                        <Typography variant="body2">{formatDate(p.date)}</Typography>
                        <Typography variant="caption" color="text.secondary">{p.description}</Typography>
                      </Box>
                      <Typography sx={{ fontWeight: 700, color: 'success.main', whiteSpace: 'nowrap' }}>{formatMoney(p.amount)}</Typography>
                    </Stack>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Stack>
      </Box>

      {dialog === 'pay' && customer && <PaymentDialog open onClose={() => setDialog(null)} customer={customer} defaultOrderId={order.id} />}
      <ConfirmDialog
        open={dialog === 'deliverUnpaid'}
        title={t('ordersPage.deliverUnpaidTitle')}
        message={t('ordersPage.deliverUnpaidBody', { amount: formatMoney(order.remaining) })}
        confirmLabel={t('ordersPage.deliverAnyway')}
        color="warning"
        loading={statusState.isLoading}
        onConfirm={() => move('delivered')}
        onClose={() => setDialog(null)}
      />
      {dialog === 'cancel' && (
        <FormDialog open title={t('ordersPage.cancelTitle', { number: order.orderNumber })} saving={cancelState.isLoading} submitLabel={t('ordersPage.cancel')} submitColor="error" rootError={reasonError ?? undefined} onClose={() => setDialog(null)} onSubmit={runCancel}>
          <Alert severity="warning" sx={{ mb: 2 }}>{order.paid > 0 ? t('ordersPage.cancelPaidHint', { amount: formatMoney(order.paid) }) : t('ordersPage.cancelHint')}</Alert>
          <TextField value={reason} onChange={(e) => setReason(e.target.value)} label={t('production.cancelReason')} required fullWidth autoFocus />
        </FormDialog>
      )}
    </>
  );
}
