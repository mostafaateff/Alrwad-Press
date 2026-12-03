import { useEffect, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { Alert, Box, Button, GlobalStyles, Skeleton, Stack, Typography } from '@mui/material';
import PrintRounded from '@mui/icons-material/PrintRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import WhatsApp from '@mui/icons-material/WhatsApp';
import PhoneRounded from '@mui/icons-material/PhoneRounded';
import PlaceRounded from '@mui/icons-material/PlaceRounded';
import QRCode from 'qrcode';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useGetOrderQuery, useGetOrderSettingsQuery } from '../../services/ordersApi';
import { brand, brandGradient } from '../../theme/brand';
import { formatDate, formatMoney } from '../../utils/format';
import { whatsappLink } from '../../utils/phone';
import { formatQty } from '../inventory/inventoryFormat';

/** A5 portrait, printed straight from the browser. */
const printCss = (
  <GlobalStyles
    styles={{
      '@page': { size: 'A5 portrait', margin: 0 },
      '@media print': {
        'html, body': { background: '#fff !important' },
        '.receipt-toolbar': { display: 'none !important' },
        '.receipt-stage': { padding: '0 !important', background: '#fff !important', minHeight: 'auto !important' },
        '.receipt-sheet': { boxShadow: 'none !important', margin: '0 !important', borderRadius: '0 !important' },
        '*': { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' },
      },
    }}
  />
);

function Row({ label, value, strong, color, big }: { label: string; value: string; strong?: boolean; color?: string; big?: boolean }) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', py: 0.4 }}>
      <Typography sx={{ fontSize: big ? 13 : 11.5, fontWeight: strong ? 800 : 500, color: strong ? brand.text.primary : brand.text.secondary }}>{label}</Typography>
      <Typography sx={{ fontSize: big ? 15 : 12, fontWeight: strong ? 800 : 700, color: color ?? brand.text.primary, whiteSpace: 'nowrap' }}>{value}</Typography>
    </Stack>
  );
}

export default function ReceiptPage() {
  const { t } = useTranslation();
  const id = Number(useParams().id);
  const { data: order, isError } = useGetOrderQuery(id, { skip: !id });
  const { data: settings } = useGetOrderSettingsQuery();
  const [qr, setQr] = useState<string | null>(null);

  const shop = settings?.shop;
  useEffect(() => {
    if (!shop?.whatsapp || !order) return;
    const link = whatsappLink(shop.whatsapp, t('receipt.qrMessage', { number: order.orderNumber }));
    QRCode.toDataURL(link, { margin: 0, width: 220, color: { dark: brand.purple[900], light: '#ffffff' } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [shop?.whatsapp, order, t]);

  if (isError) return <Alert severity="warning" sx={{ m: 3 }}>{t('ordersPage.notFound')}</Alert>;
  if (!order || !shop) return <Skeleton variant="rounded" sx={{ m: 3 }} height={600} />;

  const paidTotal = order.payments.reduce((s, p) => s + p.amount, 0);

  return (
    <>
      {printCss}
      <Box className="receipt-stage" sx={{ minHeight: '100vh', bgcolor: '#E9E5EF', py: 3, px: 1 }}>
        <Stack className="receipt-toolbar" direction="row" spacing={1} sx={{ justifyContent: 'center', mb: 2, flexWrap: 'wrap', rowGap: 1 }}>
          <Button component={RouterLink} to={`/orders/${order.id}`} startIcon={<ArrowForwardRounded />} color="inherit" variant="outlined" sx={{ bgcolor: '#fff' }}>
            {t('receipt.back')}
          </Button>
          <Button variant="contained" startIcon={<PrintRounded />} onClick={() => window.print()}>{t('receipt.print')}</Button>
          <Button
            variant="contained"
            color="success"
            startIcon={<WhatsApp />}
            component="a"
            href={whatsappLink(order.customerPhone, t('receipt.whatsappText', {
              name: order.customerName,
              number: order.orderNumber,
              total: formatMoney(order.total),
              paid: formatMoney(order.paid),
              remaining: formatMoney(order.remaining),
              due: order.dueDate ? formatDate(order.dueDate) : '—',
            }))}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('receipt.sendWhatsapp')}
          </Button>
        </Stack>

        <Box
          className="receipt-sheet"
          sx={{ width: '148mm', minHeight: '210mm', mx: 'auto', bgcolor: '#fff', borderRadius: 2, boxShadow: '0 10px 40px rgba(46,4,68,0.18)', overflow: 'hidden', display: 'flex', flexDirection: 'column', fontFamily: 'Cairo, sans-serif' }}
        >
          {/* Header */}
          <Box sx={{ background: brandGradient, color: '#fff', px: 3, py: 2.25, position: 'relative' }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <Box component="img" src="/logo.png" alt="" sx={{ width: 54, height: 54, borderRadius: '50%', border: '2px solid #fff' }} />
                <Box>
                  <Typography sx={{ fontSize: 20, fontWeight: 800, lineHeight: 1.2 }}>{shop.name}</Typography>
                  <Typography sx={{ fontSize: 11, color: brand.orange.light, fontWeight: 700 }}>{shop.tagline}</Typography>
                </Box>
              </Stack>
              <Box sx={{ textAlign: 'end' }}>
                <Typography sx={{ fontSize: 11, opacity: 0.85 }}>{t('receipt.title')}</Typography>
                <Typography dir="ltr" sx={{ fontSize: 22, fontWeight: 800, letterSpacing: 1, lineHeight: 1.1 }}>{order.orderNumber}</Typography>
                <Typography sx={{ fontSize: 10.5, opacity: 0.85 }}>{formatDate(order.date)}</Typography>
              </Box>
            </Stack>
            <Box sx={{ position: 'absolute', insetInline: 0, bottom: 0, height: 4, background: `linear-gradient(90deg, ${brand.orange.main}, ${brand.orange.deep})` }} />
          </Box>

          <Box sx={{ px: 3, py: 2, flex: 1, display: 'flex', flexDirection: 'column' }}>
            {/* Customer */}
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, mb: 1.75 }}>
              <Box>
                <Typography sx={{ fontSize: 10, color: brand.text.secondary }}>{t('orders.customer')}</Typography>
                <Typography sx={{ fontSize: 13, fontWeight: 800 }}>{order.customerName}</Typography>
                <Typography sx={{ fontSize: 11, color: brand.text.secondary }}><span dir="ltr">{order.customerPhone}</span></Typography>
              </Box>
              <Box sx={{ textAlign: 'end' }}>
                {order.dueDate && (
                  <Box sx={{ display: 'inline-block', px: 1.25, py: 0.5, borderRadius: 1.5, bgcolor: '#FFF1E6', border: `1px solid ${brand.orange.light}` }}>
                    <Typography sx={{ fontSize: 10, color: brand.orange.dark, fontWeight: 700 }}>{t('receipt.dueDate')}</Typography>
                    <Typography sx={{ fontSize: 13, fontWeight: 800, color: brand.orange.dark }}>{dayjs(order.dueDate).format('dddd DD/MM')}</Typography>
                  </Box>
                )}
                {order.taxInvoiceNumber && (
                  <Typography sx={{ fontSize: 10.5, mt: 0.5, color: brand.text.secondary }}>
                    {t('receipt.taxInvoice')} <b dir="ltr">{order.taxInvoiceNumber}</b>
                  </Typography>
                )}
              </Box>
            </Box>

            {/* Items */}
            <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5, '& th': { bgcolor: brand.purple[50], color: brand.purple[700], fontWeight: 800, py: 0.75, px: 1, textAlign: 'start' }, '& td': { py: 0.85, px: 1, borderBottom: `1px solid ${brand.surface.border}`, verticalAlign: 'top' } }}>
              <thead>
                <tr>
                  <th style={{ width: 20 }}>#</th>
                  <th>{t('receipt.work')}</th>
                  <th style={{ width: 50 }}>{t('ordersPage.quantity')}</th>
                  <th style={{ width: 82, textAlign: 'left' }}>{t('payment.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {order.lines.map((l, i) => (
                  <tr key={l.id}>
                    <td style={{ color: brand.text.secondary }}>{i + 1}</td>
                    <td>
                      <Typography sx={{ fontSize: 11.5, fontWeight: 600, lineHeight: 1.45 }}>{l.description}</Typography>
                      <Typography sx={{ fontSize: 9.5, color: brand.text.secondary }}>{t(`department.${l.department}`)}</Typography>
                    </td>
                    <td>{l.quantity ? formatQty(l.quantity) : '—'}</td>
                    <td style={{ textAlign: 'left', fontWeight: 700, whiteSpace: 'nowrap' }}>{formatMoney(l.amount, false)}</td>
                  </tr>
                ))}
              </tbody>
            </Box>

            {/* Totals */}
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr', gap: 2, mt: 1.75 }}>
              <Box>
                {order.payments.length > 0 && (
                  <>
                    <Typography sx={{ fontSize: 10.5, fontWeight: 800, color: brand.purple[700], mb: 0.5 }}>{t('receipt.payments')}</Typography>
                    {order.payments.map((p) => (
                      <Stack key={p.id} direction="row" sx={{ justifyContent: 'space-between', fontSize: 10.5 }}>
                        <Typography sx={{ fontSize: 10.5, color: brand.text.secondary }}>{formatDate(p.date)}</Typography>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 700 }}>{formatMoney(p.amount)}</Typography>
                      </Stack>
                    ))}
                  </>
                )}
                {order.notes && <Typography sx={{ fontSize: 10.5, color: brand.text.secondary, mt: 1 }}>{order.notes}</Typography>}
              </Box>
              <Box sx={{ p: 1.25, borderRadius: 2, border: `1px solid ${brand.surface.border}`, bgcolor: '#FCFBFD' }}>
                {(order.discount > 0 || order.taxAmount > 0) && <Row label={t('suppliers.subtotal')} value={formatMoney(order.subtotal)} />}
                {order.discount > 0 && <Row label={t('suppliers.discount')} value={`− ${formatMoney(order.discount)}`} />}
                {order.taxAmount > 0 && <Row label={t('ordersPage.tax', { rate: order.taxRate })} value={formatMoney(order.taxAmount)} />}
                <Row label={t('orders.total')} value={formatMoney(order.total)} strong />
                <Row label={t('orders.paid')} value={formatMoney(paidTotal)} color="#1E9E6A" />
                <Box sx={{ my: 0.5, px: 1, py: 0.5, borderRadius: 1.5, bgcolor: order.remaining > 0 ? '#FFF1E6' : '#E8F6EF' }}>
                  <Row label={t('receipt.remaining')} value={formatMoney(order.remaining)} strong big color={order.remaining > 0 ? brand.orange.dark : '#1E9E6A'} />
                </Box>
                {Math.abs(order.previousBalance) > 0.005 && (
                  <>
                    <Row label={order.previousBalance > 0 ? t('receipt.oldBalance') : t('receipt.oldCredit')} value={formatMoney(Math.abs(order.previousBalance))} />
                    <Row label={t('receipt.totalDue')} value={formatMoney(Math.max(order.totalDue, 0))} strong color={brand.purple[700]} />
                  </>
                )}
              </Box>
            </Box>

            <Box sx={{ flex: 1 }} />

            {/* Signature + QR */}
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-end', mt: 2.5 }}>
              <Box>
                <Typography sx={{ fontSize: 10.5, color: brand.text.secondary }}>{t('receipt.receivedBy')}</Typography>
                <Box sx={{ width: 150, borderBottom: `1px dashed ${brand.text.secondary}`, height: 22 }} />
              </Box>
              {qr && (
                <Stack sx={{ alignItems: 'center' }}>
                  <Box component="img" src={qr} alt="" sx={{ width: 72, height: 72 }} />
                  <Typography sx={{ fontSize: 8.5, color: brand.text.secondary }}>{t('receipt.scanToChat')}</Typography>
                </Stack>
              )}
            </Stack>
          </Box>

          {/* Footer */}
          <Box sx={{ bgcolor: brand.purple[900], color: '#fff', px: 3, py: 1.25 }}>
            <Stack component="ul" sx={{ m: 0, p: 0, listStyle: 'none', mb: 0.75 }}>
              {shop.receiptTerms.map((term) => (
                <Typography component="li" key={term} sx={{ fontSize: 9.5, opacity: 0.9, '&::before': { content: '"• "', color: brand.orange.light } }}>
                  {term}
                </Typography>
              ))}
            </Stack>
            <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 2, rowGap: 0.25, alignItems: 'center', fontSize: 10 }}>
              {shop.whatsapp && (
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <WhatsApp sx={{ fontSize: 13, color: '#25D366' }} />
                  <Typography dir="ltr" sx={{ fontSize: 10.5, fontWeight: 700 }}>{shop.whatsapp}</Typography>
                </Stack>
              )}
              {shop.phones.map((p) => (
                <Stack key={p} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <PhoneRounded sx={{ fontSize: 12, color: brand.orange.light }} />
                  <Typography dir="ltr" sx={{ fontSize: 10.5, fontWeight: 700 }}>{p}</Typography>
                </Stack>
              ))}
              {shop.address && (
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <PlaceRounded sx={{ fontSize: 12, color: brand.orange.light }} />
                  <Typography sx={{ fontSize: 10.5 }}>{shop.address}</Typography>
                </Stack>
              )}
            </Stack>
          </Box>
        </Box>
      </Box>
    </>
  );
}
