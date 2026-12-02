/**
 * Production orders endpoints (mock). Business rules live in mock/productionDb.
 */
import type { ID } from '../types/domain';
import type {
  CompleteInput,
  FinishingOperation,
  Machine,
  MaterialInput,
  ProductionOrder,
  ProductionOrderInput,
  ProductionSettings,
  ProductionStatus,
  ProductionType,
} from '../types/production';
import { api, type ApiError } from './api';
import { nextId } from './mock/db';
import * as pd from './mock/productionDb';

const wait = () => new Promise((r) => setTimeout(r, 350));
const run = async <T,>(fn: () => T): Promise<{ data: T } | { error: ApiError }> => {
  await wait();
  try {
    // Copy so RTK Query's freezing never reaches the mutable mock records.
    return { data: structuredClone(fn()) };
  } catch (e) {
    if (e instanceof pd.ProductionError) return { error: { status: 422, message: e.message, fieldErrors: e.fieldErrors } };
    console.error('[mock api] unexpected error', e);
    return { error: { status: 500, message: 'حصلت مشكلة غير متوقعة' } };
  }
};

type RemoveResult = 'deleted' | 'deactivated' | 'activated';

/** Shared delete-if-unused-else-deactivate rule for machines and operations. */
const removeOrToggle = <T extends { id: number; isActive: boolean }>(list: T[], id: number, usage: (id: number) => number): RemoveResult => {
  const idx = list.findIndex((x) => x.id === id);
  if (idx < 0) throw new pd.ProductionError('غير موجود');
  const row = list[idx];
  if (!row.isActive) {
    row.isActive = true;
    return 'activated';
  }
  if (usage(id) > 0) {
    row.isActive = false;
    return 'deactivated';
  }
  list.splice(idx, 1);
  return 'deleted';
};

const STOCK_TAGS = ['Production', 'InvItem', 'InvMovement', 'InvRoll'] as const;

export const productionApi = api
  .enhanceEndpoints({ addTagTypes: ['Production', 'ProductionSettings', 'InvItem', 'InvMovement', 'InvRoll'] })
  .injectEndpoints({
    endpoints: (build) => ({
      // ---------------------------------------------------------------- settings
      getProductionSettings: build.query<ProductionSettings, void>({
        queryFn: () => run(() => ({ ...pd.settings })),
        providesTags: ['ProductionSettings'],
      }),
      saveProductionSettings: build.mutation<void, { nextNumber: number }>({
        queryFn: ({ nextNumber }) =>
          run(() => {
            if (!Number.isInteger(nextNumber) || nextNumber < 1) throw new pd.ProductionError('اكتب رقم صحيح', { nextNumber: 'اكتب رقم صحيح' });
            const taken = pd.orders.some((o) => Number(o.number) >= nextNumber);
            if (taken) throw new pd.ProductionError('فيه أوامر برقم أكبر من أو يساوي الرقم ده — اختار رقم أكبر', { nextNumber: 'الرقم مستخدم' });
            pd.settings.nextNumber = nextNumber;
            pd.settings.numberWidth = Math.max(pd.settings.numberWidth, String(nextNumber).length);
          }),
        invalidatesTags: ['ProductionSettings'],
      }),
      getMachines: build.query<Machine[], void>({
        queryFn: () => run(() => pd.machines.map((m) => ({ ...m, usageCount: pd.machineUsage(m.id) }))),
        providesTags: ['ProductionSettings'],
      }),
      saveMachine: build.mutation<void, { id?: ID; name: string; type: ProductionType }>({
        queryFn: ({ id, name, type }) =>
          run(() => {
            const n = name.trim();
            if (n.length < 2) throw new pd.ProductionError('اكتب اسم الماكينة', { name: 'اكتب الاسم' });
            if (pd.machines.some((m) => m.id !== id && m.name === n)) throw new pd.ProductionError('الماكينة موجودة', { name: 'موجودة' });
            if (id) {
              const m = pd.machines.find((x) => x.id === id);
              if (!m) throw new pd.ProductionError('غير موجودة');
              m.name = n;
            } else pd.machines.push({ id: nextId(pd.machines), name: n, type, isActive: true });
          }),
        invalidatesTags: ['ProductionSettings', 'Production'],
      }),
      removeMachine: build.mutation<RemoveResult, ID>({
        queryFn: (id) => run(() => removeOrToggle(pd.machines, id, pd.machineUsage)),
        invalidatesTags: ['ProductionSettings'],
      }),
      getOperations: build.query<FinishingOperation[], void>({
        queryFn: () => run(() => pd.operations.map((o) => ({ ...o, usageCount: pd.operationUsage(o.id) }))),
        providesTags: ['ProductionSettings'],
      }),
      saveOperation: build.mutation<void, { id?: ID; name: string; type: ProductionType }>({
        queryFn: ({ id, name, type }) =>
          run(() => {
            const n = name.trim();
            if (n.length < 2) throw new pd.ProductionError('اكتب اسم العملية', { name: 'اكتب الاسم' });
            if (pd.operations.some((o) => o.id !== id && o.type === type && o.name === n)) throw new pd.ProductionError('العملية موجودة', { name: 'موجودة' });
            if (id) {
              const o = pd.operations.find((x) => x.id === id);
              if (!o) throw new pd.ProductionError('غير موجودة');
              o.name = n;
            } else pd.operations.push({ id: nextId(pd.operations), name: n, type, isActive: true });
          }),
        invalidatesTags: ['ProductionSettings'],
      }),
      removeOperation: build.mutation<RemoveResult, ID>({
        queryFn: (id) => run(() => removeOrToggle(pd.operations, id, pd.operationUsage)),
        invalidatesTags: ['ProductionSettings'],
      }),

      // ---------------------------------------------------------------- orders
      getProductionOrders: build.query<ProductionOrder[], void>({
        queryFn: () => run(() => [...pd.orders].sort((a, b) => b.id - a.id).map(pd.toOrder)),
        providesTags: ['Production'],
      }),
      getProductionOrder: build.query<ProductionOrder, ID>({
        queryFn: (id) =>
          run(() => {
            const o = pd.orders.find((x) => x.id === id);
            if (!o) throw new pd.ProductionError('الأمر غير موجود');
            return pd.toOrder(o);
          }).then((r) => ('error' in r ? { error: { ...r.error, status: 404 } } : r)),
        providesTags: ['Production'],
      }),
      createProductionOrder: build.mutation<ProductionOrder, ProductionOrderInput>({
        queryFn: (input) => run(() => pd.toOrder(pd.createOrder(input))),
        invalidatesTags: [...STOCK_TAGS, 'ProductionSettings'],
      }),
      setProductionStatus: build.mutation<void, { id: ID; status: ProductionStatus }>({
        queryFn: ({ id, status }) => run(() => pd.setStatus(id, status)),
        // Optimistic update so the floor manager sees the card move instantly.
        async onQueryStarted({ id, status }, { dispatch, queryFulfilled }) {
          const patch = dispatch(
            productionApi.util.updateQueryData('getProductionOrders', undefined, (draft) => {
              const o = draft.find((x) => x.id === id);
              if (o) o.status = status;
            }),
          );
          try {
            await queryFulfilled;
          } catch {
            patch.undo();
          }
        },
        invalidatesTags: ['Production'],
      }),
      addProductionMaterial: build.mutation<void, { id: ID; material: MaterialInput }>({
        queryFn: ({ id, material }) => run(() => pd.addMaterial(id, material)),
        invalidatesTags: [...STOCK_TAGS],
      }),
      completeProductionOrder: build.mutation<void, CompleteInput>({
        queryFn: (input) => run(() => pd.completeOrder(input)),
        invalidatesTags: [...STOCK_TAGS],
      }),
      cancelProductionOrder: build.mutation<void, { id: ID; reason: string }>({
        queryFn: ({ id, reason }) => run(() => pd.cancelOrder(id, reason)),
        invalidatesTags: [...STOCK_TAGS],
      }),
    }),
  });

export const {
  useGetProductionSettingsQuery,
  useSaveProductionSettingsMutation,
  useGetMachinesQuery,
  useSaveMachineMutation,
  useRemoveMachineMutation,
  useGetOperationsQuery,
  useSaveOperationMutation,
  useRemoveOperationMutation,
  useGetProductionOrdersQuery,
  useGetProductionOrderQuery,
  useCreateProductionOrderMutation,
  useSetProductionStatusMutation,
  useAddProductionMaterialMutation,
  useCompleteProductionOrderMutation,
  useCancelProductionOrderMutation,
} = productionApi;
