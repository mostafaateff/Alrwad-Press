import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, CardHeader, Chip, Skeleton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import {
  useGetMachinesQuery,
  useGetOperationsQuery,
  useGetProductionSettingsQuery,
  useRemoveMachineMutation,
  useRemoveOperationMutation,
  useSaveMachineMutation,
  useSaveOperationMutation,
  useSaveProductionSettingsMutation,
} from '../../services/productionApi';
import type { ProductionType } from '../../types/production';

interface ChipRow {
  id: number;
  name: string;
  isActive: boolean;
  usageCount: number;
}

/** Chips + inline add, with the shared "delete if unused, otherwise deactivate" behaviour. */
function ChipEditor({
  rows,
  placeholder,
  onAdd,
  onRemove,
}: {
  rows: ChipRow[];
  placeholder: string;
  onAdd: (name: string) => Promise<void>;
  onRemove: (id: number) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const add = async () => {
    setError(null);
    setSaving(true);
    try {
      await onAdd(name);
      setName('');
    } catch (err) {
      setError(toApiError(err).fieldErrors?.name ?? toApiError(err).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Box>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
        {rows.length === 0 && <Typography variant="body2" color="text.secondary">{t('inventory.noOptions')}</Typography>}
        {rows.map((r) => (
          <Tooltip key={r.id} describeChild title={!r.isActive ? t('inventory.optionInactiveHint') : r.usageCount ? t('production.usedIn', { count: r.usageCount }) : t('inventory.optionUnusedHint')}>
            <Chip
              label={r.name}
              icon={r.isActive && r.usageCount ? <LockRounded sx={{ fontSize: 14 }} /> : undefined}
              color={r.isActive ? 'primary' : 'default'}
              variant={r.isActive ? 'outlined' : 'filled'}
              sx={{ textDecoration: r.isActive ? 'none' : 'line-through' }}
              onClick={!r.isActive ? () => onRemove(r.id) : undefined}
              onDelete={r.isActive ? () => onRemove(r.id) : undefined}
            />
          </Tooltip>
        ))}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <TextField
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void add();
            }
          }}
          placeholder={placeholder}
          slotProps={{ htmlInput: { 'aria-label': placeholder } }}
          error={Boolean(error)}
          helperText={error ?? undefined}
          sx={{ width: 220 }}
        />
        <Button variant="outlined" startIcon={<AddRounded />} onClick={add} loading={saving} sx={{ mt: 0.25 }}>{t('common.add')}</Button>
      </Stack>
    </Box>
  );
}

function NumberingCard() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { data } = useGetProductionSettingsQuery();
  const [save, { isLoading }] = useSaveProductionSettingsMutation();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!data) return <Skeleton variant="rounded" height={160} />;
  const submit = async () => {
    setError(null);
    const n = Number(value.replace(/^0+/, '') || '0');
    try {
      await save({ nextNumber: n }).unwrap();
      setValue('');
      dispatch(showToast(t('common.saved')));
    } catch (err) {
      setError(toApiError(err).fieldErrors?.nextNumber ?? toApiError(err).message);
    }
  };
  return (
    <Card>
      <CardHeader title={t('production.numbering')} slotProps={{ title: { variant: 'h6' } }} />
      <CardContent sx={{ pt: 0 }}>
        <Typography variant="body2" sx={{ mb: 2 }}>
          {t('production.nextNumberIs')} <Box component="b" dir="ltr" sx={{ fontSize: 18 }}>{String(data.nextNumber).padStart(data.numberWidth, '0')}</Box>
        </Typography>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <TextField
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))}
            placeholder="010258"
            label={t('production.startFrom')}
            error={Boolean(error)}
            helperText={error ?? t('production.startFromHint')}
            slotProps={{ htmlInput: { inputMode: 'numeric', dir: 'ltr' } }}
            sx={{ width: 220 }}
          />
          <Button variant="contained" onClick={submit} loading={isLoading} disabled={!value} sx={{ mt: 0.25 }}>{t('common.save')}</Button>
        </Stack>
      </CardContent>
    </Card>
  );
}

export default function ProductionSettingsPage() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { data: machines, isLoading: mLoading } = useGetMachinesQuery();
  const { data: operations, isLoading: oLoading } = useGetOperationsQuery();
  const [saveMachine] = useSaveMachineMutation();
  const [removeMachine] = useRemoveMachineMutation();
  const [saveOperation] = useSaveOperationMutation();
  const [removeOperation] = useRemoveOperationMutation();

  const feedback = async (fn: () => Promise<'deleted' | 'deactivated' | 'activated'>) => {
    try {
      const r = await fn();
      dispatch(showToast(t(`inventory.result.${r}`), r === 'deactivated' ? 'info' : 'success'));
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    }
  };

  return (
    <>
      <Button component={RouterLink} to="/production-orders" startIcon={<ArrowForwardRounded />} color="inherit" sx={{ mb: 2 }}>
        {t('nav.productionOrders')}
      </Button>
      <PageHeader title={t('production.settings')} subtitle={t('production.settingsSubtitle')} />
      <Stack spacing={2.5}>
        <NumberingCard />
        {(mLoading || oLoading) && <Skeleton variant="rounded" height={300} />}
        {machines && operations && (['offset', 'banner', 'photocopy'] as ProductionType[]).map((type) => (
          <Card key={type}>
            <CardHeader title={t(`production.types.${type}`)} slotProps={{ title: { variant: 'h6' } }} />
            <CardContent sx={{ pt: 0, display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('production.machines')}</Typography>
                <ChipEditor
                  rows={machines.filter((m) => m.type === type)}
                  placeholder={t('production.newMachine')}
                  onAdd={async (name) => {
                    await saveMachine({ name, type }).unwrap();
                  }}
                  onRemove={(id) => feedback(() => removeMachine(id).unwrap())}
                />
              </Box>
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('production.finishingOps')}</Typography>
                <ChipEditor
                  rows={operations.filter((o) => o.type === type)}
                  placeholder={t('production.newOperation')}
                  onAdd={async (name) => {
                    await saveOperation({ name, type }).unwrap();
                  }}
                  onRemove={(id) => feedback(() => removeOperation(id).unwrap())}
                />
              </Box>
            </CardContent>
          </Card>
        ))}
        <Alert severity="info">{t('production.settingsHint')}</Alert>
      </Stack>
    </>
  );
}
