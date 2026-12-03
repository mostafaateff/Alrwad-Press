/**
 * In-memory mock database used until the Laravel API is ready.
 * All names and phone numbers are fictional.
 *
 * It follows the same rules the backend will enforce:
 * - customer balance is never stored, it is computed from the ledger
 * - ledger entries are append-only (corrections are new entries)
 */
import dayjs from 'dayjs';
import type { Order } from '../../types/orders';
import type {
  Account,
  Customer,
  Department,
  LedgerEntry,
  OrderStatus,
  OrderSummary,
} from '../../types/domain';

const daysAgo = (n: number) => dayjs().subtract(n, 'day');
const daysFromNow = (n: number) => dayjs().add(n, 'day').format('YYYY-MM-DD');

export const CURRENT_USER = 'مصطفى';

export type CustomerRecord = Omit<Customer, 'balance' | 'ordersCount' | 'lastActivityAt'>;
export type LedgerRecord = Omit<LedgerEntry, 'balanceAfter'>;

const record = (
  id: number,
  name: string,
  phone: string,
  type: CustomerRecord['type'],
  createdDaysAgo: number,
  extra: Partial<CustomerRecord> = {},
): CustomerRecord => ({
  id,
  name,
  phone,
  phone2: null,
  type,
  taxNumber: null,
  address: null,
  notes: null,
  creditLimit: null,
  isActive: true,
  createdAt: daysAgo(createdDaysAgo).toISOString(),
  ...extra,
});

export const customerRecords: CustomerRecord[] = [
  record(1, 'مكتب النور للدعاية والإعلان', '01001234567', 'company', 400, { taxNumber: '512-334-901', creditLimit: 25000, address: 'شارع الجمهورية' }),
  record(2, 'أحمد عبد الرحمن', '01112345678', 'individual', 200),
  record(3, 'مدرسة المستقبل الخاصة', '01223456789', 'company', 350, { taxNumber: '298-112-450', notes: 'بيطلبوا فاتورة ضريبية دايماً', creditLimit: 30000 }),
  record(4, 'محمود سامي', '01534567890', 'individual', 90),
  record(5, 'صيدلية الشفاء', '01045678901', 'company', 300),
  record(6, 'شركة الأمل للمقاولات', '01156789012', 'company', 500, { taxNumber: '611-220-387', phone2: '01099887766' }),
  record(7, 'كريم فتحي', '01267890123', 'individual', 40),
  record(8, 'مطعم بيت الكرم', '01078901234', 'company', 260),
  record(9, 'سارة إبراهيم', '01189012345', 'individual', 30),
  record(10, 'معرض الفرسان للسيارات', '01290123456', 'company', 180, { taxNumber: '734-559-012' }),
  record(11, 'حضانة براعم', '01011223344', 'company', 150, { isActive: false }),
  record(12, 'يوسف منصور', '01522334455', 'individual', 70),
];

export type OrderRecord = OrderSummary &
  Pick<Order, 'date' | 'lines' | 'subtotal' | 'discount' | 'taxRate' | 'taxAmount' | 'taxInvoiceNumber' | 'notes' | 'cancelReason' | 'history' | 'createdBy'>;

/** Paper book reached 011878 — seeded orders end there. */
export const orderNumberFor = (id: number) => String(id - 1250 + 11878).padStart(6, '0');

const round2 = (n: number) => Math.round(n * 100) / 100;

const order = (
  id: number,
  customerId: number,
  lines: [string, Department, number | null, number][],
  status: OrderStatus,
  paid: number,
  dueInDays: number | null,
  createdDaysAgo: number,
  taxInvoiceNumber: string | null = null,
): OrderRecord => {
  const subtotal = lines.reduce((s, l) => s + l[3], 0);
  const taxRate = taxInvoiceNumber ? 14 : 0;
  const taxAmount = round2((subtotal * taxRate) / 100);
  const total = round2(subtotal + taxAmount);
  const created = daysAgo(createdDaysAgo);
  return {
    id,
    orderNumber: orderNumberFor(id),
    customerId,
    customerName: customerRecords.find((c) => c.id === customerId)?.name ?? '—',
    departments: [...new Set(lines.map((l) => l[1]))],
    status,
    dueDate: dueInDays === null ? null : daysFromNow(dueInDays),
    total,
    paid,
    remaining: Math.max(round2(total - paid), 0),
    isTaxInvoice: Boolean(taxInvoiceNumber),
    createdAt: created.toISOString(),
    date: created.format('YYYY-MM-DD'),
    lines: lines.map(([description, department, quantity, amount], i) => ({ id: i + 1, description, department, quantity, amount })),
    subtotal,
    discount: 0,
    taxRate,
    taxAmount,
    taxInvoiceNumber,
    notes: null,
    cancelReason: null,
    history: [{ status: 'received', at: created.toISOString(), by: CURRENT_USER, note: null }],
    createdBy: CURRENT_USER,
  };
};

export const orders: OrderRecord[] = [
  order(1250, 3, [['500 شهادة تقدير رياضيات 4 لون — كوشيه مط 300 جم سليم', 'offset', 500, 10877.19]], 'printing', 6000, 2, 3, 'TAX-2026-0021'),
  order(1249, 1, [['بانر فليكس 3×2 م بالعيون', 'banner', 1, 3200]], 'ready', 1500, 0, 2),
  order(1248, 8, [['2000 فلاير 4 لون وش وضهر 15×21 كوشيه 150 جم', 'offset', 2000, 5850], ['رول أب 85×200 بالاستاند', 'banner', 1, 2000]], 'proof', 4000, 4, 1),
  order(1247, 2, [['150 نسخة مذكرات A4 أبيض وأسود + تدبيس', 'photocopy', 150, 450]], 'delivered', 450, null, 3),
  order(1246, 6, [['بانر واجهة باك ليت 6×3 م', 'banner', 1, 13684.21]], 'finishing', 5000, -1, 6, 'TAX-2026-0020'),
  order(1245, 10, [['1000 كارت شخصي 4 لون سلوفان مط', 'offset', 1000, 5400]], 'designing', 2500, 5, 1),
  order(1244, 12, [['بانر فليكس 2×1 م', 'banner', 1, 2100]], 'received', 1000, 3, 0),
  order(1243, 5, [['5000 فاتورة كربونية 3 نسخ نمرة', 'offset', 5000, 3900]], 'approved', 2000, 2, 2),
  order(1242, 4, [['تصوير 200 ورقة A4', 'photocopy', 200, 250], ['500 كارت دعوة 2 لون', 'offset', 500, 1000]], 'ready', 0, -2, 7),
  order(1241, 11, [['بانر حفلة آخر السنة 4×1 م', 'banner', 1, 2700]], 'delivered', 2700, null, 9),
];

export const accounts: Account[] = [
  { id: 1, name: 'الخزنة الرئيسية', type: 'cash', isActive: true, balance: 23850 },
  { id: 2, name: 'فودافون كاش', type: 'wallet', isActive: true, balance: 6420 },
  { id: 3, name: 'InstaPay', type: 'wallet', isActive: true, balance: 11300 },
  { id: 4, name: 'البنك الأهلي', type: 'bank', isActive: true, balance: 87500 },
];

// ---------------------------------------------------------------------------
// Ledger seed: produce realistic statements that end at the target balances.
// ---------------------------------------------------------------------------

export const ledger: LedgerRecord[] = [];
let ledgerSeq = 1;

export const addLedgerEntry = (entry: Omit<LedgerRecord, 'id' | 'createdAt' | 'createdBy'>): LedgerRecord => {
  const row: LedgerRecord = {
    ...entry,
    id: ledgerSeq++,
    createdBy: CURRENT_USER,
    createdAt: new Date().toISOString(),
  };
  ledger.push(row);
  return row;
};

const targetBalances: Record<number, number> = {
  1: 18450, 2: 0, 3: 32700, 4: 1250, 5: 0, 6: 54200,
  7: -300, 8: 4800, 9: 0, 10: 9650, 11: 0, 12: 2100,
};

customerRecords.forEach((customer) => {
  const customerOrders = orders.filter((o) => o.customerId === customer.id);
  const ordersNet = customerOrders.reduce((sum, o) => sum + o.total - o.paid, 0);
  let opening = targetBalances[customer.id] - ordersNet;

  // Larger accounts get one historical payment so their statement is not a single line.
  const historicalPayment = opening > 3000 ? Math.round((opening * 0.3) / 50) * 50 : 0;
  opening += historicalPayment;

  const createdAt = dayjs(customer.createdAt);
  if (opening !== 0) {
    addLedgerEntry({
      customerId: customer.id,
      type: 'opening',
      date: createdAt.format('YYYY-MM-DD'),
      description: 'رصيد افتتاحي (منقول من السيستم القديم)',
      reference: null,
      debit: opening > 0 ? opening : 0,
      credit: opening < 0 ? -opening : 0,
    });
  }
  if (historicalPayment) {
    addLedgerEntry({
      customerId: customer.id,
      type: 'payment',
      date: daysAgo(14).format('YYYY-MM-DD'),
      description: 'دفعة تحت الحساب — الخزنة الرئيسية',
      reference: null,
      debit: 0,
      credit: historicalPayment,
    });
  }
  customerOrders
    .slice()
    .reverse()
    .forEach((o) => {
      const date = dayjs(o.createdAt).format('YYYY-MM-DD');
      addLedgerEntry({
        customerId: customer.id,
        type: 'order',
        date,
        description: `أوردر #${o.orderNumber}`,
        reference: o.orderNumber,
        orderId: o.id,
        debit: o.total,
        credit: 0,
      });
      if (o.paid > 0) {
        addLedgerEntry({
          customerId: customer.id,
          type: 'payment',
          date,
          description: `عربون أوردر #${o.orderNumber} — الخزنة الرئيسية`,
          reference: o.orderNumber,
          orderId: o.id,
          debit: 0,
          credit: o.paid,
        });
      }
    });
});

// ---------------------------------------------------------------------------
// Read helpers (what Laravel will compute with SQL aggregates).
// ---------------------------------------------------------------------------

export const customerBalance = (customerId: number): number =>
  ledger.filter((e) => e.customerId === customerId).reduce((sum, e) => sum + e.debit - e.credit, 0);

export const toCustomer = (rec: CustomerRecord): Customer => {
  const entries = ledger.filter((e) => e.customerId === rec.id);
  const lastActivity = entries.reduce<string | null>(
    (latest, e) => (!latest || e.date > latest ? e.date : latest),
    null,
  );
  return {
    ...rec,
    balance: customerBalance(rec.id),
    ordersCount: orders.filter((o) => o.customerId === rec.id).length,
    lastActivityAt: lastActivity,
  };
};

export const listCustomers = (): Customer[] => customerRecords.map(toCustomer);

export const nextId = (rows: { id: number }[]) => rows.reduce((max, r) => Math.max(max, r.id), 0) + 1;
