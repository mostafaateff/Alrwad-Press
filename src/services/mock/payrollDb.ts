/**
 * Payroll mock: advances (with installments), payslips and employee documents.
 * Mirrors the Laravel payroll service; every write is validated before anything is saved.
 */
import dayjs from 'dayjs';
import type {
  Advance,
  AdvanceInput,
  DocumentKind,
  Employee,
  EmployeeDocument,
  Payslip,
  PayslipInput,
  PayslipLine,
  PayType,
} from '../../types/employees';
import { ADDITION_TYPES } from '../../types/employees';
import { accounts, CURRENT_USER, nextId } from './db';
import { employees, seedAdvances, seedSalaryPayments, type EmployeeRecord } from './employeesDb';
import { addCashMovement, cashMovements, TreasuryError } from './treasuryDb';

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface AdvanceRecord {
  id: number;
  employeeId: number;
  amount: number;
  installment: number;
  accountId: number;
  date: string;
  note: string | null;
}

export interface PayslipRecord extends Omit<Payslip, 'employeeName' | 'accountName'> {
  accountId: number;
}

export interface DocumentRecord extends EmployeeDocument {}

export const advances: AdvanceRecord[] = [];
export const payslips: PayslipRecord[] = [];
export const documents: DocumentRecord[] = [];

// ---------------------------------------------------------------------------- reads

export const periodLabel = (payType: PayType, start: string, end: string) => {
  if (payType === 'monthly') return dayjs(start).format('MM/YYYY');
  return `${dayjs(start).format('DD/MM')} — ${dayjs(end).format('DD/MM/YYYY')}`;
};

export const advancesBalance = (employeeId: number) =>
  round2(
    advances.filter((a) => a.employeeId === employeeId).reduce((s, a) => s + a.amount, 0) -
      payslips.filter((p) => p.employeeId === employeeId).reduce((s, p) => s + p.advanceDeduction, 0),
  );

/** FIFO allocation of payslip deductions over advances, oldest first. */
export const listAdvances = (employeeId: number): Advance[] => {
  let pool = payslips.filter((p) => p.employeeId === employeeId).reduce((s, p) => s + p.advanceDeduction, 0);
  return advances
    .filter((a) => a.employeeId === employeeId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .map((a) => {
      const deducted = Math.min(a.amount, pool);
      pool = round2(pool - deducted);
      return {
        id: a.id,
        employeeId: a.employeeId,
        amount: a.amount,
        installment: a.installment,
        deducted: round2(deducted),
        remaining: round2(a.amount - deducted),
        date: a.date,
        accountName: accounts.find((x) => x.id === a.accountId)?.name ?? '—',
        note: a.note,
      };
    })
    .reverse();
};

/** Next deduction to suggest: sum of the installments of advances still open, capped by the balance. */
export const suggestedAdvanceDeduction = (employeeId: number) => {
  const open = listAdvances(employeeId).filter((a) => a.remaining > 0);
  return round2(Math.min(open.reduce((s, a) => s + Math.min(a.installment, a.remaining), 0), advancesBalance(employeeId)));
};

export const toEmployee = (e: EmployeeRecord): Employee => {
  const slips = payslips.filter((p) => p.employeeId === e.id).sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
  return {
    ...e,
    advancesBalance: advancesBalance(e.id),
    lastPaidPeriod: slips[0] ? periodLabel(slips[0].payType, slips[0].periodStart, slips[0].periodEnd) : null,
    documentsCount: documents.filter((d) => d.employeeId === e.id).length,
  };
};

export const toPayslip = (p: PayslipRecord): Payslip => ({
  ...p,
  employeeName: employees.find((e) => e.id === p.employeeId)?.name ?? '—',
  accountName: accounts.find((a) => a.id === p.accountId)?.name ?? '—',
});

// ---------------------------------------------------------------------------- writes

const requireEmployee = (id: number) => {
  const e = employees.find((x) => x.id === id);
  if (!e || !e.isActive) throw new TreasuryError('اختار العامل', { employeeId: 'اختار العامل' });
  return e;
};

const requireAccount = (id: number) => {
  const a = accounts.find((x) => x.id === id && x.isActive);
  if (!a) throw new TreasuryError('اختار الخزنة', { accountId: 'اختار الخزنة' });
  return a;
};

export const createAdvance = (input: AdvanceInput) => {
  const e = requireEmployee(input.employeeId);
  const account = requireAccount(input.accountId);
  if (!(input.amount > 0)) throw new TreasuryError('المبلغ لازم يكون أكبر من صفر', { amount: 'المبلغ لازم يكون أكبر من صفر' });
  if (!Number.isInteger(input.installments) || input.installments < 1 || input.installments > 24) {
    throw new TreasuryError('عدد الأقساط من 1 لـ 24', { installments: 'من 1 لـ 24' });
  }
  if (dayjs(input.date).isAfter(dayjs(), 'day')) throw new TreasuryError('ما ينفعش تاريخ في المستقبل', { date: 'ما ينفعش تاريخ في المستقبل' });
  const rec: AdvanceRecord = {
    id: nextId(advances),
    employeeId: e.id,
    amount: round2(input.amount),
    installment: round2(Math.ceil((input.amount / input.installments) * 100) / 100),
    accountId: account.id,
    date: input.date,
    note: input.note,
  };
  advances.push(rec);
  addCashMovement({
    accountId: account.id, direction: 'out', amount: rec.amount, kind: 'advance', employeeId: e.id,
    description: `سلفة ${e.name}${input.installments > 1 ? ` — على ${input.installments} أقساط` : ''}${input.note ? ` (${input.note})` : ''}`,
    date: input.date, sourceType: 'advance', sourceId: rec.id,
  });
  return rec;
};

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) => aStart <= bEnd && bStart <= aEnd;

export const createPayslip = (input: PayslipInput) => {
  const e = requireEmployee(input.employeeId);
  const account = requireAccount(input.accountId);
  if (!input.periodStart || !input.periodEnd || input.periodStart > input.periodEnd) {
    throw new TreasuryError('الفترة غير صحيحة', { periodStart: 'الفترة غير صحيحة' });
  }
  if (dayjs(input.date).isAfter(dayjs(), 'day')) throw new TreasuryError('ما ينفعش تاريخ في المستقبل', { date: 'ما ينفعش تاريخ في المستقبل' });
  const clash = payslips.find((p) => p.employeeId === e.id && overlaps(p.periodStart, p.periodEnd, input.periodStart, input.periodEnd));
  if (clash) throw new TreasuryError(`الفترة دي متداخلة مع كشف قبض اتعمل قبل كده (${clash.number})`);
  if (e.payType === 'daily' && !(input.days && input.days > 0)) throw new TreasuryError('اكتب عدد الأيام', { days: 'اكتب عدد الأيام' });
  if (!(input.baseAmount >= 0)) throw new TreasuryError('الأساسي غير صحيح', { baseAmount: 'الأساسي غير صحيح' });
  input.lines.forEach((l, i) => {
    if (!(l.amount > 0)) throw new TreasuryError(`سطر ${i + 1}: المبلغ لازم يكون أكبر من صفر`);
  });

  const balance = advancesBalance(e.id);
  if (input.advanceDeduction < 0 || input.advanceDeduction > balance + 0.001) {
    throw new TreasuryError(`خصم السلفة أكبر من المستحق (${balance})`, { advanceDeduction: `أقصى خصم ${balance}` });
  }
  const additions = round2(input.lines.filter((l) => ADDITION_TYPES.includes(l.type)).reduce((s, l) => s + l.amount, 0));
  const deductions = round2(input.lines.filter((l) => !ADDITION_TYPES.includes(l.type)).reduce((s, l) => s + l.amount, 0));
  const net = round2(input.baseAmount + additions - deductions - input.advanceDeduction);
  if (net < 0) throw new TreasuryError('الصافي بالسالب — قلل الخصومات أو قسط السلفة');

  const year = dayjs(input.date).year();
  const rec: PayslipRecord = {
    id: nextId(payslips),
    number: `PAY-${year}-${String(payslips.filter((p) => p.number.startsWith(`PAY-${year}`)).length + 1).padStart(4, '0')}`,
    employeeId: e.id,
    payType: e.payType,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    periodLabel: periodLabel(e.payType, input.periodStart, input.periodEnd),
    days: e.payType === 'daily' ? input.days : null,
    baseAmount: round2(input.baseAmount),
    lines: input.lines.map((l): PayslipLine => ({ ...l, amount: round2(l.amount) })),
    additions,
    deductions,
    advanceDeduction: round2(input.advanceDeduction),
    net,
    accountId: account.id,
    date: input.date,
    note: input.note,
    createdBy: CURRENT_USER,
  };
  payslips.push(rec);
  // Only the net leaves the cash box. A zero net (all went to the advance) moves no cash.
  if (net > 0) {
    addCashMovement({
      accountId: account.id, direction: 'out', amount: net, kind: 'salary', employeeId: e.id,
      description: `مرتب ${e.name} — ${rec.periodLabel}${rec.advanceDeduction ? ` (بعد خصم سلفة ${rec.advanceDeduction})` : ''}`,
      date: input.date, sourceType: 'payslip', sourceId: rec.id,
    });
  }
  return rec;
};

const MAX_DOC_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export const addDocument = (employeeId: number, kind: DocumentKind, file: { name: string; type: string; size: number; dataUrl: string }) => {
  if (!employees.some((e) => e.id === employeeId)) throw new TreasuryError('العامل غير موجود');
  if (!ALLOWED_TYPES.includes(file.type)) throw new TreasuryError('الملف لازم يكون صورة (JPG / PNG) أو PDF');
  if (file.size > MAX_DOC_BYTES) throw new TreasuryError('حجم الملف أكبر من 5 ميجا');
  const doc: DocumentRecord = {
    id: nextId(documents),
    employeeId,
    kind,
    fileName: file.name,
    mimeType: file.type,
    size: file.size,
    url: file.dataUrl,
    uploadedAt: new Date().toISOString(),
  };
  documents.push(doc);
  return doc;
};

// ---------------------------------------------------------------------------- seed (links to treasury seed)

seedAdvances.forEach((a, i) => {
  advances.push({
    id: i + 1,
    employeeId: a.employeeId,
    amount: a.amount,
    installment: round2(Math.ceil((a.amount / a.installments) * 100) / 100),
    accountId: 1,
    date: a.date,
    note: null,
  });
});

seedSalaryPayments.forEach((sp, i) => {
  const e = employees.find((x) => x.id === sp.employeeId)!;
  const label = periodLabel(e.payType, sp.periodStart, sp.periodEnd);
  payslips.push({
    id: i + 1,
    number: `PAY-${dayjs(sp.date).year()}-${String(i + 1).padStart(4, '0')}`,
    employeeId: e.id,
    payType: e.payType,
    periodStart: sp.periodStart,
    periodEnd: sp.periodEnd,
    periodLabel: label,
    days: null,
    baseAmount: sp.amount,
    lines: [],
    additions: 0,
    deductions: 0,
    advanceDeduction: 0,
    net: sp.amount,
    accountId: 1,
    date: sp.date,
    note: null,
    createdBy: CURRENT_USER,
  });
  // Give the seeded cash movement the same label a real payslip would produce.
  const m = cashMovements.find((x) => x.sourceType === 'payslip' && x.sourceId === i + 1);
  if (m) m.description = `مرتب ${e.name} — ${label}`;
});
