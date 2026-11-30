import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Eye, Search, AlertTriangle, Loader2, CalendarClock } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { PatientSelector } from '@/components/PatientSelector';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

type CatItem = { id: string; name: string };

type OeRecord = {
  id: string;
  origem: 'MV' | 'MANUAL';
  patientId: string | null;
  patientName: string;
  medicalRecord: string | null;
  especialidade: string | null;
  statusAtual: string | null;
  dataSolicitacao: string | null;
  atividades: string | null;
  diagnosisId: string | null;
  diagnosisName: string | null;
  doctorId: string | null;
  doctorName: string | null;
  cdAtendimentoMv?: string | null;
  cdCidMv?: string | null;
  diagnosisMv?: string | null;
  doctorMv?: string | null;
};

type OeResponse = {
  data: OeRecord[];
  total: number;
  totalMV: number;
  totalManual: number;
  mvIndisponivel: boolean;
};

/** Resposta de GET /outras-especialidades/attendance/:nr */
type AtendimentoOE = {
  atendimento: string;
  paciente: string;
  cd_paciente: string | null;
  dt_nascimento: string | null;
  cd_cid: string | null;
  diagnostico: string | null;
  medico: string | null;
  especialidade: string | null;
  dt_atendimento: string | null;
  proximo_agendamento: string | null;
  diagnosisId: string | null;
  doctorId: string | null;
  patientId: string | null;
};

const PAGE_SIZE = 50;
/** Valor do Select quando o diagnóstico/médico usado é o que veio do SoulMV. */
const MV_OPT = '__mv__';

function useDiagnoses() {
  return useQuery<CatItem[]>({
    queryKey: ['oe-diagnoses'],
    queryFn: () => api<CatItem[]>('/catalogs/diagnoses?onlyActive=true'),
  });
}
function useDoctors() {
  return useQuery<CatItem[]>({
    queryKey: ['oe-doctors'],
    queryFn: () => api<CatItem[]>('/catalogs/doctors?onlyActive=true'),
  });
}

function formatDate(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('pt-BR');
}

/** 'YYYY-MM-DD' ou 'YYYY-MM-DD HH:MI' -> 'DD/MM/YYYY[ HH:MI]' */
function fmtMvDate(v: string | null | undefined) {
  if (!v) return null;
  const [data, hora] = v.split(' ');
  const [a, m, d] = data.split('-');
  if (!a || !m || !d) return v;
  return d + '/' + m + '/' + a + (hora ? ' ' + hora : '');
}

function OrigemBadge({ origem }: { origem: OeRecord['origem'] }) {
  return origem === 'MV' ? (
    <span className="inline-flex rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">SoulMV</span>
  ) : (
    <span className="inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Manual</span>
  );
}

function ReadOnlyField({ label, value, placeholder }: { label: string; value: string; placeholder?: string }) {
  return (
    <div>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Input className="mt-1 cursor-not-allowed bg-muted" readOnly value={value} placeholder={placeholder} />
    </div>
  );
}

type FormState = {
  patient_id: string;
  patient_name: string;
  medical_record: string;
  birth_date: string;
  diagnosis_id: string | null;
  doctor_id: string | null;
  status_atual: string;
  atividades: string;
  cd_atendimento_mv: string;
  cd_cid_mv: string | null;
  diagnosis_mv: string | null;
  doctor_mv: string | null;
  especialidade_mv: string | null;
};

// ─── Formulário ───────────────────────────────────────────────────────────────
// Novo registro: igual à aba Pacientes — digita o atendimento SoulMV e o
// sistema puxa paciente, prontuário, diagnóstico (CID) e médico. Status Atual
// e Atividades são preenchidos pela enfermagem.
function OeForm({
  initial, onSave, onCancel, fixedPatient,
}: {
  initial?: OeRecord;
  /** Linha automática do SoulMV: paciente fixo, sem seletor. */
  fixedPatient?: boolean;
  onSave: (data: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const isNew = !initial;
  const [form, setForm] = useState<FormState>({
    patient_id: initial?.patientId ?? '',
    patient_name: initial?.patientName ?? '',
    medical_record: initial?.medicalRecord ?? '',
    birth_date: '',
    diagnosis_id: initial?.diagnosisId ?? null,
    doctor_id: initial?.doctorId ?? null,
    status_atual: initial?.statusAtual ?? '',
    atividades: initial?.atividades ?? '',
    cd_atendimento_mv: initial?.cdAtendimentoMv ?? '',
    cd_cid_mv: initial?.cdCidMv ?? null,
    diagnosis_mv: initial?.diagnosisMv ?? null,
    doctor_mv: initial?.doctorMv ?? null,
    especialidade_mv: initial?.origem === 'MANUAL' ? initial.especialidade : null,
  });
  // Novo registro começa pelo atendimento; "Selecionar paciente cadastrado" é o fallback.
  const [modoSelecao, setModoSelecao] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [proximoAgendamento, setProximoAgendamento] = useState<string | null>(null);
  const [dtAtendimento, setDtAtendimento] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const diagnoses = useDiagnoses();
  const doctors = useDoctors();

  function set<K extends keyof FormState>(k: K, v: FormState[K]) { setForm((f) => ({ ...f, [k]: v })); }

  const diagMvLabel = form.diagnosis_mv
    ? (form.cd_cid_mv ? form.cd_cid_mv + ' - ' : '') + form.diagnosis_mv
    : null;
  const diagValue = form.diagnosis_id || (diagMvLabel ? MV_OPT : 'none');
  const docValue = form.doctor_id || (form.doctor_mv ? MV_OPT : 'none');
  const temPaciente = Boolean(form.patient_id || form.patient_name.trim());

  async function buscarAtendimento() {
    const nr = form.cd_atendimento_mv.trim().replace(/\D/g, '');
    if (!nr) { toast.error('Informe o número do atendimento SoulMV'); return; }
    setBuscando(true);
    try {
      const d = await api<AtendimentoOE>('/outras-especialidades/attendance/' + nr);
      setForm((f) => ({
        ...f,
        patient_id: d.patientId ?? '',
        patient_name: d.paciente || '',
        medical_record: d.cd_paciente ?? '',
        birth_date: d.dt_nascimento ?? '',
        cd_atendimento_mv: d.atendimento || nr,
        cd_cid_mv: d.cd_cid,
        diagnosis_mv: d.diagnostico,
        // Médico e especialidade são informados pela equipe (pacientes externos
        // vêm com médicos de outros hospitais) — igual à aba Pacientes.
        diagnosis_id: d.diagnosisId,
      }));
      setProximoAgendamento(d.proximo_agendamento);
      setDtAtendimento(d.dt_atendimento);
      toast.success('Atendimento encontrado no SoulMV');
    } catch (err) {
      toast.error((err as Error)?.message || 'Atendimento não encontrado no SoulMV');
    } finally {
      setBuscando(false);
    }
  }

  async function handleSubmit() {
    if (!fixedPatient && !temPaciente) {
      toast.error(modoSelecao ? 'Selecione um paciente' : 'Busque o paciente pelo atendimento SoulMV');
      return;
    }
    const payload: Record<string, unknown> = {
      diagnosis_id: form.diagnosis_id,
      doctor_id: form.doctor_id,
      status_atual: form.status_atual,
      atividades: form.atividades,
      cd_atendimento_mv: form.cd_atendimento_mv.trim() || null,
      cd_cid_mv: form.cd_cid_mv,
      diagnosis_mv: form.diagnosis_mv,
      doctor_mv: form.doctor_mv,
      especialidade_mv: form.especialidade_mv,
    };
    if (form.patient_id) {
      payload.patient_id = form.patient_id;
    } else {
      payload.patient = {
        name: form.patient_name.trim(),
        medical_record: form.medical_record || null,
        birth_date: form.birth_date || null,
        soulmv_attendance: form.cd_atendimento_mv.trim() || null,
      };
    }
    setSaving(true);
    try {
      await onSave(payload);
    } catch (err) {
      toast.error((err as Error)?.message || 'Erro ao salvar registro');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-2">

      {/* Paciente */}
      {fixedPatient ? (
        <div>
          <Label className="text-xs text-muted-foreground">Paciente</Label>
          <p className="mt-1 font-medium">{initial?.patientName} — Prontuário {initial?.medicalRecord ?? '—'}</p>
        </div>
      ) : isNew && !modoSelecao ? (
        <div className="space-y-4">
          <div>
            <Label className="text-xs text-muted-foreground">Atendimento SoulMV *</Label>
            <div className="mt-1 flex gap-2">
              <Input
                value={form.cd_atendimento_mv}
                onChange={(e) => set('cd_atendimento_mv', e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscarAtendimento(); } }}
                placeholder="Digite o número do atendimento"
                inputMode="numeric"
              />
              <Button type="button" variant="outline" onClick={buscarAtendimento}
                disabled={buscando || !form.cd_atendimento_mv.trim()} title="Buscar atendimento no SoulMV">
                {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              </Button>
            </div>
            <button type="button" className="mt-1.5 text-xs font-medium text-[#4E7D32] hover:underline"
              onClick={() => setModoSelecao(true)}>
              Sem atendimento no MV? Selecionar paciente já cadastrado
            </button>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <ReadOnlyField label="Paciente" value={form.patient_name} placeholder="Preenchido pelo SoulMV" />
            <ReadOnlyField label="Prontuário" value={form.medical_record} placeholder="Preenchido pelo SoulMV" />
          </div>
          {(dtAtendimento || proximoAgendamento) && (
            <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-lg border border-[#E5E9EF] bg-[#F5F7FA] px-3 py-2 text-xs text-muted-foreground">
              {dtAtendimento && <span>Atendimento em <b className="text-foreground">{fmtMvDate(dtAtendimento)}</b></span>}
              {proximoAgendamento && (
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="h-3.5 w-3.5" /> Próximo agendamento: <b className="text-foreground">{fmtMvDate(proximoAgendamento)}</b>
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <PatientSelector
            selectedPatientId={form.patient_id}
            selectedPatientName={initial?.patientName ?? ''}
            onSelect={(id, name) => setForm((f) => ({ ...f, patient_id: id, patient_name: name }))}
          />
          {isNew && (
            <button type="button" className="text-xs font-medium text-[#4E7D32] hover:underline"
              onClick={() => { setModoSelecao(false); setForm((f) => ({ ...f, patient_id: '', patient_name: '' })); }}>
              Voltar para busca pelo atendimento SoulMV
            </button>
          )}
          {!isNew && form.cd_atendimento_mv && (
            <p className="text-xs text-muted-foreground">Atendimento SoulMV: {form.cd_atendimento_mv}</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-4">

        {/* Especialidade (preenchida pela equipe) */}
        {!fixedPatient && (
          <div className="col-span-2">
            <Label className="text-xs text-muted-foreground">Especialidade</Label>
            <Input className="mt-1" placeholder="ex: Dermatologia, Reumatologia"
              value={form.especialidade_mv ?? ''}
              onChange={(e) => set('especialidade_mv', e.target.value || null)} />
          </div>
        )}

        {/* Diagnóstico Principal */}
        <div>
          <Label className="text-xs text-muted-foreground">Diagnóstico Principal</Label>
          <Select value={diagValue} onValueChange={(v) => set('diagnosis_id', v === 'none' || v === MV_OPT ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar diagnóstico" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar diagnóstico</SelectItem>
              {diagMvLabel && <SelectItem value={MV_OPT}>{diagMvLabel} (SoulMV)</SelectItem>}
              {diagnoses.data?.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Médico Responsável */}
        <div>
          <Label className="text-xs text-muted-foreground">Médico Responsável</Label>
          <Select value={docValue} onValueChange={(v) => set('doctor_id', v === 'none' || v === MV_OPT ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar médico" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar médico</SelectItem>
              {form.doctor_mv && <SelectItem value={MV_OPT}>{form.doctor_mv} (SoulMV)</SelectItem>}
              {doctors.data?.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Status Atual */}
        <div className="col-span-2">
          <Label className="text-xs text-muted-foreground">Status Atual</Label>
          <Input className="mt-1" placeholder="ex: Em acompanhamento"
            value={form.status_atual}
            onChange={(e) => set('status_atual', e.target.value)} />
        </div>
      </div>

      {/* Atividades */}
      <div>
        <Label className="text-xs text-muted-foreground">Atividades</Label>
        <Textarea className="mt-1" rows={4} value={form.atividades}
          onChange={(e) => set('atividades', e.target.value)}
          placeholder="Atividades realizadas, condutas, evolução, local de acompanhamento..." />
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>Cancelar</Button>
        <Button onClick={handleSubmit} disabled={saving} className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white">
          {saving ? 'Salvando...' : 'Salvar'}
        </Button>
      </DialogFooter>
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────
// Modelo híbrido: pacientes não oncológicos (dermato, reumato...) automáticos
// do SoulMV (somente leitura) + cadastros manuais pelo atendimento SoulMV
// (casos fora da busca automática, ex.: acompanhamento em outro hospital),
// que podem ser criados, editados e excluídos.
export function OutrasEspecialidadesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<OeRecord | null>(null);
  const [viewing, setViewing] = useState<OeRecord | null>(null);
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (search) params.set('search', search);

  const { data, isLoading } = useQuery<OeResponse>({
    queryKey: ['outras-especialidades', search, page],
    queryFn: () => api<OeResponse>('/outras-especialidades?' + params.toString()),
  });

  function refresh() { qc.invalidateQueries({ queryKey: ['outras-especialidades'] }); }

  async function handleSave(formData: Record<string, unknown>, record?: OeRecord) {
    if (record) {
      // Linha do SoulMV: o ajuste fica salvo no sistema (o MV não é alterado).
      const url = record.origem === 'MV'
        ? '/outras-especialidades/mv/' + record.medicalRecord
        : '/outras-especialidades/' + record.id;
      await api(url, { method: 'PUT', body: formData });
      toast.success('Registro atualizado');
      setEditing(null);
    } else {
      await api('/outras-especialidades', { method: 'POST', body: formData });
      toast.success('Registro criado');
      setCreating(false);
    }
    refresh();
  }

  async function handleDelete(record: OeRecord) {
    const mv = record.origem === 'MV';
    if (!confirm(mv ? 'Remover este paciente da lista? (o SoulMV não é alterado)' : 'Excluir este registro?')) return;
    try {
      await api(
        mv ? '/outras-especialidades/mv/' + record.medicalRecord : '/outras-especialidades/' + record.id,
        { method: 'DELETE' },
      );
      toast.success('Registro excluído');
      refresh();
    } catch (err) {
      toast.error((err as Error)?.message || 'Erro ao excluir registro');
    }
  }

  const totalMV = data?.totalMV ?? 0;

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Outras Especialidades Médica"
        description="Pacientes não oncológicos acompanhados pela unidade (ex.: dermatologia, reumatologia), cadastrados pelo número do atendimento SoulMV. Pacientes oncológicos ficam na aba Pacientes."
      />

      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px] space-y-1">
              <Label className="text-xs text-muted-foreground">Buscar paciente</Label>
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input className="pl-8" placeholder="Nome, prontuário ou atendimento..." value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
              </div>
            </div>
            <Button className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white" onClick={() => setCreating(true)}>
              <Plus className="mr-2 h-4 w-4" /> Novo Registro
            </Button>
          </div>
          {data?.mvIndisponivel && (
            <div className="mt-3 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <AlertTriangle className="h-4 w-4" />
              Não foi possível consultar o SoulMV agora — exibindo apenas os registros manuais.
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4">
          {isLoading ? (
            <div className="flex justify-center py-10">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#4E7D32] border-t-transparent" />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      {['Origem', 'Paciente', 'Prontuário', 'Diagnóstico Principal', 'Status Atual', 'Atividades', 'Médico Responsável', 'Ações'].map((h) => (
                        <th key={h} className="text-left py-2 px-3 font-semibold text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data?.data.map((r) => (
                      <tr key={r.origem + '-' + r.id} className="border-b hover:bg-muted/30">
                        <td className="py-2 px-3"><OrigemBadge origem={r.origem} /></td>
                        <td className="py-2 px-3 font-medium">{r.patientName}</td>
                        <td className="py-2 px-3">{r.medicalRecord ?? '—'}</td>
                        <td className="py-2 px-3">{r.diagnosisName ?? '—'}</td>
                        <td className="py-2 px-3">{r.statusAtual ?? '—'}</td>
                        <td className="py-2 px-3 max-w-[240px] truncate" title={r.atividades ?? ''}>{r.atividades ?? '—'}</td>
                        <td className="py-2 px-3">{r.doctorName ?? '—'}</td>
                        <td className="py-2 px-3">
                          <div className="flex gap-1">
                            <Button size="icon" variant="ghost" onClick={() => setViewing(r)}><Eye className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" title="Editar" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" title={r.origem === 'MV' ? 'Remover da lista' : 'Excluir'} className="text-red-500 hover:text-red-700"
                              onClick={() => handleDelete(r)}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!data?.data.length && (
                      <tr><td colSpan={8} className="py-10 text-center text-muted-foreground">Nenhum registro encontrado</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {data && totalMV > PAGE_SIZE && (
                <div className="flex justify-between items-center mt-3 text-sm text-muted-foreground">
                  <span>Total: {data.total} registros ({data.totalManual} manuais + {totalMV} do SoulMV)</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                    <span className="py-1">Pág. {page}</span>
                    <Button size="sm" variant="outline" disabled={page * PAGE_SIZE >= totalMV} onClick={() => setPage((p) => p + 1)}>Próxima</Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Visualizar */}
      <Dialog open={!!viewing} onOpenChange={() => setViewing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Detalhes</DialogTitle></DialogHeader>
          {viewing && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              {(
                [
                  ['Origem', viewing.origem === 'MV' ? 'SoulMV (automático)' : 'Cadastro manual'],
                  ['Paciente', viewing.patientName],
                  ['Prontuário', viewing.medicalRecord],
                  ['Atendimento SoulMV', viewing.cdAtendimentoMv ?? null],
                  ['Especialidade', viewing.especialidade],
                  ['Diagnóstico Principal', viewing.diagnosisName],
                  ['Status Atual', viewing.statusAtual],
                  ['Médico Responsável', viewing.doctorName],
                  [viewing.origem === 'MV' ? 'Último atendimento na unidade' : 'Data do cadastro', formatDate(viewing.dataSolicitacao)],
                ] as [string, string | null][]
              ).map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-medium">{value ?? '—'}</p>
                </div>
              ))}
              <div className="col-span-2">
                <p className="text-xs text-muted-foreground">Atividades</p>
                <p className="font-medium whitespace-pre-wrap">{viewing.atividades ?? '—'}</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Criar */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo Registro — Outras Especialidades</DialogTitle>
            <p className="text-sm text-muted-foreground">Digite o atendimento SoulMV: paciente e prontuário são puxados automaticamente. Especialidade e médico responsável são preenchidos por você.</p>
          </DialogHeader>
          {creating && <OeForm onSave={(d) => handleSave(d)} onCancel={() => setCreating(false)} />}
        </DialogContent>
      </Dialog>

      {/* Editar */}
      <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Registro</DialogTitle>
          </DialogHeader>
          {editing && (
            <OeForm initial={editing} fixedPatient={editing.origem === 'MV'} onSave={(d) => handleSave(d, editing)} onCancel={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
