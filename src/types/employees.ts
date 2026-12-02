/**
 * Employees, advances and payslips.
 * Advances are a receivable (the employee owes it back) — never an expense.
 * A payslip's NET is the only amount that leaves the cash box as "salary".
 */
import type { ID } from './domain';

export type PayType = 'monthly' | 'weekly' | 'daily';

export type DocumentKind = 'national_id_front' | 'national_id_back' | 'insurance' | 'other';

export interface EmployeeDocument {
  id: ID;
  employeeId: ID;
  kind: DocumentKind;
  fileName: string;
  mimeType: string;
  size: number;
  /** Mock: data URL. Laravel: short-lived signed URL to a private disk. */
  url: string;
  uploadedAt: string;
}

export interface Employee {
  id: ID;
  name: string;
  phone: string | null;
  jobTitle: string;
  nationalId: string | null;
  address: string | null;
  payType: PayType;
  /** Per month / per week / per day depending on payType. */
  rate: number;
  hireDate: string;
  isInsured: boolean;
  insuranceNumber: string | null;
  notes: string | null;
  isActive: boolean;
  /** Outstanding advances still owed by the employee. */
  advancesBalance: number;
  lastPaidPeriod: string | null;
  documentsCount: number;
  createdAt: string;
}

export interface EmployeeInput {
  name: string;
  phone: string | null;
  jobTitle: string;
  nationalId: string | null;
  address: string | null;
  payType: PayType;
  rate: number;
  hireDate: string;
  isInsured: boolean;
  insuranceNumber: string | null;
  notes: string | null;
}

export interface Advance {
  id: ID;
  employeeId: ID;
  amount: number;
  /** Suggested deduction per payslip. Equal to amount for a one-shot advance. */
  installment: number;
  deducted: number;
  remaining: number;
  date: string;
  accountName: string;
  note: string | null;
}

export interface AdvanceInput {
  employeeId: ID;
  accountId: ID;
  amount: number;
  /** 1 = deduct all from the next payslip. */
  installments: number;
  date: string;
  note: string | null;
}

export type PayslipLineType = 'bonus' | 'incentive' | 'overtime' | 'deduction' | 'absence' | 'penalty';

export const ADDITION_TYPES: PayslipLineType[] = ['bonus', 'incentive', 'overtime'];

export interface PayslipLine {
  type: PayslipLineType;
  description: string | null;
  amount: number;
}

export interface Payslip {
  id: ID;
  number: string;
  employeeId: ID;
  employeeName: string;
  payType: PayType;
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  /** daily workers only */
  days: number | null;
  baseAmount: number;
  lines: PayslipLine[];
  additions: number;
  deductions: number;
  advanceDeduction: number;
  net: number;
  accountName: string;
  date: string;
  note: string | null;
  createdBy: string;
}

export interface PayslipInput {
  employeeId: ID;
  periodStart: string;
  periodEnd: string;
  days: number | null;
  baseAmount: number;
  lines: PayslipLine[];
  advanceDeduction: number;
  accountId: ID;
  date: string;
  note: string | null;
}
