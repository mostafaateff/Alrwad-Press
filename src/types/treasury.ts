/**
 * Treasury: every amount entering or leaving a cash box / wallet / bank account.
 * Account balance = SUM(in) − SUM(out) of its movements (never stored).
 */
import type { ID } from './domain';

export type CashMovementKind =
  | 'opening'
  | 'customer_payment'
  | 'supplier_payment'
  | 'expense'
  | 'income'
  | 'salary'
  /** Money lent to an employee — NOT an expense; it is owed back. */
  | 'advance'
  | 'transfer_in'
  | 'transfer_out'
  /** Posted only when a closing difference is written off as shortage/overage. */
  | 'cash_difference';

export interface CashMovement {
  id: ID;
  accountId: ID;
  accountName: string;
  direction: 'in' | 'out';
  amount: number;
  kind: CashMovementKind;
  categoryId: ID | null;
  categoryName: string | null;
  employeeId: ID | null;
  employeeName: string | null;
  /** Shared by both legs of a transfer. */
  transferId: ID | null;
  description: string;
  date: string;
  createdBy: string;
  createdAt: string;
}

export type CashCategoryType = 'expense' | 'income';

export interface CashCategory {
  id: ID;
  name: string;
  type: CashCategoryType;
  isActive: boolean;
  /** System categories (bank fees) are used by the app itself and cannot be removed. */
  isSystem: boolean;
  usageCount: number;
}

export interface EmployeeOption {
  id: ID;
  name: string;
  jobTitle: string;
  isActive: boolean;
  /** What the employee still owes from advances. */
  advancesBalance: number;
}

export type ClosingStatus = 'matched' | 'pending' | 'resolved';

export interface DailyClosing {
  id: ID;
  accountId: ID;
  accountName: string;
  date: string;
  expectedBalance: number;
  actualBalance: number;
  /** actual − expected. Negative = shortage (عجز), positive = overage (زيادة). */
  difference: number;
  status: ClosingStatus;
  note: string | null;
  resolution: 'found' | 'written_off' | null;
  resolutionNote: string | null;
  closedBy: string;
  closedAt: string;
  resolvedAt: string | null;
}

export interface TreasuryAccount {
  id: ID;
  name: string;
  type: 'cash' | 'wallet' | 'bank';
  isActive: boolean;
  balance: number;
  todayIn: number;
  todayOut: number;
  /** Latest closing date, if any. */
  lastClosingDate: string | null;
  pendingDifferences: number;
}

// ---------------------------------------------------------------------------- inputs

export interface MovementsQuery {
  accountId: ID | null;
  from: string | null;
  to: string | null;
}

export interface CashEntryInput {
  type: CashCategoryType;
  accountId: ID;
  categoryId: ID;
  amount: number;
  date: string;
  description: string | null;
}

export interface TransferInput {
  fromAccountId: ID;
  toAccountId: ID;
  amount: number;
  fee: number;
  date: string;
  note: string | null;
}

export interface EmployeePaymentInput {
  kind: 'salary' | 'advance';
  employeeId: ID;
  accountId: ID;
  amount: number;
  date: string;
  /** salary only: YYYY-MM */
  month: string | null;
  note: string | null;
}

export interface ClosingInput {
  accountId: ID;
  date: string;
  actualBalance: number;
  note: string | null;
}

export interface ResolveClosingInput {
  closingId: ID;
  resolution: 'found' | 'written_off';
  note: string;
}

export interface AccountInput {
  name: string;
  type: 'cash' | 'wallet' | 'bank';
  openingBalance: number;
}

export interface CashCategoryInput {
  name: string;
  type: CashCategoryType;
}
