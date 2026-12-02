/**
 * Employees & payroll endpoints (mock). Business rules live in mock/payrollDb.
 */
import dayjs from 'dayjs';
import type { ID } from '../types/domain';
import type {
  Advance,
  AdvanceInput,
  DocumentKind,
  Employee,
  EmployeeDocument,
  EmployeeInput,
  Payslip,
  PayslipInput,
} from '../types/employees';
import { api, type ApiError } from './api';
import { nextId } from './mock/db';
import { employees } from './mock/employeesDb';
import * as pr from './mock/payrollDb';
import { TreasuryError } from './mock/treasuryDb';

const wait = () => new Promise((r) => setTimeout(r, 350));
const run = async <T,>(fn: () => T): Promise<{ data: T } | { error: ApiError }> => {
  await wait();
  try {
    // Copy so RTK Query's freezing never reaches the mutable mock records.
    return { data: structuredClone(fn()) };
  } catch (e) {
    if (e instanceof TreasuryError) return { error: { status: 422, message: e.message, fieldErrors: e.fieldErrors } };
    console.error('[mock api] unexpected error', e);
    return { error: { status: 500, message: 'حصلت مشكلة غير متوقعة' } };
  }
};

export interface PayslipContext {
  advancesBalance: number;
  suggestedAdvanceDeduction: number;
  /** Day after the last paid period, to pre-fill the next payslip. */
  nextPeriodStart: string | null;
}

const validateEmployee = (data: EmployeeInput, id?: ID) => {
  if (data.name.trim().length < 2) throw new TreasuryError('اكتب الاسم', { name: 'اكتب الاسم' });
  if (!(data.rate > 0)) throw new TreasuryError('اكتب المرتب / اليومية', { rate: 'لازم يكون أكبر من صفر' });
  if (data.nationalId && employees.some((e) => e.id !== id && e.nationalId === data.nationalId)) {
    throw new TreasuryError('الرقم القومي مسجل لعامل تاني', { nationalId: 'مسجل لعامل تاني' });
  }
  if (data.isInsured && !data.insuranceNumber) throw new TreasuryError('اكتب الرقم التأميني', { insuranceNumber: 'اكتب الرقم التأميني' });
};

const TAGS = ['Employee', 'Treasury', 'Account', 'Dashboard'] as const;

export const employeesApi = api
  .enhanceEndpoints({ addTagTypes: ['Employee', 'Payslip', 'EmployeeDoc', 'Treasury'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getEmployees: build.query<Employee[], void>({
        queryFn: () => run(() => employees.map(pr.toEmployee)),
        providesTags: ['Employee'],
      }),
      getEmployee: build.query<Employee, ID>({
        queryFn: (id) =>
          run(() => {
            const e = employees.find((x) => x.id === id);
            if (!e) throw new TreasuryError('العامل غير موجود');
            return pr.toEmployee(e);
          }).then((r) => ('error' in r ? { error: { ...r.error, status: 404 } } : r)),
        providesTags: ['Employee'],
      }),
      saveEmployee: build.mutation<Employee, { id?: ID; data: EmployeeInput }>({
        queryFn: ({ id, data }) =>
          run(() => {
            validateEmployee(data, id);
            if (id) {
              const e = employees.find((x) => x.id === id);
              if (!e) throw new TreasuryError('العامل غير موجود');
              // Changing payType is allowed: past payslips keep their own payType snapshot.
              Object.assign(e, { ...data, insuranceNumber: data.isInsured ? data.insuranceNumber : null });
              return pr.toEmployee(e);
            }
            const e = {
              ...data,
              insuranceNumber: data.isInsured ? data.insuranceNumber : null,
              id: nextId(employees),
              isActive: true,
              createdAt: new Date().toISOString(),
            };
            employees.push(e);
            return pr.toEmployee(e);
          }),
        invalidatesTags: ['Employee'],
      }),
      setEmployeeActive: build.mutation<void, { id: ID; isActive: boolean }>({
        queryFn: ({ id, isActive }) =>
          run(() => {
            const e = employees.find((x) => x.id === id);
            if (!e) throw new TreasuryError('العامل غير موجود');
            const balance = pr.advancesBalance(id);
            if (!isActive && balance > 0) {
              throw new TreasuryError(`العامل عليه سلف ${balance} — اخصمها في آخر كشف قبض الأول`);
            }
            e.isActive = isActive;
          }),
        invalidatesTags: ['Employee'],
      }),

      // ---------------------------------------------------------------- advances & payslips
      getAdvances: build.query<Advance[], ID>({
        queryFn: (employeeId) => run(() => pr.listAdvances(employeeId)),
        providesTags: ['Employee'],
      }),
      getPayslips: build.query<Payslip[], ID | void>({
        queryFn: (employeeId) =>
          run(() =>
            pr.payslips
              .filter((p) => !employeeId || p.employeeId === employeeId)
              .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.id - a.id)
              .map(pr.toPayslip),
          ),
        providesTags: ['Payslip'],
      }),
      getPayslipContext: build.query<PayslipContext, ID>({
        queryFn: (employeeId) =>
          run(() => {
            const last = pr.payslips.filter((p) => p.employeeId === employeeId).sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))[0];
            return {
              advancesBalance: pr.advancesBalance(employeeId),
              suggestedAdvanceDeduction: pr.suggestedAdvanceDeduction(employeeId),
              nextPeriodStart: last ? dayjs(last.periodEnd).add(1, 'day').format('YYYY-MM-DD') : null,
            };
          }),
        providesTags: ['Employee', 'Payslip'],
      }),
      createAdvance: build.mutation<void, AdvanceInput>({
        queryFn: (input) => run(() => void pr.createAdvance(input)),
        invalidatesTags: [...TAGS],
      }),
      createPayslip: build.mutation<Payslip, PayslipInput>({
        queryFn: (input) => run(() => pr.toPayslip(pr.createPayslip(input))),
        invalidatesTags: [...TAGS, 'Payslip'],
      }),

      // ---------------------------------------------------------------- documents
      getEmployeeDocuments: build.query<EmployeeDocument[], ID>({
        queryFn: (employeeId) => run(() => pr.documents.filter((d) => d.employeeId === employeeId)),
        providesTags: ['EmployeeDoc'],
      }),
      uploadEmployeeDocument: build.mutation<void, { employeeId: ID; kind: DocumentKind; file: File }>({
        queryFn: async ({ employeeId, kind, file }) => {
          // Laravel: multipart POST to a private disk; here we keep a data URL in memory.
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
          });
          return run(() => void pr.addDocument(employeeId, kind, { name: file.name, type: file.type, size: file.size, dataUrl }));
        },
        invalidatesTags: ['EmployeeDoc', 'Employee'],
      }),
      deleteEmployeeDocument: build.mutation<void, ID>({
        queryFn: (id) =>
          run(() => {
            const idx = pr.documents.findIndex((d) => d.id === id);
            if (idx < 0) throw new TreasuryError('الملف غير موجود');
            pr.documents.splice(idx, 1);
          }),
        invalidatesTags: ['EmployeeDoc', 'Employee'],
      }),
    }),
  });

export const {
  useGetEmployeesQuery,
  useGetEmployeeQuery,
  useSaveEmployeeMutation,
  useSetEmployeeActiveMutation,
  useGetAdvancesQuery,
  useGetPayslipsQuery,
  useGetPayslipContextQuery,
  useCreateAdvanceMutation,
  useCreatePayslipMutation,
  useGetEmployeeDocumentsQuery,
  useUploadEmployeeDocumentMutation,
  useDeleteEmployeeDocumentMutation,
} = employeesApi;
