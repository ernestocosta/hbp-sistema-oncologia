import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { MONTHS, STATUS_OPTIONS, formatDate, getStatusMeta } from '@/lib/treatment';
import { SPECIALTIES, getSpecialtyMeta, type Specialty } from '@/lib/specialty';
import { usePersistentState } from '@/lib/persist';
import { exportReportPdf, exportReportXlsx } from '@/lib/report-export';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ActiveFilterChips, MultiSelectFilter, type ActiveChip } from '@/components/filters/MultiSelectFilter';
import { SpecialtyDot, SpecialtyTag, SpecialtyToggle } from '@/components/filters/SpecialtyToggle';

interface ReportRow {
  id: string;
  patientId: string;
  patientKey: string;
  patientName: string;
  medicalRecord: string | null;
  soulmvAttendance: string | null;
  diagnosisName: string | null;
  diagnosisSpecialty: Specialty | null;
  protocolName: string | null;
  doctorName: string | null;
  cycle: string | null;
  startDate: string | null;
  lastTreatmentDate: string | null;
  nextTreatmentDate: string | null;
  observation: string | null;
  status: string;
  referenceMonth: number;
  referenceYear: number;
}

interface ReportResponse {
  total: number;
  data: ReportRow[];
}

interface RefItem {
  id: string;
  name: string;
  specialty?: Specialty | null;
}

interface PatientGroup {
  key: string;
  name: string;
  medicalRecord: string | null;
  specialties: Specialty[];
  diagnoses: string[];
  protocols: string[];
  doctors: string[];
  records: number;
  latest: ReportRow;
  hasInicio: boolean;
}

type CountMode = 'pacientes' | 'registros';

const REPORT_TYPES = [
  { value: 'ativos', label: 'Pacientes ativos' },
  { value: 'atrasados', label: 'Pacientes atrasados' },
  { value: 'obitos', label: 'Óbitos' },
  { value: 'proximos', label: 'Próximos tratamentos' },
  { value: 'realizados', label: 'Tratamentos realizados' },
  { value: 'todos', label: 'Todos os registros' },
];

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = [CURRENT_YEAR + 1, CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2, CURRENT_YEAR - 3];
const STORE = 'onco.relatorios.';

function uniq(values: (string | null | undefined)[]): string[] {
  return Array.from(new Set(values.filter((v): v is string => Boolean(v && v.trim())))).sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  );
}

function monthYear(r: ReportRow) {
  return `${MONTHS[r.referenceMonth - 1]?.slice(0, 3) ?? r.referenceMonth}/${r.referenceYear}`;
}

function periodValue(r: ReportRow) {
  return r.referenceYear * 100 + r.referenceMonth;
}

export function RelatoriosPage() {
  const { user } = useAuth();
  const [type, setType] = usePersistentState(`${STORE}type`, 'ativos');
  const [month, setMonth] = usePersistentState(`${STORE}month`, 'all');
  const [year, setYear] = usePersistentState(`${STORE}year`, String(CURRENT_YEAR));
  const [specialty, setSpecialty] = usePersistentState<Specialty | 'all'>(`${STORE}specialty`, 'all');
  const [doctorIds, setDoctorIds] = usePersistentState<string[]>(`${STORE}doctors`, []);
  const [diagnosisIds, setDiagnosisIds] = usePersistentState<string[]>(`${STORE}diagnoses`, []);
  const [protocolIds, setProtocolIds] = usePersistentState<string[]>(`${STORE}protocols`, []);
  const [statuses, setStatuses] = usePersistentState<string[]>(`${STORE}statuses`, []);
  const [mode, setMode] = usePersistentState<CountMode>(`${STORE}mode`, 'pacientes');

  const { data: catalogs } = useQuery({
    queryKey: ['report-catalogs'],
    queryFn: async () => {
      const [doctors, diagnoses, protocols] = await Promise.all([
        api<RefItem[]>('/catalogs/doctors'),
        api<RefItem[]>('/catalogs/diagnoses'),
        api<RefItem[]>('/catalogs/protocols'),
      ]);
      return { doctors, diagnoses, protocols };
    },
  });

  // Diagnósticos da área escolhida: ao marcar "Hematologia", a lista de
  // diagnósticos mostra só os de hemato para refinar à mão.
  const diagnosisOptions = useMemo(
    () =>
      (catalogs?.diagnoses ?? [])
        .filter((d) => specialty === 'all' || (d.specialty ?? 'oncologia') === specialty)
        .map((d) => ({ value: d.id, label: d.name, leading: <SpecialtyDot value={d.specialty ?? 'oncologia'} /> })),
    [catalogs, specialty],
  );
  const doctorOptions = useMemo(
    () => (catalogs?.doctors ?? []).map((d) => ({ value: d.id, label: d.name })),
    [catalogs],
  );
  const protocolOptions = useMemo(
    () => (catalogs?.protocols ?? []).map((d) => ({ value: d.id, label: d.name })),
    [catalogs],
  );
  const statusOptions = STATUS_OPTIONS.map((s) => ({ value: s.value, label: s.label }));

  function changeSpecialty(next: Specialty | 'all') {
    setSpecialty(next);
    if (next === 'all' || !catalogs) return;
    const allowed = new Set(
      catalogs.diagnoses.filter((d) => (d.specialty ?? 'oncologia') === next).map((d) => d.id),
    );
    setDiagnosisIds((ids) => ids.filter((id) => allowed.has(id)));
  }

  const params = useMemo(() => {
    const u = new URLSearchParams({ type });
    if (month !== 'all') u.set('month', month);
    if (year !== 'all') u.set('year', year);
    if (specialty !== 'all') u.set('specialty', specialty);
    if (doctorIds.length) u.set('doctorIds', doctorIds.join(','));
    if (diagnosisIds.length) u.set('diagnosisIds', diagnosisIds.join(','));
    if (protocolIds.length) u.set('protocolIds', protocolIds.join(','));
    if (statuses.length) u.set('statuses', statuses.join(','));
    return u.toString();
  }, [type, month, year, specialty, doctorIds, diagnosisIds, protocolIds, statuses]);

  const { data, isLoading, isFetching, isError } = useQuery({
    queryKey: ['report', params],
    queryFn: () => api<ReportResponse>(`/reports?${params}`),
    placeholderData: (prev) => prev,
  });

  const rows = data?.data ?? [];

  const groups = useMemo<PatientGroup[]>(() => {
    const map = new Map<string, ReportRow[]>();
    rows.forEach((r) => {
      const list = map.get(r.patientKey);
      if (list) list.push(r);
      else map.set(r.patientKey, [r]);
    });
    return Array.from(map.entries())
      .map(([key, list]) => {
        const latest = list.reduce((a, b) => (periodValue(b) > periodValue(a) ? b : a));
        const specialtiesSet = new Set(list.map((r) => r.diagnosisSpecialty ?? 'oncologia'));
        return {
          key,
          name: latest.patientName,
          medicalRecord: latest.medicalRecord,
          specialties: SPECIALTIES.map((s) => s.value).filter((s) => specialtiesSet.has(s)),
          diagnoses: uniq(list.map((r) => r.diagnosisName)),
          protocols: uniq(list.map((r) => r.protocolName)),
          doctors: uniq(list.map((r) => r.doctorName)),
          records: list.length,
          latest,
          hasInicio: list.some((r) => r.status === 'inicio_tratamento'),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [rows]);

  const summary = useMemo(() => {
    const bySpecialty: Record<Specialty, number> = { oncologia: 0, hematologia: 0, outras: 0 };
    groups.forEach((g) => g.specialties.forEach((s) => (bySpecialty[s] += 1)));
    return {
      patients: groups.length,
      records: rows.length,
      inicio: groups.filter((g) => g.hasInicio).length,
      bySpecialty,
    };
  }, [groups, rows]);

  // ---- Etiquetas dos filtros ativos ----
  const nameOf = (list: RefItem[] | undefined, id: string) => list?.find((x) => x.id === id)?.name ?? '…';
  const chips: ActiveChip[] = [
    ...(specialty !== 'all'
      ? [{ key: 'sp', group: 'Área', label: getSpecialtyMeta(specialty).label, onRemove: () => setSpecialty('all') }]
      : []),
    ...doctorIds.map((id) => ({
      key: `d-${id}`,
      group: 'Médico',
      label: nameOf(catalogs?.doctors, id),
      onRemove: () => setDoctorIds((v) => v.filter((x) => x !== id)),
    })),
    ...diagnosisIds.map((id) => ({
      key: `dx-${id}`,
      group: 'Diagnóstico',
      label: nameOf(catalogs?.diagnoses, id),
      onRemove: () => setDiagnosisIds((v) => v.filter((x) => x !== id)),
    })),
    ...protocolIds.map((id) => ({
      key: `p-${id}`,
      group: 'Protocolo',
      label: nameOf(catalogs?.protocols, id),
      onRemove: () => setProtocolIds((v) => v.filter((x) => x !== id)),
    })),
    ...statuses.map((s) => ({
      key: `s-${s}`,
      group: 'Status',
      label: getStatusMeta(s).label,
      onRemove: () => setStatuses((v) => v.filter((x) => x !== s)),
    })),
  ];

  function clearAll() {
    setSpecialty('all');
    setDoctorIds([]);
    setDiagnosisIds([]);
    setProtocolIds([]);
    setStatuses([]);
  }

  // ---- Exportação (segue o modo de contagem) ----
  const typeLabel = REPORT_TYPES.find((t) => t.value === type)?.label ?? type;
  const periodLabel =
    month !== 'all' && year !== 'all'
      ? `${MONTHS[Number(month) - 1]} de ${year}`
      : month !== 'all'
        ? `${MONTHS[Number(month) - 1]} (todos os anos)`
        : year !== 'all'
          ? `Ano de ${year}`
          : 'Todo o período';
  const fileBase = `relatorio-${type}-${mode}-${new Date().toISOString().slice(0, 10)}`;

  function exportParams() {
    const pick = (group: string) =>
      chips.filter((c) => c.group === group).map((c) => c.label).join(', ') || 'Todos';
    return [
      { label: 'Lista', value: typeLabel },
      { label: 'Período', value: periodLabel },
      { label: 'Área', value: specialty === 'all' ? 'Todas' : getSpecialtyMeta(specialty).label },
      { label: 'Contagem', value: mode === 'pacientes' ? 'Por paciente (prontuário)' : 'Por registro' },
      { label: 'Médico', value: pick('Médico') },
      { label: 'Diagnóstico', value: pick('Diagnóstico') },
      { label: 'Protocolo', value: pick('Protocolo') },
      { label: 'Status', value: pick('Status') },
    ];
  }

  const pdfTitle = `${typeLabel}${specialty !== 'all' ? ` — ${getSpecialtyMeta(specialty).label}` : ''}`;

  function exportExcel() {
    if (mode === 'pacientes') {
      exportReportXlsx({
        sheetName: 'Pacientes',
        fileName: fileBase,
        widths: [40, 12, 14, 32, 48, 28, 10, 26, 12],
        rows: groups.map((g) => ({
          Paciente: g.name,
          Prontuário: g.medicalRecord ?? '',
          Área: g.specialties.map((s) => getSpecialtyMeta(s).label).join(', '),
          Diagnóstico: g.diagnoses.join(', '),
          Protocolos: g.protocols.join(', '),
          Médico: g.doctors.join(', '),
          Registros: g.records,
          'Último status': getStatusMeta(g.latest.status).label,
          'Último mês': monthYear(g.latest),
        })),
      });
      return;
    }
    exportReportXlsx({
      sheetName: 'Registros',
      fileName: fileBase,
      rows: rows.map((r) => ({
        Paciente: r.patientName,
        Prontuário: r.medicalRecord ?? '',
        SoulMV: r.soulmvAttendance ?? '',
        Área: getSpecialtyMeta(r.diagnosisSpecialty).label,
        Diagnóstico: r.diagnosisName ?? '',
        Protocolo: r.protocolName ?? '',
        Médico: r.doctorName ?? '',
        Ciclo: r.cycle ?? '',
        Início: formatDate(r.startDate),
        Último: formatDate(r.lastTreatmentDate),
        Próximo: formatDate(r.nextTreatmentDate),
        Status: getStatusMeta(r.status).label,
        Mês: MONTHS[r.referenceMonth - 1],
        Ano: r.referenceYear,
      })),
    });
  }

  function exportPDF() {
    const areas = SPECIALTIES.filter((s) => summary.bySpecialty[s.value] > 0)
      .map((s) => `${s.short} ${summary.bySpecialty[s.value]}`)
      .join(' · ');
    const summaryItems = [
      { label: 'Pacientes', value: summary.patients, hint: 'únicos, por prontuário' },
      { label: 'Registros', value: summary.records, hint: 'aplicações / protocolos' },
      { label: 'Início de tratamento', value: summary.inicio, hint: 'pacientes' },
      { label: 'Por área', value: areas || '—' },
    ];

    if (mode === 'pacientes') {
      void exportReportPdf({
        title: pdfTitle,
        issuedBy: user?.fullName,
        params: exportParams(),
        summary: summaryItems,
        fileName: fileBase,
        columns: [
          { header: 'Paciente', width: 56, kind: 'strong' },
          { header: 'Prontuário', width: 20 },
          { header: 'Área', width: 17, kind: 'area' },
          { header: 'Diagnóstico', width: 36 },
          { header: 'Protocolos' },
          { header: 'Médico', width: 34 },
          { header: 'Reg.', width: 11, align: 'center' },
          { header: 'Último registro', width: 44, kind: 'status' },
        ],
        rows: groups.map((g) => [
          g.name,
          g.medicalRecord ?? '—',
          g.specialties.map((s) => getSpecialtyMeta(s).short).join(', '),
          g.diagnoses.join(', ') || '—',
          g.protocols.join(', ') || '—',
          g.doctors.join(', ') || '—',
          g.records,
          `${getStatusMeta(g.latest.status).label}\n${monthYear(g.latest)}`,
        ]),
      });
      return;
    }

    void exportReportPdf({
      title: pdfTitle,
      issuedBy: user?.fullName,
      params: exportParams(),
      summary: summaryItems,
      fileName: fileBase,
      columns: [
        { header: 'Paciente', width: 54, kind: 'strong' },
        { header: 'Prontuário', width: 20 },
        { header: 'Área', width: 16, kind: 'area' },
        { header: 'Diagnóstico', width: 36 },
        { header: 'Protocolo' },
        { header: 'Médico', width: 34 },
        { header: 'Próximo', width: 20 },
        { header: 'Status', width: 40, kind: 'status' },
        { header: 'Mês/Ano', width: 18 },
      ],
      rows: rows.map((r) => [
        r.patientName,
        r.medicalRecord ?? '—',
        getSpecialtyMeta(r.diagnosisSpecialty).short,
        r.diagnosisName ?? '—',
        r.protocolName ?? '—',
        r.doctorName ?? '—',
        formatDate(r.nextTreatmentDate),
        getStatusMeta(r.status).label,
        monthYear(r),
      ]),
    });
  }

  const empty = !isLoading && (mode === 'pacientes' ? groups.length === 0 : rows.length === 0);
  const colCount = mode === 'pacientes' ? 7 : 8;

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Relatórios"
        description="Monte a lista pelos filtros, conte por paciente ou por registro e exporte."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportExcel} disabled={rows.length === 0}>
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </Button>
            <Button variant="outline" size="sm" onClick={exportPDF} disabled={rows.length === 0}>
              <FileText className="h-4 w-4" /> PDF
            </Button>
          </>
        }
      />

      {/* ---------------- Filtros ---------------- */}
      <Card className="space-y-4 p-5">
        <div className="grid grid-cols-1 gap-x-3 gap-y-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))]">
          <Field label="Área">
            <SpecialtyToggle value={specialty} onChange={changeSpecialty} />
          </Field>
          <Field label="Lista">
            <FilterSelect value={type} onChange={setType} options={REPORT_TYPES} ariaLabel="Lista" />
          </Field>
          <Field label="Mês">
            <FilterSelect
              value={month}
              onChange={setMonth}
              ariaLabel="Mês"
              options={[{ value: 'all', label: 'Todos os meses' }, ...MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))]}
            />
          </Field>
          <Field label="Ano">
            <FilterSelect
              value={year}
              onChange={setYear}
              ariaLabel="Ano"
              options={[{ value: 'all', label: 'Todos os anos' }, ...YEARS.map((y) => ({ value: String(y), label: String(y) }))]}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Médico">
            <MultiSelectFilter
              label="Médicos"
              allLabel="Todos médicos"
              options={doctorOptions}
              selected={doctorIds}
              onChange={setDoctorIds}
              searchPlaceholder="Buscar médico..."
            />
          </Field>
          <Field label="Diagnóstico">
            <MultiSelectFilter
              label="Diagnósticos"
              allLabel={specialty === 'all' ? 'Todos diagnósticos' : `Todos de ${getSpecialtyMeta(specialty).short}`}
              options={diagnosisOptions}
              selected={diagnosisIds}
              onChange={setDiagnosisIds}
              searchPlaceholder="Buscar diagnóstico..."
            />
          </Field>
          <Field label="Protocolo">
            <MultiSelectFilter
              label="Protocolos"
              allLabel="Todos protocolos"
              options={protocolOptions}
              selected={protocolIds}
              onChange={setProtocolIds}
              searchPlaceholder="Buscar protocolo..."
              align="right"
            />
          </Field>
          <Field label="Status">
            <MultiSelectFilter
              label="Status"
              allLabel="Todos status"
              options={statusOptions}
              selected={statuses}
              onChange={setStatuses}
              align="right"
            />
          </Field>
        </div>

        <ActiveFilterChips chips={chips} onClearAll={clearAll} />
      </Card>

      {/* ---------------- Resultado ---------------- */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-[#EDF0F3] px-5 py-4">
          <div className="min-w-0 space-y-2">
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground" aria-live="polite">
              <span className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
                {mode === 'pacientes' ? summary.patients : summary.records}
              </span>
              <span className="font-medium text-foreground">
                {mode === 'pacientes'
                  ? summary.patients === 1 ? 'paciente' : 'pacientes'
                  : summary.records === 1 ? 'registro' : 'registros'}
              </span>
              <span>
                {mode === 'pacientes'
                  ? `em ${summary.records} registros`
                  : `de ${summary.patients} pacientes`}
                {summary.inicio > 0 && ` · ${summary.inicio} com início de tratamento`}
              </span>
              {isFetching && !isLoading && <Loader2 aria-label="Atualizando" className="h-3.5 w-3.5 animate-spin" />}
            </p>
            {summary.patients > 0 && <SpecialtySplit counts={summary.bySpecialty} total={summary.patients} />}
          </div>

          <div className="flex items-center gap-2">
            <span id="count-mode-label" className="text-xs font-medium text-muted-foreground">
              Contar por
            </span>
            <div
              role="radiogroup"
              aria-labelledby="count-mode-label"
              className="inline-flex h-9 rounded-md border border-input bg-[#F1F4F7] p-0.5"
            >
              {(['pacientes', 'registros'] as CountMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => setMode(m)}
                  className={cn(
                    'rounded-[5px] px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    mode === m
                      ? 'bg-white text-foreground shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                      : 'text-[#5B6776] hover:text-foreground',
                  )}
                >
                  {m === 'pacientes' ? 'Paciente' : 'Registro'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="max-h-[68vh] overflow-auto">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              {mode === 'pacientes' ? (
                <tr>
                  <Th>Paciente</Th>
                  <Th>Área</Th>
                  <Th>Diagnóstico</Th>
                  <Th>Protocolos</Th>
                  <Th>Médico</Th>
                  <Th className="text-right">Registros</Th>
                  <Th>Último registro</Th>
                </tr>
              ) : (
                <tr>
                  <Th>Paciente</Th>
                  <Th>Área</Th>
                  <Th>Diagnóstico</Th>
                  <Th>Protocolo</Th>
                  <Th>Médico</Th>
                  <Th>Próximo</Th>
                  <Th>Status</Th>
                  <Th>Mês/Ano</Th>
                </tr>
              )}
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={colCount} className="p-10 text-center text-muted-foreground">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#4E7D32]" />
                    Carregando relatório...
                  </td>
                </tr>
              )}
              {isError && !isLoading && (
                <tr>
                  <td colSpan={colCount} className="p-10 text-center text-danger">
                    Não foi possível carregar o relatório. Confira a conexão e tente de novo.
                  </td>
                </tr>
              )}
              {empty && !isError && (
                <tr>
                  <td colSpan={colCount} className="p-10 text-center">
                    <p className="font-medium text-foreground">Nenhum resultado para esses filtros.</p>
                    {chips.length > 0 && (
                      <button
                        type="button"
                        onClick={clearAll}
                        className="mt-1 text-sm font-medium text-[#3F6828] underline-offset-4 hover:underline"
                      >
                        Limpar filtros
                      </button>
                    )}
                  </td>
                </tr>
              )}

              {mode === 'pacientes' &&
                groups.map((g) => (
                  <tr key={g.key} className="group">
                    <Td className="min-w-[220px]">
                      <span className="font-medium text-foreground">{g.name}</span>
                      {g.medicalRecord && (
                        <span className="block text-xs tabular-nums text-muted-foreground">Pront. {g.medicalRecord}</span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {g.specialties.map((s) => (
                          <SpecialtyTag key={s} value={s} />
                        ))}
                      </div>
                    </Td>
                    <Td className="min-w-[150px]">{g.diagnoses.join(', ') || '—'}</Td>
                    <Td className="max-w-[260px]">
                      <span className="line-clamp-2" title={g.protocols.join(', ')}>
                        {g.protocols.join(', ') || '—'}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap">{g.doctors.join(', ') || '—'}</Td>
                    <Td className="text-right tabular-nums">{g.records}</Td>
                    <Td className="whitespace-nowrap">
                      <span className="text-foreground">{getStatusMeta(g.latest.status).label}</span>
                      <span className="block text-xs tabular-nums text-muted-foreground">{monthYear(g.latest)}</span>
                    </Td>
                  </tr>
                ))}

              {mode === 'registros' &&
                rows.map((r) => (
                  <tr key={r.id} className="group">
                    <Td className="min-w-[220px]">
                      <span className="font-medium text-foreground">{r.patientName}</span>
                      {r.medicalRecord && (
                        <span className="block text-xs tabular-nums text-muted-foreground">Pront. {r.medicalRecord}</span>
                      )}
                    </Td>
                    <Td>
                      <SpecialtyTag value={r.diagnosisSpecialty} />
                    </Td>
                    <Td>{r.diagnosisName ?? '—'}</Td>
                    <Td>{r.protocolName ?? '—'}</Td>
                    <Td className="whitespace-nowrap">{r.doctorName ?? '—'}</Td>
                    <Td className="whitespace-nowrap tabular-nums">{formatDate(r.nextTreatmentDate)}</Td>
                    <Td className="whitespace-nowrap">{getStatusMeta(r.status).label}</Td>
                    <Td className="whitespace-nowrap tabular-nums">{monthYear(r)}</Td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function SpecialtySplit({ counts, total }: { counts: Record<Specialty, number>; total: number }) {
  const parts = SPECIALTIES.filter((s) => counts[s.value] > 0);
  const sum = parts.reduce((acc, s) => acc + counts[s.value], 0) || 1;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      <div
        className="flex h-1.5 w-40 overflow-hidden rounded-full bg-[#EDF0F3]"
        role="img"
        aria-label={parts.map((s) => `${s.label}: ${counts[s.value]}`).join(', ')}
      >
        {parts.map((s) => (
          <span key={s.value} className={s.dot} style={{ width: `${(counts[s.value] / sum) * 100}%` }} />
        ))}
      </div>
      {parts.map((s) => (
        <span key={s.value} className="inline-flex items-center gap-1.5 text-[12.5px] text-[#4A5563]">
          <SpecialtyDot value={s.value} />
          {s.short}
          <span className="font-semibold tabular-nums text-foreground">{counts[s.value]}</span>
        </span>
      ))}
      {parts.length > 1 && sum > total && (
        <span className="text-[11.5px] text-muted-foreground">(paciente em mais de uma área conta em cada uma)</span>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <span className="block text-xs font-medium text-[#5B6776]">{label}</span>
      {children}
    </div>
  );
}

function Th({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        'sticky top-0 z-10 whitespace-nowrap border-b border-[#E5E9EF] bg-[#F8FAFB] px-4 py-2.5 text-left text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#5B6776]',
        className,
      )}
    >
      {children}
    </th>
  );
}

function Td({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <td
      className={cn(
        'border-b border-[#EEF1F4] px-4 py-2.5 align-top text-[#2B3542] transition-colors group-hover:bg-[#F7F9FA]',
        className,
      )}
    >
      {children}
    </td>
  );
}

function FilterSelect({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  ariaLabel: string;
}) {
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
