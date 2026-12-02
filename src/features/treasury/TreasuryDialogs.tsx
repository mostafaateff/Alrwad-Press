import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import {
  Alert,
  Box,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '../../components/FormDialog';
import { FormTextField } from '../../components/form/FormTextField';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import {
  useCreateCashEntryMutation,
  useCreateClosingMutation,
  useCreateTransferMutation,
  useGetCashCategoriesQuery,
  useGetExpectedBalanceQuery,
  useResolveClosingMutation,
  useSaveAccountMutation,
} from '../../services/treasuryApi';
import type { CashCategoryType, DailyClosing, TreasuryAccount } from '../../types/treasury';
import { formatDate, formatMoney } from '../../utils/format';
import {
  accountSchema,
  cashEntrySchema,
  closingSchema,
  resolveSchema,
  todayIso,
  transferSchema,
  type AccountFormValues,
  type CashEntryFormValues,
  type ClosingFormValues,
  type ResolveFormValues,
  type TransferFormValues,
} from './treasurySchemas';

const applyErrors = (err: unknown, setError: (name: never, e: { message: string }) => void) => {
  const e = toApiError(err);
  if (e.fieldErrors) Object.entries(e.fieldErrors).forEach(([f, message]) => setError(f as never, { message }));
  else setError('root' as never, { message: e.message });
};

const dateField = { inputLabel: { shrink: true }, htmlInput: { max: todayIso() } };

function accountOptions({ accounts }: { accounts: TreasuryAccount[] }) {
  return accounts
    .filter((a) => a.isActive)
    .map((a) => (
      <MenuItem key={a.id} value={String(a.id)}>
        {a.name} — {formatMoney(a.balance)}
      </MenuItem>
    ));
}

function InsufficientWarning({ accounts, accountId, amount }: { accounts: TreasuryAccount[]; accountId: string; amount: number }) {
  const { t } = useTranslation();
  const account = accounts.find((a) => String(a.id) === accountId);
  if (!account || amount <= account.balance) return null;
  return <Alert severity="warning" sx={{ mt: 2 }}>{t('treasury.insufficient', { name: account.name, balance: formatMoney(account.balance) })}</Alert>;
}

// ============================================================================ expense / income

export function CashEntryDialog({
  open,
  onClose,
  type,
  accounts,
  defaultAccountId,
}: {
  open: boolean;
  onClose: () => void;
  type: CashCategoryType;
  accounts: TreasuryAccount[];
  defaultAccountId: number | null;
}) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { data: categories = [] } = useGetCashCategoriesQuery(undefined, { skip: !open });
  const [save, { isLoading }] = useCreateCashEntryMutation();
  const defaults = (): CashEntryFormValues => ({ accountId: String(defaultAccountId ?? 1), categoryId: '', amount: '', date: todayIso(), description: '' });
  const { control, handleSubmit, reset, setError, formState } = useForm<CashEntryFormValues, unknown, z.output<typeof cashEntrySchema>>({
    resolver: zodResolver(cashEntrySchema),
    defaultValues: defaults(),
  });
  useEffect(() => {
    if (open) reset(defaults());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only on open
  }, [open, type]);
  const [accountId, amountRaw] = useWatch({ control, name: ['accountId', 'amount'] });

  const submit = handleSubmit(async (v) => {
    try {
      await save({ type, ...v }).unwrap();
      dispatch(showToast(t(type === 'expense' ? 'treasury.expenseSaved' : 'treasury.incomeSaved', { amount: formatMoney(v.amount) })));
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  const options = categories.filter((c) => c.type === type && c.isActive);
  return (
    <FormDialog
      open={open}
      title={t(type === 'expense' ? 'treasury.newExpense' : 'treasury.newIncome')}
      saving={isLoading}
      submitLabel={t('common.save')}
      submitColor={type === 'expense' ? 'error' : 'success'}
      rootError={formState.errors.root?.message}
      onClose={onClose}
      onSubmit={submit}
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormTextField control={control} name="amount" kind="money" label={t('payment.amount')} required autoFocus />
        <FormTextField control={control} name="categoryId" select required label={t('treasury.category')}>
          {options.map((c) => (
            <MenuItem key={c.id} value={String(c.id)}>{c.name}</MenuItem>
          ))}
        </FormTextField>
        <FormTextField control={control} name="accountId" select required label={type === 'expense' ? t('suppliers.payFrom') : t('treasury.depositTo')}>
          {accountOptions({ accounts })}
        </FormTextField>
        <FormTextField control={control} name="date" type="date" label={t('payment.date')} slotProps={dateField} />
        <FormTextField control={control} name="description" label={t('treasury.description')} placeholder={t('treasury.descriptionPlaceholder')} sx={{ gridColumn: '1 / -1' }} />
      </Box>
      {type === 'expense' && <InsufficientWarning accounts={accounts} accountId={accountId} amount={Number(amountRaw) || 0} />}
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.5 }}>{t('treasury.categoryHint')}</Typography>
    </FormDialog>
  );
}

// ============================================================================ transfer

export function TransferDialog({ open, onClose, accounts }: { open: boolean; onClose: () => void; accounts: TreasuryAccount[] }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [save, { isLoading }] = useCreateTransferMutation();
  const defaults: TransferFormValues = { fromAccountId: '4', toAccountId: '1', amount: '', fee: '', date: todayIso(), note: '' };
  const { control, handleSubmit, reset, setError, formState } = useForm<TransferFormValues, unknown, z.output<typeof transferSchema>>({
    resolver: zodResolver(transferSchema),
    defaultValues: defaults,
  });
  useEffect(() => {
    if (open) reset({ ...defaults, date: todayIso() });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only on open
  }, [open]);
  const [from, to, amountRaw, feeRaw] = useWatch({ control, name: ['fromAccountId', 'toAccountId', 'amount', 'fee'] });
  const amount = Number(amountRaw) || 0;
  const fee = Number(feeRaw) || 0;
  const fromAcc = accounts.find((a) => String(a.id) === from);
  const toAcc = accounts.find((a) => String(a.id) === to);

  const submit = handleSubmit(async (v) => {
    try {
      await save(v).unwrap();
      dispatch(showToast(t('treasury.transferSaved', { amount: formatMoney(v.amount) })));
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  return (
    <FormDialog open={open} title={t('treasury.transfer')} subtitle={t('treasury.transferHint')} saving={isLoading} submitLabel={t('treasury.transferSubmit')} rootError={formState.errors.root?.message} onClose={onClose} onSubmit={submit}>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormTextField control={control} name="fromAccountId" select required label={t('treasury.from')}>{accountOptions({ accounts })}</FormTextField>
        <FormTextField control={control} name="toAccountId" select required label={t('treasury.to')}>{accountOptions({ accounts })}</FormTextField>
        <FormTextField control={control} name="amount" kind="money" required autoFocus label={t('payment.amount')} />
        <FormTextField control={control} name="fee" kind="money" label={t('treasury.fee')} helperText={t('treasury.feeHint')} />
        <FormTextField control={control} name="date" type="date" label={t('payment.date')} slotProps={dateField} />
        <FormTextField control={control} name="note" label={t('customerForm.notes')} />
      </Box>
      <InsufficientWarning accounts={accounts} accountId={from} amount={amount + fee} />
      {fromAcc && toAcc && amount > 0 && fromAcc.id !== toAcc.id && (
        <Stack spacing={1} sx={{ mt: 2.5, p: 2, borderRadius: 3, bgcolor: 'background.default', border: 1, borderColor: 'divider' }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2">{fromAcc.name}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatMoney(fromAcc.balance)} ← {formatMoney(fromAcc.balance - amount - fee)}</Typography>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2">{toAcc.name}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatMoney(toAcc.balance)} ← {formatMoney(toAcc.balance + amount)}</Typography>
          </Stack>
        </Stack>
      )}
    </FormDialog>
  );
}

// ============================================================================ daily closing

export function ClosingDialog({ open, onClose, accounts, defaultAccountId }: { open: boolean; onClose: () => void; accounts: TreasuryAccount[]; defaultAccountId: number | null }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [save, { isLoading }] = useCreateClosingMutation();
  const defaults = (): ClosingFormValues => ({ accountId: String(defaultAccountId ?? 1), date: todayIso(), actualBalance: '', note: '' });
  const { control, handleSubmit, reset, setError, formState } = useForm<ClosingFormValues, unknown, z.output<typeof closingSchema>>({
    resolver: zodResolver(closingSchema),
    defaultValues: defaults(),
  });
  useEffect(() => {
    if (open) reset(defaults());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only on open
  }, [open]);
  const [accountId, date, actualRaw] = useWatch({ control, name: ['accountId', 'date', 'actualBalance'] });
  const { data: expected, isFetching } = useGetExpectedBalanceQuery({ accountId: Number(accountId), date }, { skip: !open || !accountId || !date });
  const hasActual = actualRaw !== '' && !Number.isNaN(Number(actualRaw));
  const diff = hasActual && expected !== undefined ? Math.round((Number(actualRaw) - expected) * 100) / 100 : null;

  const submit = handleSubmit(async (v) => {
    try {
      const closing = await save(v).unwrap();
      dispatch(showToast(closing.difference === 0 ? t('treasury.closingMatched') : t('treasury.closingPending'), closing.difference === 0 ? 'success' : 'warning'));
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  return (
    <FormDialog open={open} title={t('treasury.closing')} subtitle={t('treasury.closingHint')} saving={isLoading} submitLabel={t('treasury.closeDay')} rootError={formState.errors.root?.message} onClose={onClose} onSubmit={submit}>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormTextField control={control} name="accountId" select required label={t('treasury.account')}>{accountOptions({ accounts })}</FormTextField>
        <FormTextField control={control} name="date" type="date" label={t('payment.date')} slotProps={dateField} />
        <FormTextField control={control} name="actualBalance" kind="money" required autoFocus label={t('treasury.actualBalance')} sx={{ gridColumn: '1 / -1' }} />
        <FormTextField control={control} name="note" label={t('customerForm.notes')} sx={{ gridColumn: '1 / -1' }} />
      </Box>
      <Stack spacing={1} sx={{ mt: 2.5, p: 2, borderRadius: 3, bgcolor: 'background.default', border: 1, borderColor: 'divider' }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography variant="body2" color="text.secondary">{t('treasury.expectedBalance')}</Typography>
          <Typography variant="body2" sx={{ fontWeight: 700, opacity: isFetching ? 0.5 : 1 }}>{expected === undefined ? '…' : formatMoney(expected)}</Typography>
        </Stack>
        {diff !== null && (
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{t('treasury.difference')}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 800, color: diff === 0 ? 'success.main' : 'error.main' }}>
              {diff === 0 ? t('treasury.matched') : `${diff < 0 ? t('treasury.shortage') : t('treasury.overage')} ${formatMoney(Math.abs(diff))}`}
            </Typography>
          </Stack>
        )}
      </Stack>
      {diff !== null && diff !== 0 && <Alert severity="warning" sx={{ mt: 2 }}>{t('treasury.differenceWillBePending')}</Alert>}
    </FormDialog>
  );
}

// ============================================================================ resolve difference

export function ResolveClosingDialog({ closing, onClose }: { closing: DailyClosing | null; onClose: () => void }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [save, { isLoading }] = useResolveClosingMutation();
  const { control, handleSubmit, reset, setError, formState } = useForm<ResolveFormValues, unknown, z.output<typeof resolveSchema>>({
    resolver: zodResolver(resolveSchema),
    defaultValues: { resolution: 'found', note: '' },
  });
  useEffect(() => {
    if (closing) reset({ resolution: 'found', note: '' });
  }, [closing, reset]);
  const resolution = useWatch({ control, name: 'resolution' });

  const submit = handleSubmit(async (v) => {
    if (!closing) return;
    try {
      await save({ closingId: closing.id, ...v }).unwrap();
      dispatch(showToast(t('treasury.resolved')));
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  if (!closing) return null;
  const label = closing.difference < 0 ? t('treasury.shortage') : t('treasury.overage');
  return (
    <FormDialog
      open
      title={t('treasury.resolveTitle')}
      subtitle={`${closing.accountName} — ${formatDate(closing.date)} — ${label} ${formatMoney(Math.abs(closing.difference))}`}
      saving={isLoading}
      submitLabel={t('treasury.resolveSubmit')}
      rootError={formState.errors.root?.message}
      onClose={onClose}
      onSubmit={submit}
    >
      <Controller
        name="resolution"
        control={control}
        render={({ field }) => (
          <RadioGroup value={field.value} onChange={(e) => field.onChange(e.target.value)} sx={{ mb: 2 }}>
            <FormControlLabel value="found" control={<Radio />} label={t('treasury.resolutionFound')} />
            <FormControlLabel value="written_off" control={<Radio />} label={t('treasury.resolutionWriteOff', { label })} />
          </RadioGroup>
        )}
      />
      <Alert severity={resolution === 'found' ? 'info' : 'warning'} sx={{ mb: 2 }}>
        {resolution === 'found' ? t('treasury.resolutionFoundHint') : t('treasury.resolutionWriteOffHint', { label, amount: formatMoney(Math.abs(closing.difference)) })}
      </Alert>
      <FormTextField control={control} name="note" required label={t('treasury.resolutionNote')} placeholder={t('treasury.resolutionNotePlaceholder')} />
    </FormDialog>
  );
}

// ============================================================================ account

export function AccountDialog({ open, onClose, account }: { open: boolean; onClose: () => void; account: TreasuryAccount | null }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [save, { isLoading }] = useSaveAccountMutation();
  const { control, handleSubmit, reset, setError, formState } = useForm<AccountFormValues, unknown, z.output<typeof accountSchema>>({
    resolver: zodResolver(accountSchema),
    defaultValues: { name: '', type: 'cash', openingBalance: '' },
  });
  useEffect(() => {
    if (open) reset({ name: account?.name ?? '', type: account?.type ?? 'cash', openingBalance: '' });
  }, [open, account, reset]);

  const submit = handleSubmit(async (v) => {
    try {
      await save({ id: account?.id, data: v }).unwrap();
      dispatch(showToast(t('common.saved')));
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  return (
    <FormDialog open={open} title={account ? t('treasury.editAccount') : t('treasury.addAccount')} saving={isLoading} submitLabel={t('common.save')} rootError={formState.errors.root?.message} onClose={onClose} onSubmit={submit}>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormTextField control={control} name="name" required autoFocus label={t('treasury.accountName')} placeholder="خزنة الفرع، محفظة إتصالات…" />
        <FormTextField control={control} name="type" select label={t('treasury.accountType')}>
          {(['cash', 'wallet', 'bank'] as const).map((k) => (
            <MenuItem key={k} value={k}>{t(`treasury.accountTypes.${k}`)}</MenuItem>
          ))}
        </FormTextField>
        {!account && <FormTextField control={control} name="openingBalance" kind="money" label={t('customerForm.openingBalance')} placeholder="0" sx={{ gridColumn: '1 / -1' }} />}
      </Box>
    </FormDialog>
  );
}
