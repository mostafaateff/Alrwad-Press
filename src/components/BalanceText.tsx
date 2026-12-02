import { Typography, type TypographyProps } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { formatMoney } from '../utils/format';

interface BalanceTextProps extends Omit<TypographyProps, 'children'> {
  /** Positive = customer owes us, negative = we owe the customer (credit). */
  value: number;
  showLabel?: boolean;
}

export function BalanceText({ value, showLabel = false, ...props }: BalanceTextProps) {
  const { t } = useTranslation();

  if (value === 0) {
    return (
      <Typography variant="body2" color="success.main" sx={{ fontWeight: 600 }} {...props}>
        {t('customers.settled')}
      </Typography>
    );
  }

  const owes = value > 0;
  return (
    <Typography variant="body2" color={owes ? 'error.main' : 'info.main'} sx={{ fontWeight: 700 }} {...props}>
      {showLabel && `${owes ? t('customers.owes') : t('customers.credit')} `}
      {formatMoney(Math.abs(value))}
    </Typography>
  );
}
