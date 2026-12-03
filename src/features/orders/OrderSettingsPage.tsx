import { useState } from 'react';
import dayjs from 'dayjs';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, CardHeader, IconButton, Skeleton, Stack, TextField, Typography } from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import { useGetOrderSettingsQuery, useSaveOrderSettingsMutation } from '../../services/ordersApi';
import type { OrderSettings, ShopProfile } from '../../types/orders';

function ListEditor({ label, values, onChange, ltr }: { label: string; values: string[]; onChange: (v: string[]) => void; ltr?: boolean }) {
  const { t } = useTranslation();
  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>{label}</Typography>
      <Stack spacing={1}>
        {values.map((v, i) => (
          <Stack key={i} direction="row" spacing={1}>
            <TextField
              value={v}
              onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))}
              fullWidth
              slotProps={{ htmlInput: { 'aria-label': `${label} ${i + 1}`, ...(ltr && { dir: 'ltr', inputMode: 'tel', style: { textAlign: 'right' } }) } }}
            />
            <IconButton onClick={() => onChange(values.filter((_, j) => j !== i))} aria-label={t('common.delete')}><DeleteOutlineRounded /></IconButton>
          </Stack>
        ))}
      </Stack>
      <Button size="small" startIcon={<AddRounded />} sx={{ mt: 1 }} onClick={() => onChange([...values, ''])}>{t('common.add')}</Button>
    </Box>
  );
}

export default function OrderSettingsPage() {
  const { data } = useGetOrderSettingsQuery();
  if (!data) return <Skeleton variant="rounded" height={420} />;
  return <SettingsForm data={data} />;
}

/** Mounted only once settings are loaded, so local form state can start from them. */
function SettingsForm({ data }: { data: OrderSettings }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [save, { isLoading }] = useSaveOrderSettingsMutation();
  const [nextNumber, setNextNumber] = useState(String(data.nextNumber).padStart(data.numberWidth, '0'));
  const [shop, setShop] = useState<ShopProfile>(data.shop);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      await save({ nextNumber: Number(nextNumber.replace(/^0+/, '') || '0'), shop }).unwrap();
      dispatch(showToast(t('common.saved')));
    } catch (err) {
      const e = toApiError(err);
      setError(e.fieldErrors?.nextNumber ?? e.message);
    }
  };

  return (
    <>
      <Button component={RouterLink} to="/orders" startIcon={<ArrowForwardRounded />} color="inherit" sx={{ mb: 2 }}>{t('nav.orders')}</Button>
      <PageHeader title={t('ordersPage.settings')} subtitle={t('ordersPage.settingsSubtitle')} />
      {error && <Alert severity="error" sx={{ mb: 2.5 }}>{error}</Alert>}
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, alignItems: 'start' }}>
        <Card>
          <CardHeader title={t('production.numbering')} slotProps={{ title: { variant: 'h6' } }} />
          <CardContent sx={{ pt: 0 }}>
            <TextField
              value={nextNumber}
              onChange={(e) => setNextNumber(e.target.value.replace(/\D/g, ''))}
              label={t('ordersPage.nextOrderNumber')}
              helperText={t('production.startFromHint')}
              slotProps={{ htmlInput: { inputMode: 'numeric', dir: 'ltr' } }}
              sx={{ width: 240 }}
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              {t('ordersPage.taxNumbering', { number: `TAX-${dayjs().year()}-${String(data.nextTaxNumber).padStart(4, '0')}` })}
            </Typography>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title={t('ordersPage.shopProfile')} subheader={t('ordersPage.shopProfileHint')} slotProps={{ title: { variant: 'h6' } }} />
          <CardContent sx={{ pt: 0, display: 'grid', gap: 2.5 }}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <TextField value={shop.name} onChange={(e) => setShop({ ...shop, name: e.target.value })} label={t('ordersPage.shopName')} />
              <TextField value={shop.tagline} onChange={(e) => setShop({ ...shop, tagline: e.target.value })} label={t('ordersPage.tagline')} />
              <TextField value={shop.whatsapp} onChange={(e) => setShop({ ...shop, whatsapp: e.target.value })} label={t('ordersPage.whatsapp')} slotProps={{ htmlInput: { dir: 'ltr', inputMode: 'tel', style: { textAlign: 'right' } } }} />
              <TextField value={shop.address} onChange={(e) => setShop({ ...shop, address: e.target.value })} label={t('customerForm.address')} />
            </Box>
            <ListEditor label={t('ordersPage.phones')} values={shop.phones} onChange={(phones) => setShop({ ...shop, phones })} ltr />
            <ListEditor label={t('ordersPage.receiptTerms')} values={shop.receiptTerms} onChange={(receiptTerms) => setShop({ ...shop, receiptTerms })} />
          </CardContent>
        </Card>
      </Box>
      <Button variant="contained" size="large" onClick={submit} loading={isLoading} sx={{ mt: 2.5 }}>{t('common.save')}</Button>
    </>
  );
}
