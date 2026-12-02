/**
 * Suppliers & purchases endpoints (mock). Business rules live in mock/suppliersDb.
 */
import type { ID } from '../types/domain';
import type {
  CreateSupplierInput,
  Purchase,
  PurchaseInput,
  PurchaseReturnInput,
  Supplier,
  SupplierInput,
  SupplierPaymentInput,
  SupplierStatement,
} from '../types/suppliers';
import { api, type ApiError } from './api';
import * as sup from './mock/suppliersDb';

const wait = () => new Promise((r) => setTimeout(r, 350));

/** Runs a mock write and turns ValidationError into the Laravel-style error shape. */
const run = async <T,>(fn: () => T): Promise<{ data: T } | { error: ApiError }> => {
  await wait();
  try {
    // Copy so RTK Query's freezing never reaches the mutable mock records.
    return { data: structuredClone(fn()) };
  } catch (e) {
    if (e instanceof sup.ValidationError) return { error: { status: 422, message: e.message, fieldErrors: e.fieldErrors } };
    console.error('[mock api] unexpected error', e);
    return { error: { status: 500, message: 'حصلت مشكلة غير متوقعة' } };
  }
};

const normalizePhone = (p: string) => p.replace(/\D/g, '');
const assertUniquePhone = (phones: (string | null)[], exceptId?: ID) => {
  const wanted = phones.filter(Boolean).map((p) => normalizePhone(p!));
  const conflict = sup.suppliers.find(
    (s) => s.id !== exceptId && [s.phone, s.phone2].filter(Boolean).some((p) => wanted.includes(normalizePhone(p!))),
  );
  if (conflict) throw new sup.ValidationError('رقم الموبايل مسجل لمورد تاني', { phone: `الرقم ده مسجل باسم: ${conflict.name}` });
};

export interface SupplierStatementQuery {
  supplierId: ID;
  from: string | null;
  to: string | null;
}

const MONEY_AND_STOCK = ['Supplier', 'SupplierLedger', 'Purchase', 'Account', 'Dashboard', 'InvItem', 'InvMovement', 'InvRoll', 'Treasury'] as const;

export const suppliersApi = api
  .enhanceEndpoints({ addTagTypes: ['Supplier', 'SupplierLedger', 'Purchase', 'InvItem', 'InvMovement', 'InvRoll'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getSuppliers: build.query<Supplier[], void>({
        queryFn: () => run(() => sup.suppliers.map(sup.toSupplier)),
        providesTags: ['Supplier'],
      }),
      getSupplier: build.query<Supplier, ID>({
        queryFn: (id) =>
          run(() => {
            const s = sup.suppliers.find((x) => x.id === id);
            if (!s) throw new sup.ValidationError('المورد غير موجود');
            return sup.toSupplier(s);
          }).then((r) => ('error' in r ? { error: { ...r.error, status: 404 } } : r)),
        providesTags: ['Supplier'],
      }),
      createSupplier: build.mutation<Supplier, CreateSupplierInput>({
        queryFn: ({ openingBalance, openingBalanceDirection, ...data }) =>
          run(() => {
            assertUniquePhone([data.phone, data.phone2]);
            return sup.toSupplier(sup.createSupplier(data, openingBalance, openingBalanceDirection));
          }),
        invalidatesTags: ['Supplier', 'SupplierLedger'],
      }),
      updateSupplier: build.mutation<Supplier, { id: ID; data: SupplierInput }>({
        queryFn: ({ id, data }) =>
          run(() => {
            const s = sup.suppliers.find((x) => x.id === id);
            if (!s) throw new sup.ValidationError('المورد غير موجود');
            assertUniquePhone([data.phone, data.phone2], id);
            Object.assign(s, data);
            return sup.toSupplier(s);
          }),
        invalidatesTags: ['Supplier', 'Purchase'],
      }),
      setSupplierActive: build.mutation<void, { id: ID; isActive: boolean }>({
        queryFn: ({ id, isActive }) =>
          run(() => {
            const s = sup.suppliers.find((x) => x.id === id);
            if (!s) throw new sup.ValidationError('المورد غير موجود');
            s.isActive = isActive;
          }),
        invalidatesTags: ['Supplier'],
      }),
      getSupplierStatement: build.query<SupplierStatement, SupplierStatementQuery>({
        queryFn: ({ supplierId, from, to }) =>
          run(() => {
            const all = sup.supplierLedger
              .filter((e) => e.supplierId === supplierId)
              .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
            const before = from ? all.filter((e) => e.date < from) : [];
            const inRange = all.filter((e) => (!from || e.date >= from) && (!to || e.date <= to));
            const openingBalance = before.reduce((s, e) => s + e.credit - e.debit, 0);
            let running = openingBalance;
            const entries = inRange.map((e) => {
              running = Math.round((running + e.credit - e.debit) * 100) / 100;
              return { ...e, balanceAfter: running };
            });
            return {
              supplierId,
              from,
              to,
              openingBalance,
              totalDebit: inRange.reduce((s, e) => s + e.debit, 0),
              totalCredit: inRange.reduce((s, e) => s + e.credit, 0),
              closingBalance: running,
              entries,
            };
          }),
        providesTags: ['SupplierLedger'],
      }),
      getPurchases: build.query<Purchase[], { supplierId?: ID } | void>({
        queryFn: (arg) =>
          run(() =>
            sup.purchases
              .filter((p) => !arg?.supplierId || p.supplierId === arg.supplierId)
              .map(sup.toPurchase)
              .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id),
          ),
        providesTags: ['Purchase'],
      }),
      getPurchase: build.query<Purchase, ID>({
        queryFn: (id) =>
          run(() => {
            const p = sup.purchases.find((x) => x.id === id);
            if (!p) throw new sup.ValidationError('الفاتورة غير موجودة');
            return sup.toPurchase(p);
          }).then((r) => ('error' in r ? { error: { ...r.error, status: 404 } } : r)),
        providesTags: ['Purchase'],
      }),
      createPurchase: build.mutation<Purchase, PurchaseInput>({
        queryFn: (input) => run(() => sup.toPurchase(sup.createPurchase(input))),
        invalidatesTags: [...MONEY_AND_STOCK],
      }),
      createSupplierPayment: build.mutation<void, SupplierPaymentInput>({
        queryFn: (input) => run(() => void sup.recordPayment(input)),
        invalidatesTags: [...MONEY_AND_STOCK],
      }),
      createPurchaseReturn: build.mutation<{ number: string; total: number }, PurchaseReturnInput>({
        queryFn: (input) =>
          run(() => {
            const r = sup.createReturn(input);
            return { number: r.number, total: r.total };
          }),
        invalidatesTags: [...MONEY_AND_STOCK],
      }),
    }),
  });

export const {
  useGetSuppliersQuery,
  useGetSupplierQuery,
  useCreateSupplierMutation,
  useUpdateSupplierMutation,
  useSetSupplierActiveMutation,
  useGetSupplierStatementQuery,
  useGetPurchasesQuery,
  useGetPurchaseQuery,
  useCreatePurchaseMutation,
  useCreateSupplierPaymentMutation,
  useCreatePurchaseReturnMutation,
} = suppliersApi;
