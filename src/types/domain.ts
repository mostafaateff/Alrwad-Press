/**
 * Domain types mirroring the agreed Phase 1 database schema.
 * The Laravel API must return these shapes (camelCase via API Resources).
 * Money values are numbers in EGP with 2 decimals; the backend stores DECIMAL(12,2).
 */

export type ID = number;

export type Department = 'offset' | 'banner' | 'photocopy';

export type OrderStatus =
  | 'received'
  | 'designing'
  | 'proof'
  | 'approved'
  | 'printing'
  | 'finishing'
  | 'ready'
  | 'delivered'
  | 'cancelled';

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'received',
  'designing',
  'proof',
  'approved',
  'printing',
  'finishing',
  'ready',
  'delivered',
];

export type CustomerType = 'individual' | 'company';

export interface Customer {
  id: ID;
  name: string;
  phone: string;
  phone2: string | null;
  type: CustomerType;
  taxNumber: string | null;
  address: string | null;
  notes: string | null;
  /** Optional max allowed debt. null = no limit. */
  creditLimit: number | null;
  /** Customers with ledger history are never deleted, only deactivated. */
  isActive: boolean;
  /** Computed by the backend from customer_ledger (debit - credit). Positive = customer owes us. */
  balance: number;
  ordersCount: number;
  lastActivityAt: string | null;
  createdAt: string;
}

export interface CustomerInput {
  name: string;
  phone: string;
  phone2: string | null;
  type: CustomerType;
  taxNumber: string | null;
  address: string | null;
  notes: string | null;
  creditLimit: number | null;
}

export type BalanceDirection = 'owes' | 'credit';

export interface CreateCustomerInput extends CustomerInput {
  /** Imported from the old system. Always >= 0; the sign comes from openingBalanceDirection. */
  openingBalance: number;
  openingBalanceDirection: BalanceDirection;
}

export type LedgerEntryType = 'opening' | 'order' | 'payment' | 'adjustment' | 'reversal';

export interface LedgerEntry {
  id: ID;
  customerId: ID;
  type: LedgerEntryType;
  /** Business date (YYYY-MM-DD), may differ from createdAt. */
  date: string;
  description: string;
  reference: string | null;
  /** Increases what the customer owes. */
  debit: number;
  /** Decreases what the customer owes. */
  credit: number;
  /** Set for order debits/credits and payments made against an order. */
  orderId?: ID | null;
  /** Running balance after this entry within the requested statement. */
  balanceAfter: number;
  createdBy: string;
  createdAt: string;
}

export interface CustomerStatement {
  customerId: ID;
  from: string | null;
  to: string | null;
  /** Balance of all entries before `from`. */
  openingBalance: number;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  entries: LedgerEntry[];
}

export interface PaymentInput {
  customerId: ID;
  /** null = payment on account, not tied to a specific order. */
  orderId: ID | null;
  accountId: ID;
  amount: number;
  paidAt: string;
  reference: string | null;
  notes: string | null;
}

export type AdjustmentDirection = 'decrease' | 'increase';

export interface AdjustmentInput {
  customerId: ID;
  direction: AdjustmentDirection;
  amount: number;
  date: string;
  reason: string;
}

export interface OrderSummary {
  id: ID;
  orderNumber: string;
  customerId: ID;
  customerName: string;
  departments: Department[];
  status: OrderStatus;
  dueDate: string | null;
  total: number;
  paid: number;
  remaining: number;
  isTaxInvoice: boolean;
  createdAt: string;
}

export type AccountType = 'cash' | 'wallet' | 'bank';

export interface Account {
  id: ID;
  name: string;
  type: AccountType;
  isActive: boolean;
  balance: number;
}

export interface DashboardSummary {
  todayCollections: number;
  todayExpenses: number;
  totalReceivables: number;
  activeOrders: number;
  overdueOrders: number;
  readyForDelivery: number;
  accounts: Account[];
  ordersByStatus: Record<OrderStatus, number>;
  recentOrders: OrderSummary[];
  topDebtors: Pick<Customer, 'id' | 'name' | 'phone' | 'balance'>[];
}
