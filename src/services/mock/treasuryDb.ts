/**
 * Treasury mock: cash movements, cash categories, transfers and daily closings.
 * (Laravel: `cash_movements`, `cash_categories`, `daily_closings`.)
 *
 * `accounts[].balance` is kept as a cache that ONLY addCashMovement updates, so it always
 * equals SUM(in) − SUM(out) of the account's movements — the same value the backend computes.
 */
import dayjs from 'dayjs';
import type { CashCategory, CashMovementKind, ClosingStatus } from '../../types/treasury';
import { accounts, CURRENT_USER, ledger, nextId } from './db';
import { employees, seedAdvances, seedSalaryPayments } from './employeesDb';

export class TreasuryError extends Error {
  fieldErrors?: Record<string, string>;
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const isoDay = (d: dayjs.Dayjs) => d.format('YYYY-MM-DD');

// ---------------------------------------------------------------------------- categories

export type CategoryRecord = Omit<CashCategory, 'usageCount'>;

export const BANK_FEES_CATEGORY_ID = 1;

export const categories: CategoryRecord[] = [
  { id: 1, name: 'عمولات بنكية وتحويلات', type: 'expense', isActive: true, isSystem: true },
  { id: 2, name: 'نثريات', type: 'expense', isActive: true, isSystem: false },
  { id: 3, name: 'شاي وقهوة وبوفيه', type: 'expense', isActive: true, isSystem: false },
  { id: 4, name: 'صيانة وإصلاحات', type: 'expense', isActive: true, isSystem: false },
  { id: 5, name: 'عربيات وبنزين', type: 'expense', isActive: true, isSystem: false },
  { id: 6, name: 'كهرباء', type: 'expense', isActive: true, isSystem: false },
  { id: 7, name: 'مياه', type: 'expense', isActive: true, isSystem: false },
  { id: 8, name: 'إنترنت وتليفونات', type: 'expense', isActive: true, isSystem: false },
  { id: 9, name: 'إيجار', type: 'expense', isActive: true, isSystem: false },
  { id: 10, name: 'مشتريات خارج المخزن', type: 'expense', isActive: true, isSystem: false },
  { id: 11, name: 'إيرادات متنوعة', type: 'income', isActive: true, isSystem: false },
  { id: 12, name: 'إيداع من صاحب المطبعة', type: 'income', isActive: true, isSystem: false },
];

// ---------------------------------------------------------------------------- movements

export interface CashMovementRecord {
  id: number;
  accountId: number;
  direction: 'in' | 'out';
  amount: number;
  kind: CashMovementKind;
  categoryId: number | null;
  employeeId: number | null;
  transferId: number | null;
  /** salary only, YYYY-MM */
  month: string | null;
  description: string;
  date: string;
  sourceType: string | null;
  sourceId: number | null;
  createdBy: string;
  createdAt: string;
}

type NewMovement = Pick<CashMovementRecord, 'accountId' | 'direction' | 'amount' | 'kind' | 'description' | 'date'> &
  Partial<Pick<CashMovementRecord, 'categoryId' | 'employeeId' | 'transferId' | 'month' | 'sourceType' | 'sourceId'>>;

export const cashMovements: CashMovementRecord[] = [];

const pushMovement = (m: NewMovement, updateCache: boolean) => {
  const account = accounts.find((a) => a.id === m.accountId);
  if (!account) throw new TreasuryError('الخزنة غير موجودة');
  const row: CashMovementRecord = {
    categoryId: null,
    employeeId: null,
    transferId: null,
    month: null,
    sourceType: null,
    sourceId: null,
    ...m,
    amount: round2(m.amount),
    id: nextId(cashMovements),
    createdBy: CURRENT_USER,
    createdAt: new Date().toISOString(),
  };
  if (updateCache) account.balance = round2(account.balance + (m.direction === 'in' ? row.amount : -row.amount));
  cashMovements.push(row);
  return row;
};

/** The only way money moves after seeding. */
export const addCashMovement = (m: NewMovement) => pushMovement(m, true);

export const accountBalanceAt = (accountId: number, date: string) =>
  round2(
    cashMovements
      .filter((m) => m.accountId === accountId && m.date <= date)
      .reduce((s, m) => s + (m.direction === 'in' ? m.amount : -m.amount), 0),
  );

const COLLECTION_KINDS: CashMovementKind[] = ['customer_payment', 'income'];
const EXPENSE_KINDS: CashMovementKind[] = ['expense', 'salary'];

export const todayTotals = () => {
  const day = isoDay(dayjs());
  const todays = cashMovements.filter((m) => m.date === day);
  return {
    collections: round2(todays.filter((m) => COLLECTION_KINDS.includes(m.kind)).reduce((s, m) => s + m.amount, 0)),
    expenses: round2(todays.filter((m) => EXPENSE_KINDS.includes(m.kind)).reduce((s, m) => s + m.amount, 0)),
  };
};

// ---------------------------------------------------------------------------- closings

export interface ClosingRecord {
  id: number;
  accountId: number;
  date: string;
  expectedBalance: number;
  actualBalance: number;
  difference: number;
  status: ClosingStatus;
  note: string | null;
  resolution: 'found' | 'written_off' | null;
  resolutionNote: string | null;
  closedBy: string;
  closedAt: string;
  resolvedAt: string | null;
}

export const closings: ClosingRecord[] = [];

// ---------------------------------------------------------------------------- seed

(() => {
  // Targets are the balances the rest of the app was built around.
  const targets = new Map(accounts.map((a) => [a.id, a.balance]));
  const seeded: NewMovement[] = [];

  // Customer deposits/payments already in the customer ledger were collected in cash.
  ledger
    .filter((e) => e.type === 'payment' && e.credit > 0)
    .forEach((e) =>
      seeded.push({
        accountId: 1,
        direction: 'in',
        amount: e.credit,
        kind: 'customer_payment',
        description: e.description,
        date: e.date,
        sourceType: 'customer_payment',
        sourceId: e.customerId,
      }),
    );

  const day = (n: number) => isoDay(dayjs().subtract(n, 'day'));
  const expense = (n: number, accountId: number, categoryId: number, amount: number, description: string) =>
    seeded.push({ accountId, direction: 'out', amount, kind: 'expense', categoryId, description, date: day(n) });

  expense(28, 4, 9, 6000, 'إيجار المحل');
  expense(25, 1, 6, 1850, 'فاتورة الكهرباء');
  expense(20, 2, 8, 450, 'باقة إنترنت');
  expense(12, 1, 4, 1200, 'تغيير بلانكت ماكينة الأوفست');
  expense(6, 1, 5, 600, 'بنزين عربية التوصيل');
  expense(3, 1, 10, 320, 'أدوات مكتبية وشريط لاصق');
  expense(1, 1, 3, 180, 'شاي وسكر وقهوة');
  expense(0, 1, 2, 75, 'مواصلات مشوار');
  expense(0, 1, 5, 400, 'بنزين');

  seedSalaryPayments.forEach((sp, i) => {
    const e = employees.find((x) => x.id === sp.employeeId)!;
    seeded.push({
      accountId: 1, direction: 'out', amount: sp.amount, kind: 'salary', employeeId: e.id,
      description: `مرتب ${e.name}`, date: sp.date, sourceType: 'payslip', sourceId: i + 1,
    });
  });
  seedAdvances.forEach((a, i) => {
    const e = employees.find((x) => x.id === a.employeeId)!;
    seeded.push({ accountId: 1, direction: 'out', amount: a.amount, kind: 'advance', employeeId: e.id, description: `سلفة ${e.name}`, date: a.date, sourceType: 'advance', sourceId: i + 1 });
  });

  // Opening balance per account = target − net of seeded history, dated before all of it.
  const openingDate = day(60);
  accounts.forEach((a) => {
    const net = seeded
      .filter((m) => m.accountId === a.id)
      .reduce((s, m) => s + (m.direction === 'in' ? m.amount : -m.amount), 0);
    pushMovement(
      { accountId: a.id, direction: 'in', amount: round2(targets.get(a.id)! - net), kind: 'opening', description: 'رصيد افتتاحي', date: openingDate },
      false,
    );
  });
  seeded.forEach((m) => pushMovement(m, false));

  // Yesterday's cash closing matched; an older one is still under review.
  const yesterday = day(1);
  closings.push({
    id: 1, accountId: 1, date: day(5), expectedBalance: accountBalanceAt(1, day(5)), actualBalance: accountBalanceAt(1, day(5)) - 200,
    difference: -200, status: 'pending', note: 'الدرج ناقص 200', resolution: null, resolutionNote: null,
    closedBy: 'المحاسب', closedAt: dayjs().subtract(5, 'day').hour(21).toISOString(), resolvedAt: null,
  });
  closings.push({
    id: 2, accountId: 1, date: yesterday, expectedBalance: accountBalanceAt(1, yesterday), actualBalance: accountBalanceAt(1, yesterday),
    difference: 0, status: 'matched', note: null, resolution: null, resolutionNote: null,
    closedBy: CURRENT_USER, closedAt: dayjs().subtract(1, 'day').hour(21).toISOString(), resolvedAt: null,
  });
})();
