import { useRef, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  LinearProgress,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import ReceiptRounded from '@mui/icons-material/ReceiptRounded';
import HandshakeRounded from '@mui/icons-material/HandshakeRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import UploadFileRounded from '@mui/icons-material/UploadFileRounded';
import PictureAsPdfRounded from '@mui/icons-material/PictureAsPdfRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../../components/States';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import {
  useDeleteEmployeeDocumentMutation,
  useGetAdvancesQuery,
  useGetEmployeeDocumentsQuery,
  useGetEmployeeQuery,
  useGetPayslipsQuery,
  useSetEmployeeActiveMutation,
  useUploadEmployeeDocumentMutation,
} from '../../services/employeesApi';
import { ADDITION_TYPES, type DocumentKind, type Employee, type EmployeeDocument } from '../../types/employees';
import { formatDate, formatMoney, formatNumber } from '../../utils/format';
import { AdvanceDialog, EmployeeFormDialog, PayslipDialog } from './EmployeeDialogs';

/** Browsers block opening data: URLs in a new tab, so convert to a blob URL first. */
const openDocument = async (doc: EmployeeDocument) => {
  const blob = await (await fetch(doc.url)).blob();
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

function PayslipsTab({ employeeId }: { employeeId: number }) {
  const { t } = useTranslation();
  const { data, isLoading } = useGetPayslipsQuery(employeeId);
  return (
    <TableContainer>
      <Table size="small" sx={{ minWidth: 820 }}>
        <TableHead>
          <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default', whiteSpace: 'nowrap' } }}>
            <TableCell>{t('employees.period')}</TableCell>
            <TableCell align="left">{t('employees.baseAmount')}</TableCell>
            <TableCell>{t('employees.adjustments')}</TableCell>
            <TableCell align="left">{t('employees.advanceDeduction')}</TableCell>
            <TableCell align="left">{t('employees.net')}</TableCell>
            <TableCell>{t('employees.paidOn')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {isLoading && <TableRow><TableCell colSpan={6}><Skeleton /></TableCell></TableRow>}
          {data?.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t('employees.noPayslips')}</TableCell></TableRow>}
          {data?.map((p) => (
            <TableRow key={p.id} hover>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{p.periodLabel}</Typography>
                <Typography variant="caption" color="text.secondary" dir="ltr">{p.number}{p.days ? ` · ${p.days} ${t('employees.daysShort')}` : ''}</Typography>
              </TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(p.baseAmount)}</TableCell>
              <TableCell>
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                  {p.lines.length === 0 && '—'}
                  {p.lines.map((l, i) => (
                    <Chip
                      key={i}
                      size="small"
                      variant="outlined"
                      color={ADDITION_TYPES.includes(l.type) ? 'success' : 'error'}
                      label={`${t(`employees.lineTypes.${l.type}`)} ${ADDITION_TYPES.includes(l.type) ? '+' : '−'}${formatMoney(l.amount, false)}`}
                      title={l.description ?? undefined}
                    />
                  ))}
                </Stack>
              </TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap', color: p.advanceDeduction ? 'warning.main' : 'text.secondary' }}>
                {p.advanceDeduction ? `− ${formatMoney(p.advanceDeduction)}` : '—'}
              </TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap', fontWeight: 800 }}>{formatMoney(p.net)}</TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {formatDate(p.date)}
                <Typography variant="caption" color="text.secondary" component="p">{p.accountName}</Typography>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function AdvancesTab({ employeeId }: { employeeId: number }) {
  const { t } = useTranslation();
  const { data, isLoading } = useGetAdvancesQuery(employeeId);
  return (
    <TableContainer>
      <Table size="small" sx={{ minWidth: 700 }}>
        <TableHead>
          <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default', whiteSpace: 'nowrap' } }}>
            <TableCell>{t('statement.date')}</TableCell>
            <TableCell align="left">{t('payment.amount')}</TableCell>
            <TableCell>{t('employees.installment')}</TableCell>
            <TableCell sx={{ width: '30%' }}>{t('employees.repaid')}</TableCell>
            <TableCell align="left">{t('orders.remaining')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {isLoading && <TableRow><TableCell colSpan={5}><Skeleton /></TableCell></TableRow>}
          {data?.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t('employees.noAdvancesList')}</TableCell></TableRow>}
          {data?.map((a) => (
            <TableRow key={a.id} hover sx={{ opacity: a.remaining === 0 ? 0.6 : 1 }}>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {formatDate(a.date)}
                {a.note && <Typography variant="caption" color="text.secondary" component="p">{a.note}</Typography>}
              </TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}>{formatMoney(a.amount)}</TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {a.installment >= a.amount ? t('employees.deductOnce') : t('employees.perPayslip', { amount: formatMoney(a.installment) })}
              </TableCell>
              <TableCell>
                <LinearProgress variant="determinate" value={(a.deducted / a.amount) * 100} color={a.remaining === 0 ? 'success' : 'warning'} sx={{ height: 8, borderRadius: 4 }} aria-label={t('employees.repaid')} />
                <Typography variant="caption" color="text.secondary">{formatMoney(a.deducted)}</Typography>
              </TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap', fontWeight: 800, color: a.remaining ? 'warning.main' : 'success.main' }}>
                {a.remaining ? formatMoney(a.remaining) : t('employees.repaidFull')}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

const SLOTS: DocumentKind[] = ['national_id_front', 'national_id_back', 'insurance'];

function DocumentSlot({ employee, kind, docs }: { employee: Employee; kind: DocumentKind; docs: EmployeeDocument[] }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const input = useRef<HTMLInputElement>(null);
  const [upload, uploadState] = useUploadEmployeeDocumentMutation();
  const [remove] = useDeleteEmployeeDocumentMutation();
  const [confirm, setConfirm] = useState<EmployeeDocument | null>(null);
  const multiple = kind === 'other';
  const canAdd = multiple || docs.length === 0;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      await upload({ employeeId: employee.id, kind, file }).unwrap();
      dispatch(showToast(t('employees.docUploaded')));
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    } finally {
      if (input.current) input.current.value = '';
    }
  };

  return (
    <Card variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
        <Typography variant="subtitle2">{t(`employees.docKinds.${kind}`)}</Typography>
        {kind === 'insurance' && !employee.isInsured && <Chip size="small" label={t('employees.notInsured')} />}
      </Stack>
      <Stack spacing={1.5}>
        {docs.map((d) => (
          <Stack key={d.id} direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Box
              component="button"
              type="button"
              onClick={() => openDocument(d)}
              aria-label={t('employees.openDoc', { name: d.fileName })}
              sx={{ all: 'unset', cursor: 'pointer', width: 96, height: 64, borderRadius: 2, overflow: 'hidden', border: 1, borderColor: 'divider', display: 'grid', placeItems: 'center', bgcolor: 'background.default', flexShrink: 0, '&:focus-visible': { outline: 2, outlineColor: 'primary.main' } }}
            >
              {d.mimeType.startsWith('image/') ? (
                <img src={d.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <PictureAsPdfRounded color="error" sx={{ fontSize: 36 }} />
              )}
            </Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="body2" noWrap title={d.fileName}>{d.fileName}</Typography>
              <Typography variant="caption" color="text.secondary">{formatDate(d.uploadedAt)} · {Math.round(d.size / 1024)} KB</Typography>
            </Box>
            <Tooltip title={t('employees.open')}><IconButton size="small" onClick={() => openDocument(d)} aria-label={t('employees.open')}><OpenInNewRounded fontSize="small" /></IconButton></Tooltip>
            <Tooltip title={t('common.delete')}><IconButton size="small" onClick={() => setConfirm(d)} aria-label={t('common.delete')}><DeleteOutlineRounded fontSize="small" /></IconButton></Tooltip>
          </Stack>
        ))}
        {canAdd && (
          <>
            <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => onFile(e.target.files?.[0])} aria-label={t(`employees.docKinds.${kind}`)} />
            <Button variant="outlined" startIcon={<UploadFileRounded />} onClick={() => input.current?.click()} loading={uploadState.isLoading} sx={{ alignSelf: 'flex-start' }}>
              {t('employees.upload')}
            </Button>
          </>
        )}
      </Stack>
      <ConfirmDialog
        open={Boolean(confirm)}
        title={t('employees.deleteDocTitle')}
        message={confirm?.fileName ?? ''}
        confirmLabel={t('common.delete')}
        color="error"
        onConfirm={async () => {
          if (confirm) await remove(confirm.id);
          setConfirm(null);
        }}
        onClose={() => setConfirm(null)}
      />
    </Card>
  );
}

function DocumentsTab({ employee }: { employee: Employee }) {
  const { t } = useTranslation();
  const { data = [], isLoading } = useGetEmployeeDocumentsQuery(employee.id);
  if (isLoading) return <Box sx={{ p: 2 }}><Skeleton variant="rounded" height={200} /></Box>;
  return (
    <Box sx={{ p: 2 }}>
      <Alert severity="info" sx={{ mb: 2 }}>{t('employees.docsPrivacy')}</Alert>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } }}>
        {SLOTS.map((k) => <DocumentSlot key={k} employee={employee} kind={k} docs={data.filter((d) => d.kind === k)} />)}
        <DocumentSlot employee={employee} kind="other" docs={data.filter((d) => d.kind === 'other')} />
      </Box>
    </Box>
  );
}

type DialogState = 'edit' | 'payslip' | 'advance' | 'toggle' | null;

export default function EmployeeDetailsPage() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const id = Number(useParams().id);
  const valid = Number.isInteger(id) && id > 0;
  const { data: employee, isError, error, refetch } = useGetEmployeeQuery(id, { skip: !valid });
  const [setActive, setActiveState] = useSetEmployeeActiveMutation();
  const [tab, setTab] = useState<'payslips' | 'advances' | 'documents'>('payslips');
  const [dialog, setDialog] = useState<DialogState>(null);
  const close = () => setDialog(null);

  const back = (
    <Button component={RouterLink} to="/employees" startIcon={<ArrowForwardRounded />} color="inherit" sx={{ mb: 2 }}>
      {t('nav.employees')}
    </Button>
  );
  if (!valid || (isError && toApiError(error).status === 404)) return <>{back}<Alert severity="warning">{t('employees.notFound')}</Alert></>;
  if (isError) return <>{back}<ErrorState onRetry={refetch} /></>;
  if (!employee) return <>{back}<Skeleton variant="rounded" height={140} sx={{ mb: 2.5 }} /><Skeleton variant="rounded" height={320} /></>;

  const toggle = async () => {
    try {
      await setActive({ id: employee.id, isActive: !employee.isActive }).unwrap();
      dispatch(showToast(employee.isActive ? t('employees.endedToast') : t('employees.reactivated')));
      close();
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
      close();
    }
  };

  const info: [string, string | null, boolean?][] = [
    [t('customers.phone'), employee.phone, true],
    [t('employees.nationalId'), employee.nationalId, true],
    [t('employees.hireDate'), formatDate(employee.hireDate)],
    [t('employees.insuranceNumber'), employee.isInsured ? employee.insuranceNumber : t('employees.notInsured'), true],
    [t('customerForm.address'), employee.address],
  ];

  return (
    <>
      {back}
      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: { xs: 2, md: 3 } }}>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { lg: 'center' } }}>
            <Box>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                <Typography variant="h4" component="h1">{employee.name}</Typography>
                <Chip size="small" variant="outlined" color="primary" label={employee.jobTitle} />
                {employee.isInsured && <Chip size="small" color="success" variant="outlined" label={t('employees.insured')} />}
                {!employee.isActive && <Chip size="small" color="error" label={t('employees.ended')} />}
              </Stack>
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                {t(`employees.payTypes.${employee.payType}`)} — {formatMoney(employee.rate)}
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              <Button variant="contained" color="secondary" startIcon={<ReceiptRounded />} disabled={!employee.isActive} onClick={() => setDialog('payslip')}>{t('employees.payslipTitle')}</Button>
              <Button variant="outlined" color="warning" startIcon={<HandshakeRounded />} disabled={!employee.isActive} onClick={() => setDialog('advance')}>{t('treasury.advance')}</Button>
              <Button variant="outlined" color="inherit" startIcon={<EditRounded />} onClick={() => setDialog('edit')}>{t('common.edit')}</Button>
              <Button color={employee.isActive ? 'error' : 'success'} startIcon={employee.isActive ? <BlockRounded /> : <CheckCircleRounded />} onClick={() => setDialog('toggle')}>
                {employee.isActive ? t('employees.endService') : t('customerDetails.activate')}
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      <Box sx={{ display: 'grid', gap: 2.5, mb: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
        <Card><CardContent>
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1 }}>{t('employees.advancesOutstanding')}</Typography>
          <Typography variant="h5" color={employee.advancesBalance ? 'warning.main' : 'success.main'}>
            {employee.advancesBalance ? formatMoney(employee.advancesBalance) : t('employees.noAdvancesShort')}
          </Typography>
        </CardContent></Card>
        <Card><CardContent>
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1 }}>{t('employees.lastPaid')}</Typography>
          <Typography variant="h5">{employee.lastPaidPeriod ?? '—'}</Typography>
        </CardContent></Card>
        <Card><CardContent sx={{ py: 1.5 }}>
          {info.map(([label, value, ltr]) => (
            <Stack key={label} direction="row" sx={{ justifyContent: 'space-between', py: 0.5 }}>
              <Typography variant="body2" color="text.secondary">{label}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }} dir={ltr && value ? 'ltr' : undefined}>{value || '—'}</Typography>
            </Stack>
          ))}
        </CardContent></Card>
      </Box>

      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }} indicatorColor="secondary">
          <Tab value="payslips" label={t('employees.payslipsTab')} sx={{ fontWeight: 700 }} />
          <Tab value="advances" label={t('employees.advancesTab')} sx={{ fontWeight: 700 }} />
          <Tab value="documents" label={`${t('employees.documentsTab')} (${formatNumber(employee.documentsCount)})`} sx={{ fontWeight: 700 }} />
        </Tabs>
        {tab === 'payslips' && <PayslipsTab employeeId={employee.id} />}
        {tab === 'advances' && <AdvancesTab employeeId={employee.id} />}
        {tab === 'documents' && <DocumentsTab employee={employee} />}
      </Card>

      <EmployeeFormDialog open={dialog === 'edit'} onClose={close} employee={employee} />
      {dialog === 'payslip' && <PayslipDialog open onClose={close} employeeId={employee.id} />}
      {dialog === 'advance' && <AdvanceDialog open onClose={close} employeeId={employee.id} />}
      <ConfirmDialog
        open={dialog === 'toggle'}
        title={employee.isActive ? t('employees.endServiceTitle') : t('employees.reactivateTitle')}
        message={employee.isActive ? t('employees.endServiceBody') : t('employees.reactivateBody')}
        confirmLabel={employee.isActive ? t('employees.endService') : t('customerDetails.activate')}
        color={employee.isActive ? 'error' : 'success'}
        loading={setActiveState.isLoading}
        onConfirm={toggle}
        onClose={close}
      />
    </>
  );
}
