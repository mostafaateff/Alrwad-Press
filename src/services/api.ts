/**
 * Single RTK Query API slice for the whole app.
 *
 * Today every endpoint resolves from the in-memory mock DB through `queryFn`.
 * When the Laravel API is ready, replace `fakeBaseQuery()` with an Axios base query
 * and turn each `queryFn` into `query: ...` — the UI keeps calling the same generated
 * hooks, so no component has to change.
 */
import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react';
import dayjs from 'dayjs';
import type {
  Account,
  AdjustmentInput,
  CreateCustomerInput,
  Customer,
  CustomerInput,
  CustomerStatement,
  DashboardSummary,
  ID,
  OrderStatus,
  OrderSummary,
  PaymentInput,
} from '../types/domain';
import { ORDER_STATUS_FLOW } from '../types/domain';
import { isOverdue } from '../utils/format';
import * as db from './mock/db';
import { addCashMovement, todayTotals } from './mock/treasuryDb';
// Loaded eagerly so seeded purchases are reflected in stock and cash no matter which screen opens first.
import './mock/suppliersDb';
import './mock/payrollDb';
import './mock/productionDb';

const MOCK_LATENCY_MS = 400;
const wait = () => new Promise((resolve) => setTimeout(resolve, MOCK_LATENCY_MS));

/** Mirrors a Laravel error response: `{ message, errors: { field: [msg] } }`, flattened. */
export interface ApiError {
  status: number;
  message: string;
  fieldErrors?: Record<string, string>;
}

type Result<T> = { data: T } | { error: ApiError };

/**
 * RTK Query freezes whatever a queryFn returns. The mock DB mutates its records in place,
 * so every response must be a copy — otherwise a later write hits a frozen object.
 */
const ok = async <T,>(data: T): Promise<Result<T>> => {
  await wait();
  return { data: structuredClone(data) };
};

const fail = async (status: number, message: string, fieldErrors?: Record<string, string>): Promise<Result<never>> => {
  await wait();
  return { error: { status, message, fieldErrors } };
};

const normalizePhone = (phone: string) => phone.replace(/\D/g, '');

const findPhoneConflict = (phones: (string | null)[], exceptId?: ID) => {
  const wanted = phones.filter(Boolean).map((p) => normalizePhone(p!));
  return db.customerRecords.find(
    (c) =>
      c.id !== exceptId &&
      [c.phone, c.phone2].filter(Boolean).some((p) => wanted.includes(normalizePhone(p!))),
  );
};

export interface StatementQuery {
  customerId: ID;
  from: string | null;
  to: string | null;
}

/** Every write that touches money invalidates the same set of views. */
const MONEY_TAGS = ['Customer', 'Ledger', 'Order', 'Dashboard', 'Account', 'Treasury'] as const;

export const api = createApi({
  reducerPath: 'api',
  baseQuery: fakeBaseQuery<ApiError>(),
  // Treasury is declared here because customer payments move cash too.
  tagTypes: ['Customer', 'Ledger', 'Order', 'Dashboard', 'Account', 'Treasury'],
  endpoints: (build) => ({
    // ------------------------------------------------------------------ dashboard
    getDashboardSummary: build.query<DashboardSummary, void>({
      queryFn: () => {
        const customers = db.listCustomers();
        const active = db.orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled');
        const ordersByStatus = [...ORDER_STATUS_FLOW, 'cancelled' as OrderStatus].reduce(
          (acc, status) => ({ ...acc, [status]: db.orders.filter((o) => o.status === status).length }),
          {} as Record<OrderStatus, number>,
        );
        return ok<DashboardSummary>({
          todayCollections: todayTotals().collections,
          todayExpenses: todayTotals().expenses,
          totalReceivables: customers.reduce((sum, c) => sum + Math.max(c.balance, 0), 0),
          activeOrders: active.length,
          overdueOrders: active.filter((o) => isOverdue(o.dueDate, o.status)).length,
          readyForDelivery: db.orders.filter((o) => o.status === 'ready').length,
          accounts: db.accounts,
          ordersByStatus,
          recentOrders: db.orders.slice(0, 6),
          topDebtors: customers
            .filter((c) => c.balance > 0)
            .sort((a, b) => b.balance - a.balance)
            .slice(0, 5)
            .map(({ id, name, phone, balance }) => ({ id, name, phone, balance })),
        });
      },
      providesTags: ['Dashboard'],
    }),

    // ------------------------------------------------------------------ accounts
    getAccounts: build.query<Account[], void>({
      queryFn: () => ok(db.accounts.map((a) => ({ ...a }))),
      providesTags: ['Account'],
    }),

    // ------------------------------------------------------------------ customers
    getCustomers: build.query<Customer[], void>({
      queryFn: () => ok(db.listCustomers()),
      providesTags: ['Customer'],
    }),

    getCustomer: build.query<Customer, ID>({
      queryFn: (id) => {
        const rec = db.customerRecords.find((c) => c.id === id);
        return rec ? ok(db.toCustomer(rec)) : fail(404, 'العميل غير موجود');
      },
      providesTags: (_r, _e, id) => [{ type: 'Customer', id }],
    }),

    getCustomerOrders: build.query<OrderSummary[], ID>({
      queryFn: (customerId) => ok(db.orders.filter((o) => o.customerId === customerId)),
      providesTags: ['Order'],
    }),

    getCustomerStatement: build.query<CustomerStatement, StatementQuery>({
      queryFn: ({ customerId, from, to }) => {
        const all = db.ledger
          .filter((e) => e.customerId === customerId)
          .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);

        const before = from ? all.filter((e) => e.date < from) : [];
        const inRange = all.filter((e) => (!from || e.date >= from) && (!to || e.date <= to));

        const openingBalance = before.reduce((s, e) => s + e.debit - e.credit, 0);
        let running = openingBalance;
        const entries = inRange.map((e) => {
          running += e.debit - e.credit;
          return { ...e, balanceAfter: running };
        });

        return ok<CustomerStatement>({
          customerId,
          from,
          to,
          openingBalance,
          totalDebit: inRange.reduce((s, e) => s + e.debit, 0),
          totalCredit: inRange.reduce((s, e) => s + e.credit, 0),
          closingBalance: running,
          entries,
        });
      },
      providesTags: (_r, _e, { customerId }) => [{ type: 'Ledger', id: customerId }, 'Ledger'],
    }),

    createCustomer: build.mutation<Customer, CreateCustomerInput>({
      queryFn: (input) => {
        const conflict = findPhoneConflict([input.phone, input.phone2]);
        if (conflict) {
          return fail(422, 'رقم الموبايل مسجل لعميل تاني', {
            phone: `الرقم ده مسجل باسم: ${conflict.name}`,
          });
        }
        const { openingBalance, openingBalanceDirection, ...data } = input;
        const rec: db.CustomerRecord = {
          ...data,
          id: db.nextId(db.customerRecords),
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        db.customerRecords.unshift(rec);

        if (openingBalance > 0) {
          db.addLedgerEntry({
            customerId: rec.id,
            type: 'opening',
            date: dayjs().format('YYYY-MM-DD'),
            description: 'رصيد افتتاحي (منقول من السيستم القديم)',
            reference: null,
            debit: openingBalanceDirection === 'owes' ? openingBalance : 0,
            credit: openingBalanceDirection === 'credit' ? openingBalance : 0,
          });
        }
        return ok(db.toCustomer(rec));
      },
      invalidatesTags: ['Customer', 'Dashboard'],
    }),

    updateCustomer: build.mutation<Customer, { id: ID; data: CustomerInput }>({
      queryFn: ({ id, data }) => {
        const rec = db.customerRecords.find((c) => c.id === id);
        if (!rec) return fail(404, 'العميل غير موجود');
        const conflict = findPhoneConflict([data.phone, data.phone2], id);
        if (conflict) {
          return fail(422, 'رقم الموبايل مسجل لعميل تاني', {
            phone: `الرقم ده مسجل باسم: ${conflict.name}`,
          });
        }
        Object.assign(rec, data);
        // Keep denormalized names on orders in sync (the backend will join instead).
        db.orders.forEach((o) => {
          if (o.customerId === id) o.customerName = data.name;
        });
        return ok(db.toCustomer(rec));
      },
      invalidatesTags: (_r, _e, { id }) => ['Customer', { type: 'Customer', id }, 'Order', 'Dashboard'],
    }),

    setCustomerActive: build.mutation<Customer, { id: ID; isActive: boolean }>({
      queryFn: ({ id, isActive }) => {
        const rec = db.customerRecords.find((c) => c.id === id);
        if (!rec) return fail(404, 'العميل غير موجود');
        rec.isActive = isActive;
        return ok(db.toCustomer(rec));
      },
      invalidatesTags: (_r, _e, { id }) => ['Customer', { type: 'Customer', id }],
    }),

    // ------------------------------------------------------------------ money
    createPayment: build.mutation<void, PaymentInput>({
      queryFn: (input) => {
        if (input.amount <= 0) return fail(422, 'المبلغ لازم يكون أكبر من صفر', { amount: 'المبلغ لازم يكون أكبر من صفر' });
        const account = db.accounts.find((a) => a.id === input.accountId);
        if (!account) return fail(422, 'اختار الخزنة', { accountId: 'اختار الخزنة' });

        let order: OrderSummary | undefined;
        if (input.orderId) {
          order = db.orders.find((o) => o.id === input.orderId && o.customerId === input.customerId);
          if (!order) return fail(422, 'الأوردر غير موجود', { orderId: 'الأوردر غير موجود' });
          if (input.amount > order.remaining) {
            return fail(422, 'المبلغ أكبر من المتبقي على الأوردر', {
              amount: `المتبقي على الأوردر ${order.remaining} بس. الزيادة سجلها كدفعة تحت الحساب.`,
            });
          }
          order.paid += input.amount;
          order.remaining = Math.max(order.total - order.paid, 0);
        }

        const customerName = db.customerRecords.find((c) => c.id === input.customerId)?.name ?? '';
        addCashMovement({
          accountId: account.id,
          direction: 'in',
          amount: input.amount,
          kind: 'customer_payment',
          description: `تحصيل من ${customerName}${order ? ` — أوردر #${order.orderNumber}` : ''}`,
          date: input.paidAt,
          sourceType: 'customer_payment',
          sourceId: input.customerId,
        });

        db.addLedgerEntry({
          customerId: input.customerId,
          type: 'payment',
          date: input.paidAt,
          description: `${order ? `دفعة على أوردر #${order.orderNumber}` : 'دفعة تحت الحساب'} — ${account.name}${input.notes ? ` (${input.notes})` : ''}`,
          reference: input.reference || order?.orderNumber || null,
          debit: 0,
          credit: input.amount,
        });
        return ok(undefined);
      },
      invalidatesTags: [...MONEY_TAGS],
    }),

    createAdjustment: build.mutation<void, AdjustmentInput>({
      queryFn: (input) => {
        if (input.amount <= 0) return fail(422, 'المبلغ لازم يكون أكبر من صفر', { amount: 'المبلغ لازم يكون أكبر من صفر' });
        if (input.reason.trim().length < 3) return fail(422, 'اكتب سبب التسوية', { reason: 'اكتب سبب التسوية' });
        db.addLedgerEntry({
          customerId: input.customerId,
          type: 'adjustment',
          date: input.date,
          description: `تسوية: ${input.reason.trim()}`,
          reference: null,
          debit: input.direction === 'increase' ? input.amount : 0,
          credit: input.direction === 'decrease' ? input.amount : 0,
        });
        return ok(undefined);
      },
      invalidatesTags: ['Customer', 'Ledger', 'Dashboard'],
    }),

    // ------------------------------------------------------------------ orders
    getOrders: build.query<OrderSummary[], void>({
      queryFn: () => ok(db.orders),
      providesTags: ['Order'],
    }),
  }),
});

export const {
  useGetDashboardSummaryQuery,
  useGetAccountsQuery,
  useGetCustomersQuery,
  useGetCustomerQuery,
  useGetCustomerOrdersQuery,
  useGetCustomerStatementQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useSetCustomerActiveMutation,
  useCreatePaymentMutation,
  useCreateAdjustmentMutation,
  useGetOrdersQuery,
} = api;

/** Narrow an RTK Query error to our ApiError shape. */
export const toApiError = (error: unknown): ApiError => {
  if (error && typeof error === 'object' && 'message' in error && 'status' in error) {
    return error as ApiError;
  }
  return { status: 0, message: 'حصلت مشكلة غير متوقعة، حاول تاني' };
};
