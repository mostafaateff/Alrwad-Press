import dayjs from 'dayjs';
import 'dayjs/locale/ar';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);
dayjs.locale('ar');

// Arabic labels with Western digits: the common convention in Egyptian invoices.
const moneyFormatter = new Intl.NumberFormat('ar-EG-u-nu-latn', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat('ar-EG-u-nu-latn');

export const formatMoney = (value: number, withCurrency = true): string => {
  const formatted = moneyFormatter.format(value);
  return withCurrency ? `${formatted} ج.م` : formatted;
};

export const formatNumber = (value: number): string => numberFormatter.format(value);

export const formatDate = (value: string | null | undefined): string =>
  value ? dayjs(value).format('DD/MM/YYYY') : '—';

export const formatRelative = (value: string | null | undefined): string =>
  value ? dayjs(value).fromNow() : '—';

export const isOverdue = (dueDate: string | null, status: string): boolean =>
  Boolean(dueDate) &&
  status !== 'delivered' &&
  status !== 'cancelled' &&
  dayjs(dueDate).isBefore(dayjs(), 'day');
