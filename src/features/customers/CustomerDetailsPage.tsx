import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  IconButton,
  LinearProgress,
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
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import WhatsApp from '@mui/icons-material/WhatsApp';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import { useTranslation } from 'react-i18next';
import { BalanceText } from '../../components/BalanceText';
import { DepartmentChips, OrderStatusChip } from '../../components/OrderChips';
import { ErrorState } from '../../components/States';
import { showToast, useAppDispatch } from '../../app/store';
import {
  toApiError,
  useGetCustomerOrdersQuery,
  useGetCustomerQuery,
  useSetCustomerActiveMutation,
} from '../../services/api';
import type { Customer } from '../../types/domain';
import { formatDate, formatMoney, formatNumber, formatRelative, isOverdue } from '../../utils/format';
import { whatsappLink } from '../../utils/phone';
import { AdjustmentDialog } from './AdjustmentDialog';
import { CustomerFormDialog } from './CustomerFormDialog';
import { CustomerStatement } from './CustomerStatement';
import { PaymentDialog } from './PaymentDialog';

type DialogKey = 'edit' | 'payment' | 'adjustment' | 'toggleActive' | null;

function InfoRow({ label, value, ltr }: { label: string; value: string | null; ltr?: boolean }) {
  return (
    <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', py: 0.75 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'end' }} dir={ltr && value ? 'ltr' : undefined}>
        {value || '—'}
      </Typography>
    </Stack>
  );
}

function CreditLimitBox({ customer }: { customer: Customer }) {
  const { t } = useTranslation();
  if (customer.creditLimit === null) {
    return <Typography variant="body2" color="text.secondary">{t('customerDetails.noCreditLimit')}</Typography>;
  }
  const used = Math.max(customer.balance, 0);
  const ratio = customer.creditLimit > 0 ? used / customer.creditLimit : used > 0 ? 1 : 0;
  const exceeded = used > customer.creditLimit;
  const color = exceeded ? 'error' : ratio >= 0.8 ? 'warning' : 'success';
  return (
    <Stack spacing={1}>
      <Typography variant="h6">{formatMoney(customer.creditLimit)}</Typography>
      <LinearProgress
        variant="determinate"
        color={color}
        value={Math.min(ratio * 100, 100)}
        aria-label={t('customerForm.creditLimit')}
        sx={{ height: 8, borderRadius: 4 }}
      />
      <Typography variant="caption" color={exceeded ? 'error.main' : 'text.secondary'} sx={{ fontWeight: 600 }}>
        {exceeded
          ? t('customerDetails.limitExceeded', { amount: formatMoney(used - customer.creditLimit) })
          : t('customerDetails.limitAvailable', { amount: formatMoney(customer.creditLimit - used) })}
      </Typography>
    </Stack>
  );
}

export default function CustomerDetailsPage() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const customerId = Number(useParams().id);
  const validId = Number.isInteger(customerId) && customerId > 0;

  const { data: customer, isLoading, isError, error, refetch } = useGetCustomerQuery(customerId, { skip: !validId });
  const { data: orders = [], isLoading: ordersLoading } = useGetCustomerOrdersQuery(customerId, { skip: !validId });
  const [setActive, { isLoading: togglingActive }] = useSetCustomerActiveMutation();

  const [tab, setTab] = useState<'statement' | 'orders'>('statement');
  const [dialog, setDialog] = useState<DialogKey>(null);
  const closeDialog = () => setDialog(null);

  const backButton = (
    <Button component={RouterLink} to="/customers" startIcon={<ArrowForwardRounded />} color="inherit" className="no-print" sx={{ mb: 2 }}>
      {t('customerDetails.back')}
    </Button>
  );

  if (!validId || (isError && toApiError(error).status === 404)) {
    return (
      <>
        {backButton}
        <Alert severity="warning">{t('customerDetails.notFound')}</Alert>
      </>
    );
  }
  if (isError) return <>{backButton}<ErrorState onRetry={refetch} /></>;

  if (isLoading || !customer) {
    return (
      <>
        {backButton}
        <Skeleton variant="rounded" height={120} sx={{ mb: 2.5 }} />
        <Skeleton variant="rounded" height={400} />
      </>
    );
  }

  const toggleActive = async () => {
    try {
      await setActive({ id: customer.id, isActive: !customer.isActive }).unwrap();
      dispatch(showToast(customer.isActive ? t('customerDetails.deactivated') : t('customerDetails.activated')));
      closeDialog();
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    }
  };

  return (
    <>
      {backButton}

      {/* Header */}
      <Card className="no-print" sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: { xs: 2, md: 3 } }}>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { lg: 'center' } }}>
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                <Typography variant="h4" component="h1">{customer.name}</Typography>
                <Chip size="small" label={t(`customerType.${customer.type}`)} color={customer.type === 'company' ? 'primary' : 'default'} variant="outlined" />
                {!customer.isActive && <Chip size="small" color="error" label={t('customers.inactive')} />}
              </Stack>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.5 }}>
                <Typography variant="body1" color="text.secondary" dir="ltr">{customer.phone}</Typography>
                <Tooltip title={t('customerDetails.whatsapp')}>
                  <IconButton
                    size="small"
                    component="a"
                    href={whatsappLink(customer.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t('customerDetails.whatsapp')}
                    sx={{ color: '#25D366' }}
                  >
                    <WhatsApp fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Box>

            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              <Button variant="contained" color="secondary" startIcon={<PaymentsRounded />} onClick={() => setDialog('payment')}>
                {t('payment.title')}
              </Button>
              <Tooltip title={t('common.comingSoon')}>
                <span>
                  <Button variant="outlined" startIcon={<AddRounded />} disabled>
                    {t('common.newOrder')}
                  </Button>
                </span>
              </Tooltip>
              <Button variant="outlined" startIcon={<TuneRounded />} onClick={() => setDialog('adjustment')}>
                {t('adjustment.title')}
              </Button>
              <Button variant="outlined" color="inherit" startIcon={<EditRounded />} onClick={() => setDialog('edit')}>
                {t('common.edit')}
              </Button>
              <Button
                variant="text"
                color={customer.isActive ? 'error' : 'success'}
                startIcon={customer.isActive ? <BlockRounded /> : <CheckCircleRounded />}
                onClick={() => setDialog('toggleActive')}
              >
                {customer.isActive ? t('customerDetails.deactivate') : t('customerDetails.activate')}
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {/* Summary */}
      <Box className="no-print" sx={{ display: 'grid', gap: 2.5, mb: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
        <Card>
          <CardContent>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1 }}>{t('customerDetails.currentBalance')}</Typography>
            <BalanceText value={customer.balance} showLabel variant="h5" />
            <Typography variant="caption" color="text.secondary">
              {t('customers.lastActivity')}: {formatRelative(customer.lastActivityAt)}
            </Typography>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1 }}>{t('customerForm.creditLimit')}</Typography>
            <CreditLimitBox customer={customer} />
          </CardContent>
        </Card>
        <Card>
          <CardContent sx={{ py: 1.5 }}>
            <InfoRow label={t('customerForm.phone2')} value={customer.phone2} ltr />
            {customer.type === 'company' && <InfoRow label={t('customerForm.taxNumber')} value={customer.taxNumber} ltr />}
            {customer.type === 'company' && <InfoRow label={t('customerForm.address')} value={customer.address} />}
            <InfoRow label={t('customers.ordersCount')} value={formatNumber(customer.ordersCount)} />
            <InfoRow label={t('customerDetails.since')} value={formatDate(customer.createdAt)} />
            {customer.notes && (
              <>
                <Divider sx={{ my: 1 }} />
                <Typography variant="body2" color="text.secondary">{customer.notes}</Typography>
              </>
            )}
          </CardContent>
        </Card>
      </Box>

      {/* Tabs */}
      <Card>
        <Tabs
          className="no-print"
          value={tab}
          onChange={(_, v) => setTab(v)}
          sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
          textColor="primary"
          indicatorColor="secondary"
        >
          <Tab value="statement" label={t('statement.title')} sx={{ fontWeight: 700 }} />
          <Tab value="orders" label={`${t('nav.orders')} (${formatNumber(orders.length)})`} sx={{ fontWeight: 700 }} />
        </Tabs>

        {tab === 'statement' && <CustomerStatement customer={customer} />}

        {tab === 'orders' && (
          <TableContainer>
            <Table size="small" sx={{ minWidth: 720 }}>
              <TableHead>
                <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default' } }}>
                  <TableCell>{t('orders.number')}</TableCell>
                  <TableCell>{t('orders.departments')}</TableCell>
                  <TableCell>{t('orders.status')}</TableCell>
                  <TableCell>{t('orders.dueDate')}</TableCell>
                  <TableCell align="left">{t('orders.total')}</TableCell>
                  <TableCell align="left">{t('orders.paid')}</TableCell>
                  <TableCell align="left">{t('orders.remaining')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {ordersLoading &&
                  Array.from({ length: 3 }).map((_, i) => (
                    <TableRow key={i}><TableCell colSpan={7}><Skeleton /></TableCell></TableRow>
                  ))}
                {!ordersLoading && orders.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>
                      {t('customerDetails.noOrders')}
                    </TableCell>
                  </TableRow>
                )}
                {orders.map((o) => {
                  const overdue = isOverdue(o.dueDate, o.status);
                  return (
                    <TableRow key={o.id} hover>
                      <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}><span dir="ltr">#{o.orderNumber}</span></TableCell>
                      <TableCell><DepartmentChips departments={o.departments} /></TableCell>
                      <TableCell><OrderStatusChip status={o.status} /></TableCell>
                      <TableCell sx={{ color: overdue ? 'error.main' : 'inherit', fontWeight: overdue ? 700 : 400 }}>{formatDate(o.dueDate)}</TableCell>
                      <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(o.total)}</TableCell>
                      <TableCell align="left" sx={{ whiteSpace: 'nowrap', color: 'success.main' }}>{formatMoney(o.paid)}</TableCell>
                      <TableCell align="left" sx={{ whiteSpace: 'nowrap', fontWeight: 700, color: o.remaining > 0 ? 'error.main' : 'success.main' }}>
                        {formatMoney(o.remaining)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* Dialogs */}
      <CustomerFormDialog open={dialog === 'edit'} onClose={closeDialog} customer={customer} />
      <PaymentDialog open={dialog === 'payment'} onClose={closeDialog} customer={customer} />
      <AdjustmentDialog open={dialog === 'adjustment'} onClose={closeDialog} customer={customer} />
      <Dialog open={dialog === 'toggleActive'} onClose={closeDialog} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {customer.isActive ? t('customerDetails.deactivateTitle') : t('customerDetails.activateTitle')}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {customer.isActive ? t('customerDetails.deactivateBody') : t('customerDetails.activateBody')}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={closeDialog} color="inherit">{t('common.cancel')}</Button>
          <Button
            variant="contained"
            color={customer.isActive ? 'error' : 'success'}
            onClick={toggleActive}
            loading={togglingActive}
          >
            {customer.isActive ? t('customerDetails.deactivate') : t('customerDetails.activate')}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
