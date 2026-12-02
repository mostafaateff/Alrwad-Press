/**
 * Inventory endpoints, injected into the shared API slice.
 * Same contract the Laravel API will expose; today they resolve from mock/inventoryDb.
 */
import dayjs from 'dayjs';
import type { ID } from '../types/domain';
import type {
  AddRollsInput,
  AttributeInput,
  CategoryInput,
  CloseRollInput,
  CreateItemInput,
  InventoryCategory,
  InventoryItem,
  IssueFromRollsInput,
  OptionInput,
  QuantityMovementInput,
  Roll,
  StockMovement,
  Unit,
  UnitInput,
  UpdateItemInput,
} from '../types/inventory';
import { api, type ApiError } from './api';
import { nextId } from './mock/db';
import * as inv from './mock/inventoryDb';

const wait = () => new Promise((r) => setTimeout(r, 350));
const ok = async <T,>(data: T) => {
  await wait();
  // Copy so RTK Query's freezing never reaches the mutable mock records.
  return { data: structuredClone(data) };
};
const fail = async (status: number, message: string, fieldErrors?: Record<string, string>) => {
  await wait();
  return { error: { status, message, fieldErrors } as ApiError };
};

const SETTINGS = ['InvSettings', 'InvItem'] as const;
const STOCK = ['InvItem', 'InvMovement', 'InvRoll'] as const;

const sameText = (a: string, b: string) => a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');

/** Rejects conversions that reference the base unit, duplicate units, or non-positive factors. */
const validateConversions = (baseUnitId: ID, conversions: { unitId: ID; factor: number }[]): string | null => {
  const ids = conversions.map((c) => c.unitId);
  if (ids.includes(baseUnitId)) return 'الوحدة الأساسية ما تتكررش في التحويلات';
  if (new Set(ids).size !== ids.length) return 'فيه وحدة متكررة في التحويلات';
  if (conversions.some((c) => !(c.factor > 0))) return 'معامل التحويل لازم يكون أكبر من صفر';
  return null;
};

export const inventoryApi = api.enhanceEndpoints({ addTagTypes: ['InvSettings', 'InvItem', 'InvMovement', 'InvRoll'] }).injectEndpoints({
  endpoints: (build) => ({
    // ================================================================ units
    getUnits: build.query<Unit[], void>({
      queryFn: () => ok(inv.units.map(inv.toUnit)),
      providesTags: ['InvSettings'],
    }),
    saveUnit: build.mutation<Unit, { id?: ID; data: UnitInput }>({
      queryFn: ({ id, data }) => {
        if (inv.units.some((u) => u.id !== id && sameText(u.name, data.name))) {
          return fail(422, 'الوحدة موجودة', { name: 'فيه وحدة بنفس الاسم' });
        }
        if (id) {
          const u = inv.units.find((x) => x.id === id);
          if (!u) return fail(404, 'الوحدة غير موجودة');
          // Changing decimals of a used base unit could make existing balances unrepresentable.
          if (u.decimals !== data.decimals && inv.unitUsage(id) > 0 && data.decimals < u.decimals) {
            return fail(422, 'ما ينفعش تقلل الكسور لوحدة مستخدمة', { decimals: 'الوحدة مستخدمة — تقدر تزوّد الكسور بس' });
          }
          Object.assign(u, { name: data.name.trim(), decimals: data.decimals });
          return ok(inv.toUnit(u));
        }
        const u = { id: nextId(inv.units), name: data.name.trim(), decimals: data.decimals, isActive: true };
        inv.units.push(u);
        return ok(inv.toUnit(u));
      },
      invalidatesTags: [...SETTINGS],
    }),
    removeUnit: build.mutation<'deleted' | 'deactivated' | 'activated', ID>({
      queryFn: (id) => {
        const idx = inv.units.findIndex((u) => u.id === id);
        if (idx < 0) return fail(404, 'الوحدة غير موجودة');
        const u = inv.units[idx];
        if (!u.isActive) {
          u.isActive = true;
          return ok('activated' as const);
        }
        if (inv.unitUsage(id) > 0) {
          u.isActive = false;
          return ok('deactivated' as const);
        }
        inv.units.splice(idx, 1);
        return ok('deleted' as const);
      },
      invalidatesTags: [...SETTINGS],
    }),

    // ================================================================ categories
    getInventoryCategories: build.query<InventoryCategory[], void>({
      queryFn: () => ok(inv.categories.map(inv.toCategory)),
      providesTags: ['InvSettings'],
    }),
    saveCategory: build.mutation<InventoryCategory, { id?: ID; data: CategoryInput }>({
      queryFn: ({ id, data }) => {
        if (inv.categories.some((c) => c.id !== id && sameText(c.name, data.name))) {
          return fail(422, 'التصنيف موجود', { name: 'فيه تصنيف بنفس الاسم' });
        }
        const convError = validateConversions(data.baseUnitId, data.defaultConversions);
        if (convError) return fail(422, convError);

        if (id) {
          const c = inv.categories.find((x) => x.id === id);
          if (!c) return fail(404, 'التصنيف غير موجود');
          const hasItems = inv.items.some((i) => i.categoryId === id);
          if (hasItems && (c.baseUnitId !== data.baseUnitId || c.trackingMode !== data.trackingMode)) {
            return fail(422, 'التصنيف عليه أصناف — ما ينفعش تغيّر الوحدة الأساسية أو طريقة المتابعة');
          }
          Object.assign(c, { ...data, name: data.name.trim() });
          return ok(inv.toCategory(c));
        }
        const c = { id: nextId(inv.categories), ...data, name: data.name.trim(), isActive: true };
        inv.categories.push(c);
        return ok(inv.toCategory(c));
      },
      invalidatesTags: [...SETTINGS],
    }),
    removeCategory: build.mutation<'deleted' | 'deactivated' | 'activated', ID>({
      queryFn: (id) => {
        const idx = inv.categories.findIndex((c) => c.id === id);
        if (idx < 0) return fail(404, 'التصنيف غير موجود');
        const c = inv.categories[idx];
        if (!c.isActive) {
          c.isActive = true;
          return ok('activated' as const);
        }
        if (inv.items.some((i) => i.categoryId === id)) {
          c.isActive = false;
          return ok('deactivated' as const);
        }
        inv.categories.splice(idx, 1);
        const attrIds = inv.attributes.filter((a) => a.categoryId === id).map((a) => a.id);
        inv.attributes.splice(0, inv.attributes.length, ...inv.attributes.filter((a) => a.categoryId !== id));
        inv.options.splice(0, inv.options.length, ...inv.options.filter((o) => !attrIds.includes(o.attributeId)));
        return ok('deleted' as const);
      },
      invalidatesTags: [...SETTINGS],
    }),

    // ================================================================ attributes
    saveAttribute: build.mutation<void, { categoryId: ID; id?: ID; data: AttributeInput }>({
      queryFn: ({ categoryId, id, data }) => {
        const siblings = inv.attributes.filter((a) => a.categoryId === categoryId);
        if (siblings.some((a) => a.id !== id && sameText(a.name, data.name))) {
          return fail(422, 'الخاصية موجودة', { name: 'فيه خاصية بنفس الاسم في التصنيف ده' });
        }
        if (id) {
          const a = inv.attributes.find((x) => x.id === id);
          if (!a) return fail(404, 'الخاصية غير موجودة');
          const used = inv.options.some((o) => o.attributeId === id);
          if (used && a.kind !== data.kind) return fail(422, 'الخاصية عليها اختيارات — ما ينفعش تغيّر نوعها');
          Object.assign(a, { name: data.name.trim(), kind: data.kind, unitLabel: data.unitLabel });
          return ok(undefined);
        }
        inv.attributes.push({
          id: nextId(inv.attributes),
          categoryId,
          name: data.name.trim(),
          kind: data.kind,
          unitLabel: data.unitLabel,
          sortOrder: siblings.length + 1,
          isActive: true,
        });
        return ok(undefined);
      },
      invalidatesTags: [...SETTINGS],
    }),
    removeAttribute: build.mutation<'deleted' | 'deactivated' | 'activated', ID>({
      queryFn: (id) => {
        const idx = inv.attributes.findIndex((a) => a.id === id);
        if (idx < 0) return fail(404, 'الخاصية غير موجودة');
        const a = inv.attributes[idx];
        if (!a.isActive) {
          a.isActive = true;
          return ok('activated' as const);
        }
        const used = inv.options.some((o) => o.attributeId === id && inv.optionUsage(o.id) > 0);
        if (used) {
          a.isActive = false;
          return ok('deactivated' as const);
        }
        inv.attributes.splice(idx, 1);
        inv.options.splice(0, inv.options.length, ...inv.options.filter((o) => o.attributeId !== id));
        return ok('deleted' as const);
      },
      invalidatesTags: [...SETTINGS],
    }),

    // ================================================================ options
    addOption: build.mutation<void, { attributeId: ID; data: OptionInput }>({
      queryFn: ({ attributeId, data }) => {
        const attr = inv.attributes.find((a) => a.id === attributeId);
        if (!attr) return fail(404, 'الخاصية غير موجودة');
        const siblings = inv.options.filter((o) => o.attributeId === attributeId);
        const duplicate =
          attr.kind === 'list'
            ? siblings.some((o) => sameText(o.label ?? '', data.label ?? ''))
            : attr.kind === 'measure'
              ? siblings.some((o) => o.value === data.value)
              : siblings.some((o) => o.width === data.width && o.height === data.height && sameText(o.label ?? '', data.label ?? ''));
        if (duplicate) return fail(422, 'الاختيار ده موجود بالفعل');
        inv.options.push({ id: nextId(inv.options), attributeId, ...data, isActive: true });
        return ok(undefined);
      },
      invalidatesTags: [...SETTINGS],
    }),
    removeOption: build.mutation<'deleted' | 'deactivated' | 'activated', ID>({
      queryFn: (id) => {
        const idx = inv.options.findIndex((o) => o.id === id);
        if (idx < 0) return fail(404, 'الاختيار غير موجود');
        const o = inv.options[idx];
        if (!o.isActive) {
          o.isActive = true;
          return ok('activated' as const);
        }
        if (inv.optionUsage(id) > 0) {
          o.isActive = false;
          return ok('deactivated' as const);
        }
        inv.options.splice(idx, 1);
        return ok('deleted' as const);
      },
      invalidatesTags: [...SETTINGS],
    }),

    // ================================================================ items
    getInventoryItems: build.query<InventoryItem[], void>({
      queryFn: () => ok(inv.items.map(inv.toItem)),
      providesTags: ['InvItem'],
    }),
    getInventoryItem: build.query<InventoryItem, ID>({
      queryFn: (id) => {
        const i = inv.items.find((x) => x.id === id);
        return i ? ok(inv.toItem(i)) : fail(404, 'الصنف غير موجود');
      },
      providesTags: ['InvItem'],
    }),
    createItem: build.mutation<InventoryItem, CreateItemInput>({
      queryFn: (input) => {
        const cat = inv.categories.find((c) => c.id === input.categoryId);
        if (!cat) return fail(422, 'اختار التصنيف');
        const activeAttrs = inv.attributes.filter((a) => a.categoryId === cat.id && a.isActive);
        const missing = activeAttrs.filter((a) => !inv.options.some((o) => o.attributeId === a.id && input.optionIds.includes(o.id)));
        if (missing.length) return fail(422, `اختار ${missing.map((a) => a.name).join(' و ')}`);

        const sorted = [...input.optionIds].sort((a, b) => a - b).join(',');
        const dup = inv.items.find((i) => i.categoryId === cat.id && [...i.optionIds].sort((a, b) => a - b).join(',') === sorted);
        if (dup) return fail(422, `الصنف ده موجود بالفعل: ${inv.itemName(dup)}`);

        const convError = validateConversions(cat.baseUnitId, input.conversions);
        if (convError) return fail(422, convError);

        const item: inv.ItemRecord = {
          id: nextId(inv.items),
          categoryId: cat.id,
          optionIds: input.optionIds,
          conversions: input.conversions,
          minStock: input.minStock,
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        inv.items.push(item);

        const today = dayjs().format('YYYY-MM-DD');
        if (cat.trackingMode === 'quantity' && input.opening && input.opening.quantity > 0) {
          const factor = input.opening.unitId === cat.baseUnitId ? 1 : input.conversions.find((c) => c.unitId === input.opening!.unitId)?.factor ?? 1;
          inv.addMovement({
            itemId: item.id, rollId: null, type: 'opening',
            quantity: inv.round(input.opening.quantity * factor),
            enteredQuantity: input.opening.quantity, enteredUnitName: inv.unitName(input.opening.unitId),
            date: today, note: 'رصيد افتتاحي', reference: null,
          });
        }
        if (cat.trackingMode === 'roll' && input.openingRolls && input.openingRolls.count > 0) {
          for (let k = 0; k < input.openingRolls.count; k++) {
            const roll = inv.createRoll(item.id, input.openingRolls.length, today);
            inv.addMovement({
              itemId: item.id, rollId: roll.id, type: 'opening', quantity: roll.initialLength,
              enteredQuantity: roll.initialLength, enteredUnitName: inv.unitName(cat.baseUnitId),
              date: today, note: 'رصيد افتتاحي', reference: null,
            });
          }
        }
        return ok(inv.toItem(item));
      },
      invalidatesTags: [...SETTINGS, ...STOCK],
    }),
    updateItem: build.mutation<InventoryItem, { id: ID; data: UpdateItemInput }>({
      queryFn: ({ id, data }) => {
        const i = inv.items.find((x) => x.id === id);
        if (!i) return fail(404, 'الصنف غير موجود');
        const convError = validateConversions(inv.baseUnitOf(i), data.conversions);
        if (convError) return fail(422, convError);
        Object.assign(i, data);
        return ok(inv.toItem(i));
      },
      invalidatesTags: [...SETTINGS, 'InvItem'],
    }),
    setItemActive: build.mutation<void, { id: ID; isActive: boolean }>({
      queryFn: ({ id, isActive }) => {
        const i = inv.items.find((x) => x.id === id);
        if (!i) return fail(404, 'الصنف غير موجود');
        i.isActive = isActive;
        return ok(undefined);
      },
      invalidatesTags: ['InvItem'],
    }),

    // ================================================================ stock
    getItemMovements: build.query<StockMovement[], ID>({
      queryFn: (itemId) => {
        let running = 0;
        const rows = inv.movements
          .filter((m) => m.itemId === itemId)
          .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
          .map((m) => {
            running = inv.round(running + m.quantity);
            return { ...m, rollCode: inv.rolls.find((r) => r.id === m.rollId)?.code ?? null, balanceAfter: running };
          });
        return ok(rows.reverse());
      },
      providesTags: ['InvMovement'],
    }),
    getItemRolls: build.query<Roll[], ID>({
      queryFn: (itemId) => ok(inv.rolls.filter((r) => r.itemId === itemId).map((r) => ({ ...r }))),
      providesTags: ['InvRoll'],
    }),
    createQuantityMovement: build.mutation<void, QuantityMovementInput>({
      queryFn: (input) => {
        const item = inv.items.find((i) => i.id === input.itemId);
        if (!item) return fail(404, 'الصنف غير موجود');
        const baseId = inv.baseUnitOf(item);
        const factor = input.unitId === baseId ? 1 : item.conversions.find((c) => c.unitId === input.unitId)?.factor;
        if (!factor) return fail(422, 'الوحدة مش متعرفة للصنف ده', { unitId: 'اختار وحدة' });
        const base = inv.round(input.quantity * factor);
        const current = inv.itemStock(item.id);

        let quantity: number;
        if (input.type === 'stocktake') {
          quantity = inv.round(base - current);
          if (quantity === 0) return fail(422, 'الرصيد الفعلي نفس رصيد السيستم — مفيش فرق يتسجل');
        } else {
          if (!(base > 0)) return fail(422, 'الكمية لازم تكون أكبر من صفر', { quantity: 'الكمية لازم تكون أكبر من صفر' });
          quantity = input.type === 'in' ? base : -base;
        }
        inv.addMovement({
          itemId: item.id, rollId: null, type: input.type, quantity,
          enteredQuantity: input.quantity, enteredUnitName: inv.unitName(input.unitId),
          date: input.date, note: input.note, reference: null,
        });
        return ok(undefined);
      },
      invalidatesTags: [...STOCK],
    }),
    addRolls: build.mutation<void, AddRollsInput>({
      queryFn: (input) => {
        const item = inv.items.find((i) => i.id === input.itemId);
        if (!item) return fail(404, 'الصنف غير موجود');
        if (!(input.count >= 1) || !(input.length > 0)) return fail(422, 'اكتب عدد وطول صحيح');
        for (let k = 0; k < input.count; k++) {
          const roll = inv.createRoll(item.id, input.length, input.date);
          inv.addMovement({
            itemId: item.id, rollId: roll.id, type: 'in', quantity: input.length,
            enteredQuantity: input.length, enteredUnitName: inv.unitName(inv.baseUnitOf(item)),
            date: input.date, note: input.note, reference: null,
          });
        }
        return ok(undefined);
      },
      invalidatesTags: [...STOCK],
    }),
    issueFromRolls: build.mutation<void, IssueFromRollsInput>({
      queryFn: (input) => {
        const item = inv.items.find((i) => i.id === input.itemId);
        if (!item) return fail(404, 'الصنف غير موجود');
        if (!input.lines.length) return fail(422, 'اختار رول واحد على الأقل');
        const rollIds = input.lines.map((l) => l.rollId);
        if (new Set(rollIds).size !== rollIds.length) return fail(422, 'نفس الرول متكرر');
        // Validate everything first so the operation is all-or-nothing (a DB transaction in Laravel).
        for (const line of input.lines) {
          const roll = inv.rolls.find((r) => r.id === line.rollId && r.itemId === item.id);
          if (!roll || roll.status !== 'open') return fail(422, 'الرول مقفول أو مش موجود');
          if (!(line.length > 0)) return fail(422, 'الطول لازم يكون أكبر من صفر');
          if (line.length > roll.remaining) return fail(422, `رول ${roll.code} فاضل فيه ${roll.remaining} بس`);
        }
        for (const line of input.lines) {
          const roll = inv.rolls.find((r) => r.id === line.rollId)!;
          roll.remaining = inv.round(roll.remaining - line.length);
          inv.addMovement({
            itemId: item.id, rollId: roll.id, type: input.type, quantity: -line.length,
            enteredQuantity: line.length, enteredUnitName: inv.unitName(inv.baseUnitOf(item)),
            date: input.date, note: input.note, reference: null,
          });
          if (roll.remaining === 0) {
            roll.status = 'closed';
            roll.closedAt = input.date;
          }
        }
        return ok(undefined);
      },
      invalidatesTags: [...STOCK],
    }),
    closeRoll: build.mutation<void, CloseRollInput>({
      queryFn: ({ rollId, note }) => {
        const roll = inv.rolls.find((r) => r.id === rollId);
        if (!roll || roll.status !== 'open') return fail(422, 'الرول مقفول بالفعل');
        const today = dayjs().format('YYYY-MM-DD');
        if (roll.remaining > 0) {
          inv.addMovement({
            itemId: roll.itemId, rollId: roll.id, type: 'waste', quantity: -roll.remaining,
            enteredQuantity: roll.remaining, enteredUnitName: inv.unitName(inv.baseUnitOf(inv.items.find((i) => i.id === roll.itemId)!)),
            date: today, note: note ?? 'باقي رول مقفول', reference: null,
          });
        }
        roll.remaining = 0;
        roll.status = 'closed';
        roll.closedAt = today;
        return ok(undefined);
      },
      invalidatesTags: [...STOCK],
    }),
  }),
});

export const {
  useGetUnitsQuery,
  useSaveUnitMutation,
  useRemoveUnitMutation,
  useGetInventoryCategoriesQuery,
  useSaveCategoryMutation,
  useRemoveCategoryMutation,
  useSaveAttributeMutation,
  useRemoveAttributeMutation,
  useAddOptionMutation,
  useRemoveOptionMutation,
  useGetInventoryItemsQuery,
  useGetInventoryItemQuery,
  useCreateItemMutation,
  useUpdateItemMutation,
  useSetItemActiveMutation,
  useGetItemMovementsQuery,
  useGetItemRollsQuery,
  useCreateQuantityMovementMutation,
  useAddRollsMutation,
  useIssueFromRollsMutation,
  useCloseRollMutation,
} = inventoryApi;
