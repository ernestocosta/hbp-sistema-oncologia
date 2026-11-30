import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpDown,
  CalendarCheck,
  Eye,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { MONTHS, STATUS_OPTIONS, formatDate, getStatusMeta, isOverdue, isToday } from '@/lib/treatment';
import { getSpecialtyMeta, type Specialty } from '@/lib/specialty';
import { usePersistentState } from '@/lib/persist';
import { PageHeader } from '@/components/PageHeader';
import { TreatmentDialog } from '@/components/TreatmentDialog';
import { PatientDetailPanel } from '@/components/PatientDetailPanel';
import { PatientInfoDialog } from '@/components/PatientInfoDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ActiveFilterChips, MultiSelectFilter, type ActiveChip } from '@/components/filters/MultiSelectFilter';
import { SpecialtyDot, SpecialtyToggle } from '@/components/filters/SpecialtyToggle';
import { cn } from '@/lib/utils';

interface PatientRow {
  id: string;
  name: string;
  birthDate: string | null;
  medicalRecord: string | null;
  soulmvAttendance: string | null;
  phone: string | null;
  healthPlan: string | null;
  diagnosisName: string | null;
  diagnosisSpecialty?: Specialty | null;
  protocolName: string | null;
  doctorName: string | null;
  status: string | null;
  nextTreatmentDate: string | null;
  protocolsCount: number;
  treatmentsCount: number;
  duplicateRecordsCount: number;
  updatedAt: string | null;
}

interface ListResponse {
  total: number;
  page: number;
  pageSize: number;
  data: PatientRow[];
}

interface RefItem {
  id: string;
  name: string;
  specialty?: Specialty | null;
}

const PAGE_SIZE = 10;

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = [CURRENT_YEAR + 1, CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2, CURRENT_YEAR - 3];
const STORE = 'onco.pacientes.';

export function PacientesPage() {
  const { hasAnyRole } = useAuth();
  const canEdit = hasAnyRole(['admin', 'editor']);

  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [fMonth, setFMonth] = usePersistentState(`${STORE}month`, 'all');
  const [fYear, setFYear] = usePersistentState(`${STORE}year`, 'all');
  const [fSpecialty, setFSpecialty] = usePersistentState<Specialty | 'all'>(`${STORE}specialty`, 'all');
  const [fDoctors, setFDoctors] = usePersistentState<string[]>(`${STORE}doctors`, []);
  const [fDx, setFDx] = usePersistentState<string[]>(`${STORE}diagnoses`, []);
  const [fProto, setFProto] = usePersistentState<string[]>(`${STORE}protocols`, []);
  const [fStatus, setFStatus] = usePersistentState<string[]>(`${STORE}statuses`, []);
  const [sortByNext, setSortByNext] = useState(false);
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [infoDialogOpen, setInfoDialogOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<PatientRow | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Deep-link (ex: vindo de /pacientes/:id, ou de um link salvo)
  useEffect(() => {
    const open = searchParams.get('open');
    if (open) setSelectedId(open);
  }, [searchParams]);

  function closePanel() {
    setSelectedId(null);
    if (searchParams.get('open')) {
      const next = new URLSearchParams(searchParams);
      next.delete('open');
      setSearchParams(next, { replace: true });
    }
  }

  // Qualquer mudança de filtro volta para a página 1
  function withReset<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      setPage(1);
    };
  }

  const params = useMemo(() => {
    const u = new URLSearchParams();
    if (search) u.set('search', search);
    if (fMonth !== 'all') u.set('month', fMonth);
    if (fYear !== 'all') u.set('year', fYear);
    if (fSpecialty !== 'all') u.set('specialty', fSpecialty);
    if (fDoctors.length) u.set('doctorIds', fDoctors.join(','));
    if (fDx.length) u.set('diagnosisIds', fDx.join(','));
    if (fProto.length) u.set('protocolIds', fProto.join(','));
    if (fStatus.length) u.set('statuses', fStatus.join(','));
    u.set('page', String(page));
    u.set('pageSize', String(PAGE_SIZE));
    u.set('sortBy', sortByNext ? 'nextTreatmentDate' : 'name');
    return u.toString();
  }, [search, fMonth, fYear, fSpecialty, fDoctors, fDx, fProto, fStatus, page, sortByNext]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['patients', params],
    queryFn: () => api<ListResponse>(`/patients?${params}`),
  });

  const { data: catalogs } = useQuery({
    queryKey: ['catalog-refs'],
    queryFn: async () => {
      const [doctors, diagnoses, protocols] = await Promise.all([
        api<RefItem[]>('/catalogs/doctors'),
        api<RefItem[]>('/catalogs/diagnoses'),
        api<RefItem[]>('/catalogs/protocols'),
      ]);
      return { doctors, diagnoses, protocols };
    },
  });

  const diagnosisOptions = useMemo(
    () =>
      (catalogs?.diagnoses ?? [])
        .filter((d) => fSpecialty === 'all' || (d.specialty ?? 'oncologia') === fSpecialty)
        .map((d) => ({ value: d.id, label: d.name, leading: <SpecialtyDot value={d.specialty ?? 'oncologia'} /> })),
    [catalogs, fSpecialty],
  );

  function changeSpecialty(next: Specialty | 'all') {
    setFSpecialty(next);
    setPage(1);
    if (next === 'all' || !catalogs) return;
    const allowed = new Set(
      catalogs.diagnoses.filter((d) => (d.specialty ?? 'oncologia') === next).map((d) => d.id),
    );
    setFDx((ids) => ids.filter((id) => allowed.has(id)));
  }

  const nameOf = (list: RefItem[] | undefined, id: string) => list?.find((x) => x.id === id)?.name ?? '…';
  const chips: ActiveChip[] = [
    ...(fSpecialty !== 'all'
      ? [{ key: 'sp', group: 'Área', label: getSpecialtyMeta(fSpecialty).label, onRemove: () => changeSpecialty('all') }]
      : []),
    ...fDoctors.map((id) => ({
      key: `d-${id}`,
      group: 'Médico',
      label: nameOf(catalogs?.doctors, id),
      onRemove: () => withReset(setFDoctors)(fDoctors.filter((x) => x !== id)),
    })),
    ...fDx.map((id) => ({
      key: `dx-${id}`,
      group: 'Diagnóstico',
      label: nameOf(catalogs?.diagnoses, id),
      onRemove: () => withReset(setFDx)(fDx.filter((x) => x !== id)),
    })),
    ...fProto.map((id) => ({
      key: `p-${id}`,
      group: 'Protocolo',
      label: nameOf(catalogs?.protocols, id),
      onRemove: () => withReset(setFProto)(fProto.filter((x) => x !== id)),
    })),
    ...fStatus.map((s) => ({
      key: `s-${s}`,
      group: 'Status',
      label: getStatusMeta(s).label,
      onRemove: () => withReset(setFStatus)(fStatus.filter((x) => x !== s)),
    })),
  ];

  function clearAll() {
    setFSpecialty('all');
    setFDoctors([]);
    setFDx([]);
    setFProto([]);
    setFStatus([]);
    setPage(1);
  }

  const rows = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function exportExcel() {
    const exportRows = rows.map((p) => ({
      Paciente: p.name,
      Prontuário: p.medicalRecord ?? '',
      SoulMV: p.soulmvAttendance ?? '',
      Área: getSpecialtyMeta(p.diagnosisSpecialty).label,
      Diagnóstico: p.diagnosisName ?? '',
      'Protocolo atual': p.protocolName ?? '',
      Protocolos: p.protocolsCount,
      'Próximo tratamento': formatDate(p.nextTreatmentDate),
      Status: p.status ? getStatusMeta(p.status).label : '',
      Médico: p.doctorName ?? '',
      'Última atualização': formatDate(p.updatedAt),
    }));
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Pacientes');
    XLSX.writeFile(wb, `pacientes-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  function exportPDF() {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text('Acompanhamento de Pacientes — Oncologia', 14, 14);
    doc.setFontSize(10);
    doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, 14, 20);
    autoTable(doc, {
      startY: 25,
      head: [['Paciente', 'Prontuário', 'Área', 'Diagnóstico', 'Protocolos', 'Status', 'Médico', 'Atualizado em']],
      body: rows.map((p) => [
        p.name,
        p.medicalRecord ?? '',
        getSpecialtyMeta(p.diagnosisSpecialty).short,
        p.diagnosisName ?? '',
        String(p.protocolsCount),
        p.status ? getStatusMeta(p.status).label : '',
        p.doctorName ?? '',
        formatDate(p.updatedAt),
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [2, 104, 115] },
    });
    doc.save(`pacientes-${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  return (
    <div className="space-y-4 p-6">
      <PageHeader
        title="Acompanhamento de Pacientes"
        description={`Visão agrupada por paciente · ${total} ${total === 1 ? 'paciente' : 'pacientes'}`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportExcel} disabled={rows.length === 0}>
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </Button>
            <Button variant="outline" size="sm" onClick={exportPDF} disabled={rows.length === 0}>
              <FileText className="h-4 w-4" /> PDF
            </Button>
            {canEdit && (
              <Button
                size="sm"
                onClick={() => {
                  setDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" /> Novo paciente
              </Button>
            )}
          </>
        }
      />

      <Card>
        <CardContent className="space-y-3 pt-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.6fr)]">
            <div className="relative col-span-2 md:col-span-4 xl:col-span-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Pesquisar por paciente ou prontuário..."
                aria-label="Pesquisar por paciente ou prontuário"
                className="pl-8"
              />
            </div>
            <FilterSelect
              value={fMonth}
              onChange={withReset(setFMonth)}
              ariaLabel="Mês"
              options={[{ value: 'all', label: 'Todos os meses' }, ...MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))]}
            />
            <FilterSelect
              value={fYear}
              onChange={withReset(setFYear)}
              ariaLabel="Ano"
              options={[{ value: 'all', label: 'Todos os anos' }, ...YEARS.map((y) => ({ value: String(y), label: String(y) }))]}
            />
            <SpecialtyToggle value={fSpecialty} onChange={changeSpecialty} className="col-span-2 md:col-span-2 xl:col-span-1" />
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <MultiSelectFilter
              label="Médicos"
              allLabel="Todos médicos"
              options={(catalogs?.doctors ?? []).map((d) => ({ value: d.id, label: d.name }))}
              selected={fDoctors}
              onChange={withReset(setFDoctors)}
              searchPlaceholder="Buscar médico..."
            />
            <MultiSelectFilter
              label="Diagnósticos"
              allLabel={fSpecialty === 'all' ? 'Todos diagnósticos' : `Todos de ${getSpecialtyMeta(fSpecialty).short}`}
              options={diagnosisOptions}
              selected={fDx}
              onChange={withReset(setFDx)}
              searchPlaceholder="Buscar diagnóstico..."
            />
            <MultiSelectFilter
              label="Protocolos"
              allLabel="Todos protocolos"
              options={(catalogs?.protocols ?? []).map((d) => ({ value: d.id, label: d.name }))}
              selected={fProto}
              onChange={withReset(setFProto)}
              searchPlaceholder="Buscar protocolo..."
              align="right"
            />
            <MultiSelectFilter
              label="Status"
              allLabel="Todos status"
              options={STATUS_OPTIONS.map((s) => ({ value: s.value, label: s.label }))}
              selected={fStatus}
              onChange={withReset(setFStatus)}
              align="right"
            />
          </div>

          <ActiveFilterChips chips={chips} onClearAll={clearAll} />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40">
              <tr>
                <Th>Paciente</Th>
                <Th>Prontuário</Th>
                <Th>Diagnóstico principal</Th>
                <Th>Protocolos</Th>
                <Th>
                  <button
                    onClick={() => setSortByNext((s) => !s)}
                    className="inline-flex items-center gap-1 hover:text-primary"
                  >
                    Próximo <ArrowUpDown className="h-3 w-3" />
                  </button>
                </Th>
                <Th>Status atual</Th>
                <Th>Médico responsável</Th>
                <Th className="text-right">Ações</Th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-muted-foreground">
                    Carregando...
                  </td>
                </tr>
              )}
              {!isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-muted-foreground">
                    Nenhum paciente encontrado para os filtros atuais.
                  </td>
                </tr>
              )}
              {rows.map((p) => {
                const overdue = isOverdue(p.nextTreatmentDate, p.status);
                const today = isToday(p.nextTreatmentDate);
                const meta = p.status ? getStatusMeta(p.status) : null;
                return (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={cn(
                      'cursor-pointer border-t transition-colors hover:bg-muted/30',
                      overdue && 'bg-danger/5',
                      today && !overdue && 'bg-secondary-light',
                    )}
                  >
                    <Td>
                      <span className="font-medium text-foreground hover:text-primary">{p.name}</span>
                      <p className="text-xs text-muted-foreground">
                        {p.duplicateRecordsCount > 0
                          ? `${p.duplicateRecordsCount + 1} cadastros unificados`
                          : formatDate(p.birthDate)}
                      </p>
                    </Td>
                    <Td>{p.medicalRecord ?? '—'}</Td>
                    <Td>
                      {p.diagnosisName ? (
                        <span
                          className="inline-flex items-center gap-2"
                          title={getSpecialtyMeta(p.diagnosisSpecialty).label}
                        >
                          <SpecialtyDot value={p.diagnosisSpecialty} />
                          {p.diagnosisName}
                        </span>
                      ) : (
                        '—'
                      )}
                    </Td>
                    <Td>
                      <Badge variant="outline">{p.protocolsCount}</Badge>
                    </Td>
                    <Td>
                      <div className="inline-flex items-center gap-1.5">
                        {formatDate(p.nextTreatmentDate)}
                        {today && <CalendarCheck className="h-3.5 w-3.5 text-secondary" />}
                        {overdue && <AlertTriangle className="h-3.5 w-3.5 text-danger" />}
                      </div>
                    </Td>
                    <Td>{meta ? <Badge className={meta.tone}>{meta.label}</Badge> : '—'}</Td>
                    <Td>{p.doctorName ?? '—'}</Td>
                    <Td className="text-right whitespace-nowrap">
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Ver detalhe"
                        aria-label={`Ver detalhe de ${p.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(p.id);
                        }}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {canEdit && (
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Editar dados do paciente"
                          aria-label={`Editar dados de ${p.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingPatient(p);
                            setInfoDialogOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border p-3 text-sm">
            <p className="text-muted-foreground">
              Página {page} de {totalPages} · {total} pacientes{isFetching && ' (atualizando...)'}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                Anterior
              </Button>
              <Button size="sm" variant="outline" disabled={page === totalPages} onClick={() => setPage((p) => p + 1)}>
                Próxima
              </Button>
            </div>
          </div>
        )}
      </Card>

      <TreatmentDialog open={dialogOpen} onOpenChange={setDialogOpen} initial={null} />

      {editingPatient && (
        <PatientInfoDialog
          open={infoDialogOpen}
          onOpenChange={(v) => {
            setInfoDialogOpen(v);
            if (!v) setEditingPatient(null);
          }}
          patient={editingPatient}
        />
      )}

      {selectedId && <PatientDetailPanel patientId={selectedId} onClose={closePanel} />}
    </div>
  );
}

function Th({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={cn('px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground', className)}>
      {children}
    </th>
  );
}

function Td({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <td className={cn('px-3 py-2 align-top', className)}>{children}</td>;
}

interface FilterSelectProps {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  ariaLabel: string;
}

function FilterSelect({ value, onChange, options, ariaLabel }: FilterSelectProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
