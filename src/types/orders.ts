/**
 * Customer orders (الأوردرات) — the sales side: what the customer asked for and what he pays.
 * Prices live here only; production orders carry none.
 */
import type { Department, ID, OrderStatus, OrderSummary } from './domain';
import type { ProductionStatus, ProductionType } from './production';

export interface OrderLine {
  id: ID;
  /** Free text, exactly like the paper book: "500 شهادة تقدير 4 لون كوشيه 300 جم". */
  description: string;
  department: Department;
  quantity: number | null;
  amount: number;
}

export interface OrderPayment {
  id: ID;
  date: string;
  amount: number;
  description: string;
  reference: string | null;
}

export interface OrderHistoryEntry {
  status: OrderStatus | 'edited';
  at: string;
  by: string;
  note: string | null;
}

export interface LinkedProductionOrder {
  id: ID;
  number: string;
  type: ProductionType;
  status: ProductionStatus;
  jobName: string;
}

export interface Order extends OrderSummary {
  customerPhone: string;
  date: string;
  lines: OrderLine[];
  subtotal: number;
  discount: number;
  /** 0 or 14 (%). */
  taxRate: number;
  taxAmount: number;
  /** Separate gap-free sequence, assigned only to tax invoices. */
  taxInvoiceNumber: string | null;
  notes: string | null;
  cancelReason: string | null;
  payments: OrderPayment[];
  /** Customer balance from everything except this order — the "حساب قديم" box. */
  previousBalance: number;
  /** previousBalance + this order's remaining. */
  totalDue: number;
  history: OrderHistoryEntry[];
  productionOrders: LinkedProductionOrder[];
  createdBy: string;
}

export interface OrderLineInput {
  description: string;
  department: Department;
  quantity: number | null;
  amount: number;
}

export interface OrderInput {
  customerId: ID;
  date: string;
  dueDate: string | null;
  lines: OrderLineInput[];
  discount: number;
  isTaxInvoice: boolean;
  notes: string | null;
}

export interface CreateOrderInput extends OrderInput {
  /** Deposit (عربون) collected now. */
  deposit: { amount: number; accountId: ID; reference: string | null } | null;
}

export interface ShopProfile {
  name: string;
  tagline: string;
  address: string;
  phones: string[];
  whatsapp: string;
  /** Printed at the bottom of every receipt. */
  receiptTerms: string[];
}

export interface OrderSettings {
  nextNumber: number;
  numberWidth: number;
  nextTaxNumber: number;
  taxRate: number;
  shop: ShopProfile;
}
