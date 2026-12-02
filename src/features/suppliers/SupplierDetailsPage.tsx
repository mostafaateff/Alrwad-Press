import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableRow,
  Tabs,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import AssignmentReturnRounded from '@mui/icons-material/AssignmentReturnRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import PrintRounded from '@mui/icons-material/PrintRounded';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../../components/States';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import {
  useGetPurchasesQuery,
  useGetSupplierQuery,
  useGetSupplierStatementQuery,
  useSetSupplierActiveMutation,
} from '../../services/suppliersApi';
import type { Supplier, SupplierLedgerType } from '../../types/suppliers';
import { formatDate, formatMoney, formatNumber, formatRelative } from '../../utils/format';
import { PurchaseReturnDialog, SupplierFormDialog, SupplierPaymentDialog } from './SupplierDialogs';
import { SupplierBalanceText } from './shared';

type Period = 'month' | 'quarter' | 'all';
const periodFrom = (p: Period) =>
  p === 'month' ? dayjs().startOf('month').format('YYYY-MM-DD') : p === 'quarter' ? dayjs().subtract(3, 'month').format('YYYY-MM-DD') : null;

const TYPE_COLOR: Record<SupplierLedgerType, 'default' | 'primary' | 'success' | 'warning' | 'info'> = {
  opening: 'default',
  purchase: 'primary',
  payment: 'success',
  return: 'warning',
  adjustment: 'info',
};

function Balance({ value }: { value: number }) {
  const { t } = useTranslation();
  if (Math.abs(value) < 0.005) return <>0</>;
  return (
    <Box component="span" sx={{ color: value > 0 ? 'error.main' : 'info.main', fontWeight: 700, whiteSpace: 'nowrap' }}>
      {formatMoney(Math.abs(value), false)} {value > 0 ? t('suppliers.weOweShort') : t('suppliers.theyOweShort')}
    </Box>
  );
}

function SupplierStatementTab({ supplier }: { supplier: Supplier }) {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<Period>('all');
  const from = periodFrom(period);
  const { data, isFetching, isError, refetch } = useGetSupplierStatementQuery({ supplierId: supplier.id, from, to: null });

  return (
    <Box>
      <Stack className="no-print" direction="row" sx={{ p: 2, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <ToggleButtonGroup size="small" exclusive color="primary" value={period} onChange={(_, v) => v && setPeriod(v)}>
          <ToggleButton value="month" sx={{ px: 1.5 }}>{t('statement.thisMonth')}</ToggleButton>
          <ToggleButton value="quarter" sx={{ px: 1.5 }}>{t('statement.last3Months')}</ToggleButton>
          <ToggleButton value="all" sx={{ px: 1.5 }}>{t('statement.all')}</ToggleButton>
        </ToggleButtonGroup>
        <Button variant="outlined" startIcon={<PrintRounded />} onClick={() => window.print()} disabled={!data}>{t('statement.print')}</Button>
      </Stack>
      <Box className="print-only" sx={{ mb: 2 }}>
        <Typography variant="h6">{t('app.name')} — {t('statement.title')}</Typography>
        <Typography variant="body2">{t('suppliers.supplier')}: <b>{supplier.name}</b> — <span dir="ltr">{supplier.phone}</span></Typography>
        <Typography variant="caption">{t('statement.printedAt')} {dayjs().format('DD/MM/YYYY hh:mm A')}</Typography>
      </Box>
      {isError ? (
        <Box sx={{ p: 2 }}><ErrorState onRetry={refetch} /></Box>
      ) : (
        <TableContainer>
          <Table size="small" sx={{ minWidth: 720 }}>
            <TableHead>
              <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default', whiteSpace: 'nowrap' } }}>
                <TableCell>{t('statement.date')}</TableCell>
                <TableCell>{t('statement.description')}</TableCell>
                <TableCell>{t('statement.reference')}</TableCell>
                <TableCell align="left">{t('suppliers.creditCol')}</TableCell>
                <TableCell align="left">{t('suppliers.debitCol')}</TableCell>
                <TableCell align="left">{t('statement.balance')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!data && Array.from({ length: 5 }).map((_, i) => <TableRow key={i}><TableCell colSpan={6}><Skeleton /></TableCell></TableRow>)}
              {data && from && (
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell>{formatDate(from)}</TableCell>
                  <TableCell colSpan={4} sx={{ fontWeight: 700 }}>{t('statement.broughtForward')}</TableCell>
                  <TableCell align="left"><Balance value={data.openingBalance} /></TableCell>
                </TableRow>
              )}
              {data?.entries.length === 0 && (
                <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t('statement.empty')}</TableCell></TableRow>
              )}
              {data?.entries.map((e) => (
                <TableRow key={e.id} hover sx={{ opacity: isFetching ? 0.5 : 1 }}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(e.date)}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Chip size="small" variant="outlined" color={TYPE_COLOR[e.type]} label={t(`suppliers.ledgerType.${e.type}`)} className="no-print" />
                      <Typography variant="body2">{e.description}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell dir="ltr" sx={{ textAlign: 'right', color: 'text.secondary', whiteSpace: 'nowrap' }}>{e.reference ?? '—'}</TableCell>
                  <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>{e.credit ? formatMoney(e.credit, false) : ''}</TableCell>
                  <TableCell align="left" sx={{ whiteSpace: 'nowrap', color: 'success.main' }}>{e.debit ? formatMoney(e.debit, false) : ''}</TableCell>
                  <TableCell align="left"><Balance value={e.balanceAfter} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
            {data && (
              <TableFooter>
                <TableRow sx={{ '& td': { fontWeight: 800, fontSize: 14, color: 'text.primary', bgcolor: 'background.default' } }}>
                  <TableCell colSpan={3}>{t('statement.totals')}</TableCell>
                  <TableCell align="left">{formatMoney(data.totalCredit, false)}</TableCell>
                  <TableCell align="left">{formatMoney(data.totalDebit, false)}</TableCell>
                  <TableCell align="left"><Balance value={data.closingBalance} /></TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}

function PurchasesTab({ supplierId, onPay }: { supplierId: number; onPay: (purchaseId: number) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, isLoading } = useGetPurchasesQuery({ supplierId });
  return (
    <TableContainer>
      <Table size="small" sx={{ minWidth: 760 }}>
        <TableHead>
          <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default', whiteSpace: 'nowrap' } }}>
            <TableCell>{t('suppliers.invoiceNumber')}</TableCell>
            <TableCell>{t('statement.date')}</TableCell>
            <TableCell>{t('suppliers.itemsCol')}</TableCell>
            <TableCell align="left">{t('orders.total')}</TableCell>
            <TableCell align="left">{t('orders.paid')}</TableCell>
            <TableCell align="left">{t('orders.remaining')}</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {isLoading && <TableRow><TableCell colSpan={7}><Skeleton /></TableCell></TableRow>}
          {data?.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t('suppliers.noPurchases')}</TableCell></TableRow>}
          {data?.map((p) => (
            <TableRow key={p.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/purchases/${p.id}`)}>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }} dir="ltr">{p.number}</TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(p.date)}</TableCell>
              <TableCell sx={{ maxWidth: 280 }}>
                <Typography variant="body2" noWrap>{p.lines.map((l) => l.itemName).join('، ')}</Typography>
              </TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(p.total)}</TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap', color: 'success.main' }}>{formatMoney(p.paid)}</TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap', fontWeight: 700, color: p.remaining > 0 ? 'error.main' : 'success.main' }}>
                {p.remaining > 0 ? formatMoney(p.remaining) : t('suppliers.paidInFull')}
              </TableCell>
              <TableCell align="left">
                {p.remaining > 0 && (
                  <Button size="small" onClick={(e) => { e.stopPropagation(); onPay(p.id); }}>{t('suppliers.pay')}</Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

type DialogState = { kind: 'edit' } | { kind: 'pay'; purchaseId: number | null } | { kind: 'return' } | { kind: 'toggle' } | null;

export default function SupplierDetailsPage() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const supplierId = Number(useParams().id);
  const validId = Number.isInteger(supplierId) && supplierId > 0;
  const { data: supplier, isError, error, refetch } = useGetSupplierQuery(supplierId, { skip: !validId });
  const { data: purchases = [] } = useGetPurchasesQuery({ supplierId }, { skip: !validId });
  const [setActive, setActiveState] = useSetSupplierActiveMutation();
  const [tab, setTab] = useState<'statement' | 'purchases'>('statement');
  const [dialog, setDialog] = useState<DialogState>(null);
  const close = () => setDialog(null);

  const back = (
    <Button component={RouterLink} to="/suppliers" startIcon={<ArrowForwardRounded />} color="inherit" className="no-print" sx={{ mb: 2 }}>
      {t('nav.suppliers')}
    </Button>
  );
  if (!validId || (isError && toApiError(error).status === 404)) return <>{back}<Alert severity="warning">{t('suppliers.notFound')}</Alert></>;
  if (isError) return <>{back}<ErrorState onRetry={refetch} /></>;
  if (!supplier) return <>{back}<Skeleton variant="rounded" height={140} sx={{ mb: 2.5 }} /><Skeleton variant="rounded" height={360} /></>;

  const openInvoices = purchases.filter((p) => p.remaining > 0);
  const toggle = async () => {
    try {
      await setActive({ id: supplier.id, isActive: !supplier.isActive }).unwrap();
      dispatch(showToast(supplier.isActive ? t('suppliers.deactivated') : t('suppliers.activated')));
      close();
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    }
  };

  return (
    <>
      {back}
      <Card className="no-print" sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: { xs: 2, md: 3 } }}>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { lg: 'center' } }}>
            <Box>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography variant="h4" component="h1">{supplier.name}</Typography>
                {!supplier.isActive && <Chip size="small" color="error" label={t('customers.inactive')} />}
              </Stack>
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                <span dir="ltr">{supplier.phone}</span>
                {supplier.phone2 && <> · <span dir="ltr">{supplier.phone2}</span></>}
                {supplier.address && ` · ${supplier.address}`}
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              <Button variant="contained" startIcon={<ReceiptLongRounded />} onClick={() => navigate(`/purchases/new?supplierId=${supplier.id}`)} disabled={!supplier.isActive}>
                {t('suppliers.newPurchase')}
              </Button>
              <Button variant="contained" color="secondary" startIcon={<PaymentsRounded />} onClick={() => setDialog({ kind: 'pay', purchaseId: null })}>
                {t('suppliers.payTitle')}
              </Button>
              <Button variant="outlined" color="warning" startIcon={<AssignmentReturnRounded />} onClick={() => setDialog({ kind: 'return' })}>
                {t('suppliers.returnTitle')}
              </Button>
              <Button variant="outlined" color="inherit" startIcon={<EditRounded />} onClick={() => setDialog({ kind: 'edit' })}>{t('common.edit')}</Button>
              <Button
                color={supplier.isActive ? 'error' : 'success'}
                startIcon={supplier.isActive ? <BlockRounded /> : <CheckCircleRounded />}
                onClick={() => setDialog({ kind: 'toggle' })}
              >
                {supplier.isActive ? t('customerDetails.deactivate') : t('customerDetails.activate')}
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      <Box className="no-print" sx={{ display: 'grid', gap: 2.5, mb: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
        <Card><CardContent>
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1 }}>{t('customerDetails.currentBalance')}</Typography>
          <SupplierBalanceText value={supplier.balance} variant="h5" />
          <Typography variant="caption" color="text.secondary">{t('customers.lastActivity')}: {formatRelative(supplier.lastActivityAt)}</Typography>
        </CardContent></Card>
        <Card><CardContent>
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1 }}>{t('suppliers.openInvoices')}</Typography>
          <Typography variant="h5">{formatNumber(openInvoices.length)}</Typography>
          <Typography variant="caption" color="text.secondary">
            {t('suppliers.openInvoicesTotal', { amount: formatMoney(openInvoices.reduce((s, p) => s + p.remaining, 0)) })}
          </Typography>
        </CardContent></Card>
        <Card><CardContent>
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1 }}>{t('suppliers.purchasesCount')}</Typography>
          <Typography variant="h5">{formatNumber(supplier.purchasesCount)}</Typography>
          {supplier.notes && <Typography variant="caption" color="text.secondary">{supplier.notes}</Typography>}
        </CardContent></Card>
      </Box>

      <Card>
        <Tabs className="no-print" value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }} indicatorColor="secondary">
          <Tab value="statement" label={t('statement.title')} sx={{ fontWeight: 700 }} />
          <Tab value="purchases" label={`${t('suppliers.invoicesTab')} (${formatNumber(purchases.length)})`} sx={{ fontWeight: 700 }} />
        </Tabs>
        {tab === 'statement' ? (
          <SupplierStatementTab supplier={supplier} />
        ) : (
          <PurchasesTab supplierId={supplier.id} onPay={(purchaseId) => setDialog({ kind: 'pay', purchaseId })} />
        )}
      </Card>

      <SupplierFormDialog open={dialog?.kind === 'edit'} onClose={close} supplier={supplier} />
      <SupplierPaymentDialog open={dialog?.kind === 'pay'} onClose={close} supplier={supplier} purchaseId={dialog?.kind === 'pay' ? dialog.purchaseId : null} />
      <PurchaseReturnDialog open={dialog?.kind === 'return'} onClose={close} supplier={supplier} />
      <ConfirmDialog
        open={dialog?.kind === 'toggle'}
        title={supplier.isActive ? t('suppliers.deactivateTitle') : t('suppliers.activateTitle')}
        message={supplier.isActive ? t('suppliers.deactivateBody') : t('suppliers.activateBody')}
        confirmLabel={supplier.isActive ? t('customerDetails.deactivate') : t('customerDetails.activate')}
        color={supplier.isActive ? 'error' : 'success'}
        loading={setActiveState.isLoading}
        onConfirm={toggle}
        onClose={close}
      />
    </>
  );
}
