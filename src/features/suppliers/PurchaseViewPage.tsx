import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import PrintRounded from '@mui/icons-material/PrintRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../../components/States';
import { toApiError } from '../../services/api';
import { useGetPurchaseQuery, useGetSupplierQuery } from '../../services/suppliersApi';
import { formatDate, formatMoney } from '../../utils/format';
import { formatQty } from '../inventory/inventoryFormat';
import { SupplierPaymentDialog } from './SupplierDialogs';

export default function PurchaseViewPage() {
  const { t } = useTranslation();
  const id = Number(useParams().id);
  const valid = Number.isInteger(id) && id > 0;
  const { data: p, isError, error, refetch } = useGetPurchaseQuery(id, { skip: !valid });
  const { data: supplier } = useGetSupplierQuery(p?.supplierId ?? 0, { skip: !p });
  const [payOpen, setPayOpen] = useState(false);

  const back = (
    <Button component={RouterLink} to={p ? `/suppliers/${p.supplierId}` : '/suppliers'} startIcon={<ArrowForwardRounded />} color="inherit" className="no-print" sx={{ mb: 2 }}>
      {p ? p.supplierName : t('nav.suppliers')}
    </Button>
  );
  if (!valid || (isError && toApiError(error).status === 404)) return <>{back}<Alert severity="warning">{t('suppliers.invoiceNotFound')}</Alert></>;
  if (isError) return <>{back}<ErrorState onRetry={refetch} /></>;
  if (!p) return <>{back}<Skeleton variant="rounded" height={420} /></>;

  const status = p.remaining <= 0 ? 'paid' : p.paid > 0 ? 'partial' : 'unpaid';

  return (
    <>
      {back}
      <Card>
        <CardContent sx={{ p: { xs: 2, md: 4 } }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', mb: 3 }}>
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
              <img src="/logo.png" alt="" width={56} height={56} style={{ borderRadius: '50%' }} />
              <Box>
                <Typography variant="h5">{t('suppliers.purchaseInvoice')}</Typography>
                <Typography color="text.secondary" dir="ltr" sx={{ textAlign: 'right', fontWeight: 700 }}>{p.number}</Typography>
              </Box>
            </Stack>
            <Stack className="no-print" direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
              {p.remaining > 0 && supplier && (
                <Button variant="contained" color="secondary" startIcon={<PaymentsRounded />} onClick={() => setPayOpen(true)}>
                  {t('suppliers.pay')}
                </Button>
              )}
              <Button variant="outlined" startIcon={<PrintRounded />} onClick={() => window.print()}>{t('statement.print')}</Button>
            </Stack>
          </Stack>

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(4, 1fr)' }, mb: 3 }}>
            <Box><Typography variant="caption" color="text.secondary">{t('suppliers.supplier')}</Typography><Typography sx={{ fontWeight: 700 }}>{p.supplierName}</Typography></Box>
            <Box><Typography variant="caption" color="text.secondary">{t('payment.date')}</Typography><Typography sx={{ fontWeight: 700 }}>{formatDate(p.date)}</Typography></Box>
            <Box><Typography variant="caption" color="text.secondary">{t('suppliers.supplierInvoiceNo')}</Typography><Typography sx={{ fontWeight: 700 }}>{p.supplierInvoiceNo ?? '—'}</Typography></Box>
            <Box>
              <Typography variant="caption" color="text.secondary">{t('inventory.status')}</Typography>
              <Box><Chip size="small" color={status === 'paid' ? 'success' : status === 'partial' ? 'warning' : 'error'} label={t(`suppliers.payStatus.${status}`)} /></Box>
            </Box>
          </Box>

          <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
            <Table size="small" sx={{ minWidth: 620 }}>
              <TableHead>
                <TableRow sx={{ '& th': { fontWeight: 700, bgcolor: 'background.default' } }}>
                  <TableCell>#</TableCell>
                  <TableCell>{t('inventory.item')}</TableCell>
                  <TableCell>{t('inventory.quantity')}</TableCell>
                  <TableCell align="left">{t('suppliers.unitPrice')}</TableCell>
                  <TableCell align="left">{t('suppliers.lineTotal')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {p.lines.map((l, i) => (
                  <TableRow key={l.id}>
                    <TableCell>{i + 1}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{l.itemName}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {l.trackingMode === 'roll'
                        ? t('suppliers.rollsLine', { count: l.quantity, length: formatQty(l.rollLength ?? 0, 2) })
                        : `${formatQty(l.quantity)} ${l.unitName}`}
                    </TableCell>
                    <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(l.unitPrice)}</TableCell>
                    <TableCell align="left" sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}>{formatMoney(l.lineTotal)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <Stack sx={{ mt: 3, ms: 'auto', maxWidth: 360 }} spacing={1}>
            {[
              [t('suppliers.subtotal'), formatMoney(p.subtotal)],
              ...(p.discount ? [[t('suppliers.discount'), `− ${formatMoney(p.discount)}`]] : []),
            ].map(([label, value]) => (
              <Stack key={label} direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography color="text.secondary">{label}</Typography>
                <Typography sx={{ fontWeight: 600 }}>{value}</Typography>
              </Stack>
            ))}
            <Divider />
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography sx={{ fontWeight: 800 }}>{t('orders.total')}</Typography>
              <Typography variant="h6">{formatMoney(p.total)}</Typography>
            </Stack>
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography color="text.secondary">{t('orders.paid')}</Typography>
              <Typography sx={{ fontWeight: 700, color: 'success.main' }}>{formatMoney(p.paid)}</Typography>
            </Stack>
            {p.returned > 0 && (
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography color="text.secondary">{t('suppliers.returned')}</Typography>
                <Typography sx={{ fontWeight: 700, color: 'warning.main' }}>{formatMoney(p.returned)}</Typography>
              </Stack>
            )}
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography sx={{ fontWeight: 800 }}>{t('orders.remaining')}</Typography>
              <Typography sx={{ fontWeight: 800, color: p.remaining > 0 ? 'error.main' : 'success.main' }}>{formatMoney(p.remaining)}</Typography>
            </Stack>
          </Stack>

          {p.notes && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
              {t('customerForm.notes')}: {p.notes}
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>
            {t('suppliers.recordedBy', { name: p.createdBy })}
          </Typography>
        </CardContent>
      </Card>
      {supplier && <SupplierPaymentDialog open={payOpen} onClose={() => setPayOpen(false)} supplier={supplier} purchaseId={p.id} />}
    </>
  );
}
