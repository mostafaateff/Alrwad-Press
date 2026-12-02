/**
 * Treasury endpoints (mock). Mirrors the Laravel treasury module.
 */
import dayjs from 'dayjs';
import type { ID } from '../types/domain';
import type {
  AccountInput,
  CashCategory,
  CashCategoryInput,
  CashEntryInput,
  CashMovement,
  ClosingInput,
  DailyClosing,
  MovementsQuery,
  ResolveClosingInput,
  TransferInput,
  TreasuryAccount,
} from '../types/treasury';
import { api, type ApiError } from './api';
import { accounts, nextId } from './mock/db';
import { employees } from './mock/employeesDb';
import * as tr from './mock/treasuryDb';

const wait = () => new Promise((r) => setTimeout(r, 350));
const run = async <T,>(fn: () => T): Promise<{ data: T } | { error: ApiError }> => {
  await wait();
  try {
    // Copy so RTK Query's freezing never reaches the mutable mock records.
    return { data: structuredClone(fn()) };
  } catch (e) {
    if (e instanceof tr.TreasuryError) return { error: { status: 422, message: e.message, fieldErrors: e.fieldErrors } };
    console.error('[mock api] unexpected error', e);
    return { error: { status: 500, message: 'حصلت مشكلة غير متوقعة' } };
  }
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const todayIso = () => dayjs().format('YYYY-MM-DD');

const activeAccount = (id: ID, field = 'accountId') => {
  const a = accounts.find((x) => x.id === id);
  if (!a || !a.isActive) throw new tr.TreasuryError('اختار الخزنة', { [field]: 'اختار الخزنة' });
  return a;
};

const assertDate = (date: string) => {
  if (dayjs(date).isAfter(dayjs(), 'day')) throw new tr.TreasuryError('ما ينفعش تاريخ في المستقبل', { date: 'ما ينفعش تاريخ في المستقبل' });
};

const toMovement = (m: tr.CashMovementRecord): CashMovement => ({
  id: m.id,
  accountId: m.accountId,
  accountName: accounts.find((a) => a.id === m.accountId)?.name ?? '—',
  direction: m.direction,
  amount: m.amount,
  kind: m.kind,
  categoryId: m.categoryId,
  categoryName: tr.categories.find((c) => c.id === m.categoryId)?.name ?? null,
  employeeId: m.employeeId,
  employeeName: employees.find((e) => e.id === m.employeeId)?.name ?? null,
  transferId: m.transferId,
  description: m.description,
  date: m.date,
  createdBy: m.createdBy,
  createdAt: m.createdAt,
});

const toAccount = (a: (typeof accounts)[number]): TreasuryAccount => {
  const day = todayIso();
  const todays = tr.cashMovements.filter((m) => m.accountId === a.id && m.date === day && m.kind !== 'opening');
  const accClosings = tr.closings.filter((c) => c.accountId === a.id);
  return {
    id: a.id,
    name: a.name,
    type: a.type,
    isActive: a.isActive,
    balance: a.balance,
    todayIn: round2(todays.filter((m) => m.direction === 'in').reduce((s, m) => s + m.amount, 0)),
    todayOut: round2(todays.filter((m) => m.direction === 'out').reduce((s, m) => s + m.amount, 0)),
    lastClosingDate: accClosings.reduce<string | null>((l, c) => (!l || c.date > l ? c.date : l), null),
    pendingDifferences: accClosings.filter((c) => c.status === 'pending').length,
  };
};

const toClosing = (c: tr.ClosingRecord): DailyClosing => ({
  ...c,
  accountName: accounts.find((a) => a.id === c.accountId)?.name ?? '—',
});

const TAGS = ['Treasury', 'Account', 'Dashboard'] as const;

export const treasuryApi = api
  .enhanceEndpoints({ addTagTypes: ['Treasury', 'CashCategory', 'Employee'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getTreasuryAccounts: build.query<TreasuryAccount[], void>({
        queryFn: () => run(() => accounts.map(toAccount)),
        providesTags: ['Treasury'],
      }),
      getCashMovements: build.query<CashMovement[], MovementsQuery>({
        queryFn: ({ accountId, from, to }) =>
          run(() =>
            tr.cashMovements
              .filter((m) => (!accountId || m.accountId === accountId) && (!from || m.date >= from) && (!to || m.date <= to))
              .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
              .map(toMovement),
          ),
        providesTags: ['Treasury'],
      }),
      getCashCategories: build.query<CashCategory[], void>({
        queryFn: () =>
          run(() =>
            tr.categories.map((c) => ({ ...c, usageCount: tr.cashMovements.filter((m) => m.categoryId === c.id).length })),
          ),
        providesTags: ['CashCategory'],
      }),
      getClosings: build.query<DailyClosing[], void>({
        queryFn: () => run(() => [...tr.closings].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).map(toClosing)),
        providesTags: ['Treasury'],
      }),
      getExpectedBalance: build.query<number, { accountId: ID; date: string }>({
        queryFn: ({ accountId, date }) => run(() => tr.accountBalanceAt(accountId, date)),
        providesTags: ['Treasury'],
      }),

      // ---------------------------------------------------------------- writes
      createCashEntry: build.mutation<void, CashEntryInput>({
        queryFn: (input) =>
          run(() => {
            const account = activeAccount(input.accountId);
            assertDate(input.date);
            const category = tr.categories.find((c) => c.id === input.categoryId && c.isActive && c.type === input.type);
            if (!category) throw new tr.TreasuryError('اختار البند', { categoryId: 'اختار البند' });
            if (!(input.amount > 0)) throw new tr.TreasuryError('المبلغ لازم يكون أكبر من صفر', { amount: 'المبلغ لازم يكون أكبر من صفر' });
            tr.addCashMovement({
              accountId: account.id,
              direction: input.type === 'expense' ? 'out' : 'in',
              amount: input.amount,
              kind: input.type,
              categoryId: category.id,
              description: input.description ?? category.name,
              date: input.date,
            });
          }),
        invalidatesTags: [...TAGS, 'CashCategory'],
      }),
      createTransfer: build.mutation<void, TransferInput>({
        queryFn: (input) =>
          run(() => {
            const from = activeAccount(input.fromAccountId, 'fromAccountId');
            const to = activeAccount(input.toAccountId, 'toAccountId');
            assertDate(input.date);
            if (from.id === to.id) throw new tr.TreasuryError('اختار خزنتين مختلفتين', { toAccountId: 'نفس الخزنة' });
            if (!(input.amount > 0)) throw new tr.TreasuryError('المبلغ لازم يكون أكبر من صفر', { amount: 'المبلغ لازم يكون أكبر من صفر' });
            if (input.fee < 0) throw new tr.TreasuryError('العمولة غير صحيحة', { fee: 'العمولة غير صحيحة' });
            const transferId = nextId(tr.cashMovements.filter((m) => m.transferId).map((m) => ({ id: m.transferId! })));
            const note = input.note ? ` (${input.note})` : '';
            tr.addCashMovement({ accountId: from.id, direction: 'out', amount: input.amount, kind: 'transfer_out', transferId, description: `تحويل إلى ${to.name}${note}`, date: input.date });
            tr.addCashMovement({ accountId: to.id, direction: 'in', amount: input.amount, kind: 'transfer_in', transferId, description: `تحويل من ${from.name}${note}`, date: input.date });
            if (input.fee > 0) {
              tr.addCashMovement({
                accountId: from.id, direction: 'out', amount: input.fee, kind: 'expense', categoryId: tr.BANK_FEES_CATEGORY_ID, transferId,
                description: `عمولة تحويل من ${from.name} إلى ${to.name}`, date: input.date,
              });
            }
          }),
        invalidatesTags: [...TAGS, 'CashCategory'],
      }),
      createClosing: build.mutation<DailyClosing, ClosingInput>({
        queryFn: (input) =>
          run(() => {
            const account = activeAccount(input.accountId);
            assertDate(input.date);
            if (tr.closings.some((c) => c.accountId === account.id && c.date === input.date)) {
              throw new tr.TreasuryError('اليوم ده اتقفل قبل كده للخزنة دي');
            }
            if (!(input.actualBalance >= 0)) throw new tr.TreasuryError('اكتب المبلغ الموجود فعلاً', { actualBalance: 'اكتب المبلغ' });
            const expected = tr.accountBalanceAt(account.id, input.date);
            const difference = round2(input.actualBalance - expected);
            const rec: tr.ClosingRecord = {
              id: nextId(tr.closings),
              accountId: account.id,
              date: input.date,
              expectedBalance: expected,
              actualBalance: input.actualBalance,
              difference,
              status: difference === 0 ? 'matched' : 'pending',
              note: input.note,
              resolution: null,
              resolutionNote: null,
              closedBy: 'مصطفى',
              closedAt: new Date().toISOString(),
              resolvedAt: null,
            };
            tr.closings.push(rec);
            return toClosing(rec);
          }),
        invalidatesTags: ['Treasury'],
      }),
      resolveClosing: build.mutation<void, ResolveClosingInput>({
        queryFn: ({ closingId, resolution, note }) =>
          run(() => {
            const c = tr.closings.find((x) => x.id === closingId);
            if (!c || c.status !== 'pending') throw new tr.TreasuryError('الفرق ده اتحل قبل كده');
            if (note.trim().length < 3) throw new tr.TreasuryError('اكتب السبب', { note: 'اكتب السبب' });
            if (resolution === 'written_off') {
              tr.addCashMovement({
                accountId: c.accountId,
                direction: c.difference > 0 ? 'in' : 'out',
                amount: Math.abs(c.difference),
                kind: 'cash_difference',
                description: `${c.difference > 0 ? 'زيادة' : 'عجز'} خزنة يوم ${dayjs(c.date).format('DD/MM/YYYY')}: ${note.trim()}`,
                date: todayIso(),
              });
            }
            Object.assign(c, { status: 'resolved', resolution, resolutionNote: note.trim(), resolvedAt: new Date().toISOString() });
          }),
        invalidatesTags: [...TAGS],
      }),

      // ---------------------------------------------------------------- settings
      saveCashCategory: build.mutation<void, { id?: ID; data: CashCategoryInput }>({
        queryFn: ({ id, data }) =>
          run(() => {
            const name = data.name.trim();
            if (name.length < 2) throw new tr.TreasuryError('اكتب اسم البند', { name: 'اكتب اسم البند' });
            if (tr.categories.some((c) => c.id !== id && c.type === data.type && c.name === name)) {
              throw new tr.TreasuryError('البند موجود', { name: 'فيه بند بنفس الاسم' });
            }
            if (id) {
              const c = tr.categories.find((x) => x.id === id);
              if (!c) throw new tr.TreasuryError('البند غير موجود');
              if (c.isSystem) throw new tr.TreasuryError('ده بند أساسي في السيستم');
              c.name = name;
            } else {
              tr.categories.push({ id: nextId(tr.categories), name, type: data.type, isActive: true, isSystem: false });
            }
          }),
        invalidatesTags: ['CashCategory', 'Treasury'],
      }),
      removeCashCategory: build.mutation<'deleted' | 'deactivated' | 'activated', ID>({
        queryFn: (id) =>
          run(() => {
            const idx = tr.categories.findIndex((c) => c.id === id);
            if (idx < 0) throw new tr.TreasuryError('البند غير موجود');
            const c = tr.categories[idx];
            if (c.isSystem) throw new tr.TreasuryError('ده بند أساسي في السيستم');
            if (!c.isActive) {
              c.isActive = true;
              return 'activated' as const;
            }
            if (tr.cashMovements.some((m) => m.categoryId === id)) {
              c.isActive = false;
              return 'deactivated' as const;
            }
            tr.categories.splice(idx, 1);
            return 'deleted' as const;
          }),
        invalidatesTags: ['CashCategory'],
      }),
      saveAccount: build.mutation<void, { id?: ID; data: AccountInput }>({
        queryFn: ({ id, data }) =>
          run(() => {
            const name = data.name.trim();
            if (name.length < 2) throw new tr.TreasuryError('اكتب اسم الخزنة', { name: 'اكتب اسم الخزنة' });
            if (accounts.some((a) => a.id !== id && a.name === name)) throw new tr.TreasuryError('الاسم موجود', { name: 'فيه خزنة بنفس الاسم' });
            if (id) {
              const a = accounts.find((x) => x.id === id);
              if (!a) throw new tr.TreasuryError('الخزنة غير موجودة');
              Object.assign(a, { name, type: data.type });
              return;
            }
            const account = { id: nextId(accounts), name, type: data.type, isActive: true, balance: 0 };
            accounts.push(account);
            if (data.openingBalance > 0) {
              tr.addCashMovement({ accountId: account.id, direction: 'in', amount: data.openingBalance, kind: 'opening', description: 'رصيد افتتاحي', date: todayIso() });
            }
          }),
        invalidatesTags: [...TAGS],
      }),
      setAccountActive: build.mutation<void, { id: ID; isActive: boolean }>({
        queryFn: ({ id, isActive }) =>
          run(() => {
            const a = accounts.find((x) => x.id === id);
            if (!a) throw new tr.TreasuryError('الخزنة غير موجودة');
            if (!isActive && Math.abs(a.balance) > 0.001) {
              throw new tr.TreasuryError('حوّل رصيد الخزنة لخزنة تانية الأول — ما ينفعش توقف خزنة فيها فلوس');
            }
            a.isActive = isActive;
          }),
        invalidatesTags: [...TAGS],
      }),
    }),
  });

export const {
  useGetTreasuryAccountsQuery,
  useGetCashMovementsQuery,
  useGetCashCategoriesQuery,
  useGetClosingsQuery,
  useGetExpectedBalanceQuery,
  useCreateCashEntryMutation,
  useCreateTransferMutation,
  useCreateClosingMutation,
  useResolveClosingMutation,
  useSaveCashCategoryMutation,
  useRemoveCashCategoryMutation,
  useSaveAccountMutation,
  useSetAccountActiveMutation,
} = treasuryApi;
