/**
 * Suppliers & purchases.
 * Supplier balance is computed from the supplier ledger:
 *   credit = increases what WE owe the supplier (purchase invoice, opening balance owed)
 *   debit  = decreases it (payment, purchase return)
 * Positive balance = we owe the supplier. Negative = the supplier owes us (overpaid / returns).
 */
import type { ID } from './domain';
import type { TrackingMode } from './inventory';

export interface Supplier {
  id: ID;
  name: string;
  phone: string;
  phone2: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  balance: number;
  purchasesCount: number;
  lastActivityAt: string | null;
  createdAt: string;
}

export interface SupplierInput {
  name: string;
  phone: string;
  phone2: string | null;
  address: string | null;
  notes: string | null;
}

/** owes = we owe the supplier · credit = the supplier owes us */
export type SupplierBalanceDirection = 'owes' | 'credit';

export interface CreateSupplierInput extends SupplierInput {
  openingBalance: number;
  openingBalanceDirection: SupplierBalanceDirection;
}

export type SupplierLedgerType = 'opening' | 'purchase' | 'payment' | 'return' | 'adjustment';

export interface SupplierLedgerEntry {
  id: ID;
  supplierId: ID;
  type: SupplierLedgerType;
  date: string;
  description: string;
  reference: string | null;
  /** Decreases what we owe. */
  debit: number;
  /** Increases what we owe. */
  credit: number;
  balanceAfter: number;
  createdBy: string;
  createdAt: string;
}

export interface SupplierStatement {
  supplierId: ID;
  from: string | null;
  to: string | null;
  openingBalance: number;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  entries: SupplierLedgerEntry[];
}

// ---------------------------------------------------------------------------- purchases

export interface PurchaseLine {
  id: ID;
  itemId: ID;
  itemName: string;
  trackingMode: TrackingMode;
  /** quantity items: amount in `unitName` · roll items: number of rolls */
  quantity: number;
  unitId: ID | null;
  unitName: string;
  /** Base units per entered unit (quantity items) or roll length (roll items). */
  factor: number;
  /** roll items only */
  rollLength: number | null;
  /** Price per entered unit, or per roll. */
  unitPrice: number;
  lineTotal: number;
}

export interface Purchase {
  id: ID;
  number: string;
  supplierId: ID;
  supplierName: string;
  supplierInvoiceNo: string | null;
  date: string;
  lines: PurchaseLine[];
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  returned: number;
  /** total - paid - returned, never below 0 */
  remaining: number;
  notes: string | null;
  createdBy: string;
  createdAt: string;
}

export interface PurchaseLineInput {
  itemId: ID;
  /** quantity items */
  quantity: number;
  unitId: ID | null;
  /** roll items */
  rollLength: number | null;
  unitPrice: number;
}

export interface PurchaseInput {
  supplierId: ID;
  supplierInvoiceNo: string | null;
  date: string;
  lines: PurchaseLineInput[];
  discount: number;
  /** Paid at purchase time (deposit or full). 0 = on credit. */
  paidNow: number;
  accountId: ID | null;
  notes: string | null;
}

export interface SupplierPaymentInput {
  supplierId: ID;
  purchaseId: ID | null;
  accountId: ID;
  amount: number;
  date: string;
  reference: string | null;
  notes: string | null;
}

export interface PurchaseReturnLineInput {
  itemId: ID;
  /** quantity items */
  quantity: number;
  unitId: ID | null;
  /** roll items: the roll and length returned */
  rollId: ID | null;
  length: number | null;
  /** Value credited back, per entered unit / per meter. */
  unitPrice: number;
}

export interface PurchaseReturnInput {
  supplierId: ID;
  purchaseId: ID | null;
  date: string;
  reason: string;
  lines: PurchaseReturnLineInput[];
}
