import { TextField, type TextFieldProps } from '@mui/material';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';

type Kind = 'text' | 'money' | 'phone';

type FormTextFieldProps<TIn extends FieldValues, TOut extends FieldValues> = Omit<
  TextFieldProps,
  'name' | 'value' | 'onChange' | 'error'
> & {
  name: Path<TIn>;
  control: Control<TIn, unknown, TOut>;
  kind?: Kind;
};

/** Keep digits and a single decimal point; converts Arabic-Indic digits typed on Arabic keyboards. */
const sanitizeMoney = (raw: string) => {
  const latin = raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٫,]/g, '.');
  const cleaned = latin.replace(/[^\d.]/g, '');
  const [int, ...rest] = cleaned.split('.');
  return rest.length ? `${int}.${rest.join('').slice(0, 2)}` : int;
};

const sanitizePhone = (raw: string) =>
  raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d]/g, '').slice(0, 11);

export function FormTextField<TIn extends FieldValues, TOut extends FieldValues>({
  name,
  control,
  kind = 'text',
  helperText,
  slotProps,
  ...props
}: FormTextFieldProps<TIn, TOut>) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <TextField
          {...props}
          name={field.name}
          value={field.value ?? ''}
          inputRef={field.ref}
          onBlur={field.onBlur}
          onChange={(e) => {
            const raw = e.target.value;
            field.onChange(kind === 'money' ? sanitizeMoney(raw) : kind === 'phone' ? sanitizePhone(raw) : raw);
          }}
          error={Boolean(fieldState.error)}
          helperText={fieldState.error?.message ?? helperText}
          fullWidth
          slotProps={{
            ...slotProps,
            htmlInput: {
              ...(kind === 'money' && { inputMode: 'decimal', dir: 'ltr', style: { textAlign: 'right' } }),
              ...(kind === 'phone' && { inputMode: 'tel', dir: 'ltr', style: { textAlign: 'right' } }),
              ...(slotProps?.htmlInput as object),
            },
          }}
        />
      )}
    />
  );
}
