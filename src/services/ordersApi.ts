/**
 * Customer orders endpoints (mock). Business rules live in mock/ordersDb.
 */
import type { ID, OrderStatus } from '../types/domain';
import type { CreateOrderInput, Order, OrderInput, OrderSettings } from '../types/orders';
import { api, type ApiError } from './api';
import { orders } from './mock/db';
import * as od from './mock/ordersDb';

const wait = () => new Promise((r) => setTimeout(r, 350));
const run = async <T,>(fn: () => T): Promise<{ data: T } | { error: ApiError }> => {
  await wait();
  try {
    // Copy so RTK Query's freezing never reaches the mutable mock records.
    return { data: structuredClone(fn()) };
  } catch (e) {
    if (e instanceof od.OrderError) return { error: { status: 422, message: e.message, fieldErrors: e.fieldErrors } };
    console.error('[mock api] unexpected error', e);
    return { error: { status: 500, message: 'حصلت مشكلة غير متوقعة' } };
  }
};

const MONEY = ['Order', 'Customer', 'Ledger', 'Dashboard', 'Account', 'Treasury'] as const;

export const ordersApi = api
  .enhanceEndpoints({ addTagTypes: ['OrderSettings', 'Production'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getOrderList: build.query<Order[], void>({
        queryFn: () => run(() => orders.map(od.toOrder).sort((a, b) => b.id - a.id)),
        providesTags: ['Order', 'Production'],
      }),
      getOrder: build.query<Order, ID>({
        queryFn: (id) =>
          run(() => {
            const o = orders.find((x) => x.id === id);
            if (!o) throw new od.OrderError('الأوردر غير موجود');
            return od.toOrder(o);
          }).then((r) => ('error' in r ? { error: { ...r.error, status: 404 } } : r)),
        providesTags: ['Order', 'Production'],
      }),
      createOrder: build.mutation<Order, CreateOrderInput>({
        queryFn: (input) => run(() => od.toOrder(od.createOrder(input))),
        invalidatesTags: [...MONEY, 'OrderSettings'],
      }),
      updateOrder: build.mutation<void, { id: ID; data: OrderInput }>({
        queryFn: ({ id, data }) => run(() => od.updateOrder(id, data)),
        invalidatesTags: [...MONEY, 'OrderSettings'],
      }),
      setOrderStatus: build.mutation<void, { id: ID; status: OrderStatus }>({
        queryFn: ({ id, status }) => run(() => od.setStatus(id, status)),
        invalidatesTags: ['Order', 'Dashboard'],
      }),
      cancelOrder: build.mutation<void, { id: ID; reason: string }>({
        queryFn: ({ id, reason }) => run(() => od.cancelOrder(id, reason)),
        invalidatesTags: [...MONEY],
      }),
      getOrderSettings: build.query<OrderSettings, void>({
        queryFn: () => run(() => od.settings),
        providesTags: ['OrderSettings'],
      }),
      saveOrderSettings: build.mutation<void, { nextNumber: number; shop: OrderSettings['shop'] }>({
        queryFn: ({ nextNumber, shop }) =>
          run(() => {
            if (!Number.isInteger(nextNumber) || nextNumber < 1) throw new od.OrderError('اكتب رقم صحيح', { nextNumber: 'اكتب رقم صحيح' });
            if (orders.some((o) => Number(o.orderNumber) >= nextNumber)) {
              throw new od.OrderError('فيه أوردرات برقم أكبر من أو يساوي الرقم ده', { nextNumber: 'الرقم مستخدم' });
            }
            if (shop.name.trim().length < 2) throw new od.OrderError('اكتب اسم المطبعة', { 'shop.name': 'اكتب الاسم' });
            od.settings.nextNumber = nextNumber;
            od.settings.numberWidth = Math.max(od.settings.numberWidth, String(nextNumber).length);
            od.settings.shop = {
              ...shop,
              phones: shop.phones.map((p) => p.trim()).filter(Boolean),
              receiptTerms: shop.receiptTerms.map((x) => x.trim()).filter(Boolean),
            };
          }),
        invalidatesTags: ['OrderSettings'],
      }),
    }),
  });

export const {
  useGetOrderListQuery,
  useGetOrderQuery,
  useCreateOrderMutation,
  useUpdateOrderMutation,
  useSetOrderStatusMutation,
  useCancelOrderMutation,
  useGetOrderSettingsQuery,
  useSaveOrderSettingsMutation,
} = ordersApi;
