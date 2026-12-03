import { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Skeleton,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { FormTextField } from '../../components/form/FormTextField';
import { BalanceText } from '../../components/BalanceText';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError, useGetAccountsQuery, useGetCustomersQuery } from '../../services/api';
import { useCreateOrderMutation, useGetOrderQuery, useGetOrderSettingsQuery, useUpdateOrderMutation } from '../../services/ordersApi';
import { formatMoney } from '../../utils/format';
import { CustomerFormDialog } from '../customers/CustomerFormDialog';
import { emptyLine, emptyOrderForm, orderFormSchema, type OrderFormValues } from './orderSchemas';

const round2 = (n: number) => Math.round(n * 100) / 100;

export default function OrderFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const editId = Number(useParams().id) || null;
  const [params] = useSearchParams();
  const presetCustomer = params.get('customerId') ?? '';

  const { data: customers = [] } = useGetCustomersQuery();
  const { data: accounts = [] } = useGetAccountsQuery();
  const { data: settings } = useGetOrderSettingsQuery();
  const { data: existing, isLoading: loadingExisting } = useGetOrderQuery(editId ?? 0, { skip: !editId });
  const [createOrder, createState] = useCreateOrderMutation();
  const [updateOrder, updateState] = useUpdateOrderMutation();
  const [customerDialog, setCustomerDialog] = useState(false);

  const { control, handleSubmit, reset, setValue, setError, formState } = useForm<OrderFormValues, unknown, z.output<typeof orderFormSchema>>({
    resolver: zodResolver(orderFormSchema),
    defaultValues: emptyOrderForm(presetCustomer),
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });

  useEffect(() => {
    if (!existing) return;
    reset({
      ...emptyOrderForm(String(existing.customerId)),
      date: existing.date,
      dueDate: existing.dueDate ?? '',
      lines: existing.lines.map((l) => ({ description: l.description, department: l.department, quantity: l.quantity === null ? '' : String(l.quantity), amount: String(l.amount) })),
      discount: existing.discount ? String(existing.discount) : '',
      isTaxInvoice: existing.isTaxInvoice,
      notes: existing.notes ?? '',
    });
  }, [existing, reset]);

  const values = useWatch({ control });
  const customer = customers.find((c) => String(c.id) === values.customerId);
  const subtotal = round2((values.lines ?? []).reduce((s, l) => s + (Number(l.amount) || 0), 0));
  const discount = Number(values.discount) || 0;
  const taxRate = values.isTaxInvoice ? (settings?.taxRate ?? 14) : 0;
  const tax = round2(((subtotal - discount) * taxRate) / 100);
  const total = round2(subtotal - discount + tax);
  const deposit = editId ? 0 : Number(values.depositAmount) || 0;
  const alreadyPaid = existing?.paid ?? 0;
  const remaining = round2(total - deposit - alreadyPaid);
  // In edit mode the customer's balance already includes this order's old total.
  const otherBalance = customer ? round2(customer.balance - (existing ? existing.remaining : 0)) : 0;
  const overLimit = customer?.creditLimit != null && otherBalance + remaining > customer.creditLimit;

  const submit = handleSubmit(async (input) => {
    try {
      if (editId) {
        const { deposit: _ignored, ...data } = input;
        void _ignored;
        await updateOrder({ id: editId, data }).unwrap();
        dispatch(showToast(t('ordersPage.updated')));
        navigate(`/orders/${editId}`, { replace: true });
      } else {
        const order = await createOrder(input).unwrap();
        dispatch(showToast(t('ordersPage.created', { number: order.orderNumber })));
        navigate(`/orders/${order.id}?created=1`, { replace: true });
      }
    } catch (err) {
      const e = toApiError(err);
      if (e.fieldErrors) Object.entries(e.fieldErrors).forEach(([f, m]) => setError(f as never, { message: m }));
      setError('root', { message: e.message });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  if (editId && loadingExisting) return <Skeleton variant="rounded" height={480} />;
  if (editId && existing && (existing.status === 'delivered' || existing.status === 'cancelled')) {
    return <Alert severity="warning">{t('ordersPage.notEditable')}</Alert>;
  }

  return (
    <Box component="form" onSubmit={submit} noValidate>
      <Button component={RouterLink} to={editId ? `/orders/${editId}` : '/orders'} startIcon={<ArrowForwardRounded />} color="inherit" sx={{ mb: 2 }}>
        {editId && existing ? `#${existing.orderNumber}` : t('nav.orders')}
      </Button>
      <PageHeader
        title={editId ? t('ordersPage.editTitle', { number: existing?.orderNumber ?? '' }) : t('common.newOrder')}
        subtitle={!editId && settings ? t('ordersPage.willGetNumber', { number: String(settings.nextNumber).padStart(settings.numberWidth, '0') }) : undefined}
      />
      {formState.errors.root?.message && <Alert severity="error" sx={{ mb: 2.5 }}>{formState.errors.root.message}</Alert>}

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1.7fr 1fr' }, alignItems: 'start' }}>
        <Stack spacing={2.5}>
          <Card>
            <CardHeader title={t('ordersPage.customerCard')} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr 1fr' }, alignItems: 'start' }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                <Controller
                  name="customerId"
                  control={control}
                  render={({ field, fieldState }) => (
                    <Autocomplete
                      sx={{ flex: 1 }}
                      disabled={Boolean(editId)}
                      options={customers.filter((c) => c.isActive || String(c.id) === field.value)}
                      value={customers.find((c) => String(c.id) === field.value) ?? null}
                      onChange={(_, c) => field.onChange(c ? String(c.id) : '')}
                      getOptionLabel={(c) => `${c.name} — ${c.phone}`}
                      isOptionEqualToValue={(a, b) => a.id === b.id}
                      filterOptions={(opts, s) => {
                        const q = s.inputValue.trim();
                        return q ? opts.filter((o) => o.name.includes(q) || o.phone.includes(q)) : opts;
                      }}
                      renderInput={(p) => <TextField {...p} label={t('orders.customer')} required error={Boolean(fieldState.error)} helperText={fieldState.error?.message} size="small" />}
                    />
                  )}
                />
                {!editId && (
                  <IconButton onClick={() => setCustomerDialog(true)} aria-label={t('customers.add')} sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
                    <PersonAddAlt1Rounded />
                  </IconButton>
                )}
              </Stack>
              <FormTextField control={control} name="date" type="date" label={t('payment.date')} slotProps={{ inputLabel: { shrink: true } }} />
              <FormTextField control={control} name="dueDate" type="date" label={t('ordersPage.dueDate')} slotProps={{ inputLabel: { shrink: true } }} />
              {customer && (
                <Stack direction="row" spacing={2} sx={{ gridColumn: '1 / -1', alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="body2" color="text.secondary">{t('ordersPage.previousBalance')}:</Typography>
                  <BalanceText value={otherBalance} showLabel />
                  {customer.taxNumber && <Typography variant="body2" color="text.secondary">{t('customerForm.taxNumber')}: <span dir="ltr">{customer.taxNumber}</span></Typography>}
                </Stack>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={t('ordersPage.workCard')} subheader={t('ordersPage.workHint')} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0 }}>
              {formState.errors.lines?.root?.message && <Alert severity="error" sx={{ mb: 1.5 }}>{formState.errors.lines.root.message}</Alert>}
              <Stack spacing={1.5}>
                {fields.map((f, i) => (
                  <Box key={f.id} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 3 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                      <Typography sx={{ fontWeight: 800, color: 'text.secondary', pt: 1, width: 18 }}>{i + 1}</Typography>
                      <FormTextField control={control} name={`lines.${i}.description`} label={t('ordersPage.lineDescription')} placeholder={t('ordersPage.lineDescriptionPlaceholder')} multiline minRows={1} sx={{ flex: 1 }} />
                      <IconButton onClick={() => remove(i)} disabled={fields.length === 1} aria-label={t('common.delete')}>
                        <DeleteOutlineRounded />
                      </IconButton>
                    </Stack>
                    <Box sx={{ display: 'grid', gap: 1.5, mt: 1.5, ps: { sm: 3.5 }, gridTemplateColumns: { xs: '1fr 1fr', sm: '1.2fr 1fr 1fr' } }}>
                      <FormTextField control={control} name={`lines.${i}.department`} select label={t('orders.departments')}>
                        {(['offset', 'banner', 'photocopy'] as const).map((d) => <MenuItem key={d} value={d}>{t(`department.${d}`)}</MenuItem>)}
                      </FormTextField>
                      <FormTextField control={control} name={`lines.${i}.quantity`} kind="money" label={t('ordersPage.quantity')} />
                      <FormTextField control={control} name={`lines.${i}.amount`} kind="money" label={t('payment.amount')} sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }} />
                    </Box>
                  </Box>
                ))}
              </Stack>
              <Button startIcon={<AddRounded />} sx={{ mt: 1.5 }} onClick={() => append(emptyLine)}>{t('ordersPage.addLine')}</Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <FormTextField control={control} name="notes" label={t('customerForm.notes')} multiline minRows={2} placeholder={t('ordersPage.notesPlaceholder')} />
            </CardContent>
          </Card>
        </Stack>

        <Card sx={{ position: { lg: 'sticky' }, top: { lg: 88 } }}>
          <CardHeader title={t('suppliers.summary')} slotProps={{ title: { variant: 'h6' } }} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={1.5}>
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography color="text.secondary">{t('suppliers.subtotal')}</Typography>
                <Typography sx={{ fontWeight: 700 }}>{formatMoney(subtotal)}</Typography>
              </Stack>
              <FormTextField control={control} name="discount" kind="money" label={t('suppliers.discount')} placeholder="0" />
              <Controller
                name="isTaxInvoice"
                control={control}
                render={({ field }) => (
                  <FormControlLabel
                    control={<Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} disabled={Boolean(existing?.taxInvoiceNumber)} />}
                    label={t('ordersPage.taxInvoice', { rate: settings?.taxRate ?? 14 })}
                  />
                )}
              />
              {values.isTaxInvoice && (
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography color="text.secondary">{t('ordersPage.tax', { rate: taxRate })}</Typography>
                  <Typography sx={{ fontWeight: 700 }}>{formatMoney(tax)}</Typography>
                </Stack>
              )}
              {values.isTaxInvoice && customer && !customer.taxNumber && <Alert severity="warning">{t('ordersPage.noTaxNumber')}</Alert>}
              <Stack direction="row" sx={{ justifyContent: 'space-between', p: 1.5, borderRadius: 2, bgcolor: 'background.default' }}>
                <Typography sx={{ fontWeight: 800 }}>{t('orders.total')}</Typography>
                <Typography variant="h6" color="primary.main">{formatMoney(total)}</Typography>
              </Stack>

              {!editId ? (
                <>
                  <Divider />
                  <Typography variant="subtitle2">{t('ordersPage.deposit')}</Typography>
                  <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr' }}>
                    <FormTextField control={control} name="depositAmount" kind="money" label={t('payment.amount')} placeholder="0" />
                    <FormTextField control={control} name="depositAccountId" select label={t('payment.account')}>
                      {accounts.filter((a) => a.isActive).map((a) => <MenuItem key={a.id} value={String(a.id)}>{a.name}</MenuItem>)}
                    </FormTextField>
                    {deposit > 0 && accounts.find((a) => String(a.id) === values.depositAccountId)?.type !== 'cash' && (
                      <FormTextField control={control} name="depositReference" label={t('payment.reference')} sx={{ gridColumn: '1 / -1' }} />
                    )}
                  </Box>
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="outlined" onClick={() => setValue('depositAmount', String(total), { shouldValidate: true })}>{t('ordersPage.paidInFull')}</Button>
                    <Button size="small" variant="outlined" color="inherit" onClick={() => setValue('depositAmount', String(Math.round(total / 2)), { shouldValidate: true })}>{t('ordersPage.half')}</Button>
                  </Stack>
                  {deposit > total + 0.001 && <Alert severity="error">{t('ordersPage.depositOverTotal')}</Alert>}
                </>
              ) : (
                alreadyPaid > 0 && (
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography color="text.secondary">{t('orders.paid')}</Typography>
                    <Typography sx={{ fontWeight: 700, color: 'success.main' }}>{formatMoney(alreadyPaid)}</Typography>
                  </Stack>
                )
              )}

              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography sx={{ fontWeight: 700 }}>{t('orders.remaining')}</Typography>
                <Typography sx={{ fontWeight: 800, color: remaining > 0 ? 'error.main' : 'success.main' }}>{formatMoney(Math.max(remaining, 0))}</Typography>
              </Stack>
              {customer && (
                <Stack direction="row" sx={{ justifyContent: 'space-between', p: 1.5, borderRadius: 2, border: 1, borderColor: 'divider' }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{t('ordersPage.totalDueAfter')}</Typography>
                  <BalanceText value={round2(otherBalance + Math.max(remaining, 0))} showLabel />
                </Stack>
              )}
              {overLimit && <Alert severity="warning">{t('ordersPage.overCreditLimit', { limit: formatMoney(customer!.creditLimit!) })}</Alert>}
              <Button type="submit" variant="contained" size="large" loading={createState.isLoading || updateState.isLoading} disabled={deposit > total + 0.001}>
                {editId ? t('common.saveChanges') : t('ordersPage.save')}
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Box>

      <CustomerFormDialog
        open={customerDialog}
        onClose={() => setCustomerDialog(false)}
        onSaved={(c) => setValue('customerId', String(c.id), { shouldValidate: true })}
      />
    </Box>
  );
}
