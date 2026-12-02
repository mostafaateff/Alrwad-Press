/**
 * Employee records (no dependencies, so treasury and payroll can both import it).
 * Payroll logic lives in payrollDb.ts.
 */
import dayjs from 'dayjs';
import type { PayType } from '../../types/employees';

export interface EmployeeRecord {
  id: number;
  name: string;
  phone: string | null;
  jobTitle: string;
  nationalId: string | null;
  address: string | null;
  payType: PayType;
  rate: number;
  hireDate: string;
  isInsured: boolean;
  insuranceNumber: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
}

const ago = (n: number) => dayjs().subtract(n, 'day');
const emp = (id: number, name: string, jobTitle: string, payType: PayType, rate: number, hiredDaysAgo: number, extra: Partial<EmployeeRecord> = {}): EmployeeRecord => ({
  id,
  name,
  phone: null,
  jobTitle,
  nationalId: null,
  address: null,
  payType,
  rate,
  hireDate: ago(hiredDaysAgo).format('YYYY-MM-DD'),
  isInsured: false,
  insuranceNumber: null,
  notes: null,
  isActive: true,
  createdAt: ago(hiredDaysAgo).toISOString(),
  ...extra,
});

export const employees: EmployeeRecord[] = [
  emp(1, 'عم سيد', 'فني ماكينة أوفست', 'monthly', 9000, 2200, { phone: '01004561234', isInsured: true, insuranceNumber: '58213347' }),
  emp(2, 'محمد رجب', 'مساعد طباعة', 'monthly', 5500, 400, { phone: '01117894561' }),
  emp(3, 'أحمد سعيد', 'فني بانر', 'weekly', 1750, 300, { phone: '01229873214' }),
  emp(4, 'إسلام حسن', 'مصمم', 'monthly', 8000, 700, { isInsured: true, insuranceNumber: '60112874' }),
  emp(5, 'مينا عادل', 'تشطيب وتقفيل', 'daily', 250, 60),
];

/** Salary payments that existed before the system — seeded as cash movements + payslips. */
const lastMonth = dayjs().subtract(1, 'month');
const lastWeekStart = dayjs().subtract(7, 'day').startOf('week').subtract(1, 'day'); // Saturday
export const seedSalaryPayments = [
  { employeeId: 1, amount: 9000, date: lastMonth.endOf('month').format('YYYY-MM-DD'), periodStart: lastMonth.startOf('month').format('YYYY-MM-DD'), periodEnd: lastMonth.endOf('month').format('YYYY-MM-DD') },
  { employeeId: 2, amount: 5500, date: lastMonth.endOf('month').format('YYYY-MM-DD'), periodStart: lastMonth.startOf('month').format('YYYY-MM-DD'), periodEnd: lastMonth.endOf('month').format('YYYY-MM-DD') },
  { employeeId: 3, amount: 1750, date: lastWeekStart.add(6, 'day').format('YYYY-MM-DD'), periodStart: lastWeekStart.format('YYYY-MM-DD'), periodEnd: lastWeekStart.add(6, 'day').format('YYYY-MM-DD') },
];

export const seedAdvances = [
  { employeeId: 2, amount: 1000, installments: 2, date: ago(9).format('YYYY-MM-DD') },
  { employeeId: 5, amount: 500, installments: 1, date: ago(4).format('YYYY-MM-DD') },
];
