import { Autocomplete, Box, TextField, Typography, type TypographyProps } from '@mui/material';
import { useTranslation } from 'react-i18next';
import type { InventoryItem } from '../../types/inventory';
import { formatMoney } from '../../utils/format';

/** Positive = we owe the supplier (red). Negative = supplier owes us (blue). */
export function SupplierBalanceText({ value, ...props }: { value: number } & Omit<TypographyProps, 'children'>) {
  const { t } = useTranslation();
  if (Math.abs(value) < 0.005) {
    return (
      <Typography variant="body2" color="success.main" sx={{ fontWeight: 600 }} {...props}>
        {t('suppliers.settled')}
      </Typography>
    );
  }
  const weOwe = value > 0;
  return (
    <Typography variant="body2" color={weOwe ? 'error.main' : 'info.main'} sx={{ fontWeight: 700, whiteSpace: 'nowrap' }} {...props}>
      {weOwe ? t('suppliers.weOwe') : t('suppliers.theyOwe')} {formatMoney(Math.abs(value))}
    </Typography>
  );
}

interface ItemPickerProps {
  items: InventoryItem[];
  value: string;
  onChange: (itemId: string) => void;
  error?: string;
  label: string;
  disabledIds?: string[];
}

/** Searchable item select grouped by category. */
export function ItemPicker({ items, value, onChange, error, label, disabledIds = [] }: ItemPickerProps) {
  const { t } = useTranslation();
  const options = items.filter((i) => i.isActive || String(i.id) === value).sort((a, b) => a.categoryName.localeCompare(b.categoryName));
  const selected = options.find((i) => String(i.id) === value) ?? null;
  return (
    <Autocomplete
      options={options}
      value={selected}
      onChange={(_, item) => onChange(item ? String(item.id) : '')}
      groupBy={(o) => o.categoryName}
      getOptionLabel={(o) => o.name}
      getOptionDisabled={(o) => disabledIds.includes(String(o.id)) && String(o.id) !== value}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      noOptionsText={t('inventory.noItems')}
      renderOption={(props, o) => {
        const { key, ...rest } = props as typeof props & { key: string };
        return (
          <Box component="li" key={key} {...rest}>
            <Typography variant="body2">{o.name}</Typography>
          </Box>
        );
      }}
      renderInput={(params) => <TextField {...params} label={label} error={Boolean(error)} helperText={error} size="small" />}
      fullWidth
    />
  );
}

