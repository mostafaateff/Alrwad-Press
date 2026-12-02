import { Box, Button, IconButton, MenuItem, Stack, Typography } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { useFieldArray, type ArrayPath, type Control, type FieldValues, type Path } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { FormTextField } from '../../components/form/FormTextField';
import type { Unit } from '../../types/inventory';

interface ConversionsEditorProps<TIn extends FieldValues, TOut extends FieldValues> {
  control: Control<TIn, unknown, TOut>;
  /** Field array holding `{ unitId: string; factor: string }` rows. */
  name: ArrayPath<TIn>;
  units: Unit[];
  baseUnitName: string | null;
}

/** Editable list of "1 <unit> = <factor> <base unit>" rows. */
export function ConversionsEditor<TIn extends FieldValues, TOut extends FieldValues>({
  control,
  name,
  units,
  baseUnitName,
}: ConversionsEditorProps<TIn, TOut>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name });

  return (
    <Box>
      <Typography variant="subtitle2">{t('inventory.conversions')}</Typography>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
        {t('inventory.conversionsHint', { base: baseUnitName ?? '…' })}
      </Typography>
      <Stack spacing={1.5}>
        {fields.map((field, index) => (
          <Stack key={field.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            <Typography sx={{ pt: 1, fontWeight: 700 }}>1</Typography>
            <FormTextField
              control={control}
              name={`${name}.${index}.unitId` as Path<TIn>}
              select
              label={t('inventory.unit')}
              sx={{ flex: 1 }}
            >
              {units
                .filter((u) => u.isActive)
                .map((u) => (
                  <MenuItem key={u.id} value={String(u.id)}>
                    {u.name}
                  </MenuItem>
                ))}
            </FormTextField>
            <Typography sx={{ pt: 1 }}>=</Typography>
            <FormTextField
              control={control}
              name={`${name}.${index}.factor` as Path<TIn>}
              kind="money"
              label={baseUnitName ?? t('inventory.baseUnit')}
              sx={{ flex: 1 }}
            />
            <IconButton onClick={() => remove(index)} aria-label={t('common.delete')} sx={{ mt: 0.25 }}>
              <DeleteOutlineRounded />
            </IconButton>
          </Stack>
        ))}
      </Stack>
      <Button
        size="small"
        startIcon={<AddRounded />}
        sx={{ mt: 1 }}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- RHF cannot infer the row type of a generic array path
        onClick={() => append({ unitId: '', factor: '' } as any)}
      >
        {t('inventory.addConversion')}
      </Button>
    </Box>
  );
}
