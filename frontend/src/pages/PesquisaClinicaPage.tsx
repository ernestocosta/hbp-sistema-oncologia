import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Eye, Search, Loader2 } from 'lucide-react';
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
type PcRecord = {
  id: string; patient_id: string; patient_name: string; medical_record: string | null;
  estudo: string | null;
  diagnosis_id: string | null; diagnosis_name: string | null;
  doctor_id: string | null; doctor_name: string | null;
  status_atual: string | null;
  atividades: string | null;
  cd_atendimento_mv?: string | null;
  cd_cid_mv?: string | null;
  diagnosis_mv?: string | null;
  doctor_mv?: string | null;
  especialidade_mv?: string | null;
};

/** Resposta de GET /pesquisa-clinica/attendance/:nr */
type AtendimentoPC = {
  atendimento: string;
  paciente: string;
  cd_paciente: string | null;
  dt_nascimento: string | null;
  cd_cid: string | null;
  diagnostico: string | null;
  medico: string | null;
  especialidade: string | null;
  dt_atendimento: string | null;
  diagnosisId: string | null;
  doctorId: string | null;
  patientId: string | null;
};

/** Valor do Select quando o diagnóstico/médico usado é o que veio do SoulMV. */
const MV_OPT = '__mv__';

function useDiagnoses() {
  return useQuery<CatItem[]>({
    queryKey: ['pc-diagnoses'],
    queryFn: () => api<CatItem[]>('/catalogs/diagnoses?onlyActive=true'),
  });
}
function useDoctors() {
  return useQuery<CatItem[]>({
    queryKey: ['pc-doctors'],
    queryFn: () => api<CatItem[]>('/catalogs/doctors?onlyActive=true'),
  });
}

function fmtMvDate(v: string | null | undefined) {
  if (!v) return null;
  const [a, m, d] = v.slice(0, 10).split('-');
  return a && m && d ? d + '/' + m + '/' + a : v;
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
  estudo: string;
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
// sistema puxa paciente, prontuário, diagnóstico (CID) e médico. Estudo,
// Status Atual e Atividades são preenchidos pela equipe.
function PcForm({
  initial, onSave, onCancel,
}: {
  initial?: Partial<PcRecord>;
  onSave: (data: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const isNew = !initial?.id;
  const [form, setForm] = useState<FormState>({
    patient_id: initial?.patient_id ?? '',
    patient_name: initial?.patient_name ?? '',
    medical_record: initial?.medical_record ?? '',
    birth_date: '',
    estudo: initial?.estudo ?? '',
    diagnosis_id: initial?.diagnosis_id ?? null,
    doctor_id: initial?.doctor_id ?? null,
    status_atual: initial?.status_atual ?? '',
    atividades: initial?.atividades ?? '',
    cd_atendimento_mv: initial?.cd_atendimento_mv ?? '',
    cd_cid_mv: initial?.cd_cid_mv ?? null,
    diagnosis_mv: initial?.diagnosis_mv ?? null,
    doctor_mv: initial?.doctor_mv ?? null,
    especialidade_mv: initial?.especialidade_mv ?? null,
  });
  const [modoSelecao, setModoSelecao] = useState(false);
  const [buscando, setBuscando] = useState(false);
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
      const d = await api<AtendimentoPC>('/pesquisa-clinica/attendance/' + nr);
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
      setDtAtendimento(d.dt_atendimento);
      toast.success('Atendimento encontrado no SoulMV');
    } catch (err) {
      toast.error((err as Error)?.message || 'Atendimento não encontrado no SoulMV');
    } finally {
      setBuscando(false);
    }
  }

  async function handleSubmit() {
    if (!temPaciente) {
      toast.error(modoSelecao || !isNew ? 'Selecione um paciente' : 'Busque o paciente pelo atendimento SoulMV');
      return;
    }
    const payload: Record<string, unknown> = {
      estudo: form.estudo,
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
      {isNew && !modoSelecao ? (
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
          {dtAtendimento && (
            <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-lg border border-[#E5E9EF] bg-[#F5F7FA] px-3 py-2 text-xs text-muted-foreground">
              {dtAtendimento && <span>Atendimento em <b className="text-foreground">{fmtMvDate(dtAtendimento)}</b></span>}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <PatientSelector
            selectedPatientId={form.patient_id}
            selectedPatientName={initial?.patient_name ?? ''}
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

        {/* Estudo */}
        <div className="col-span-2">
          <Label className="text-xs text-muted-foreground">Estudo</Label>
          <Input className="mt-1" placeholder="Nome do estudo/protocolo de pesquisa"
            value={form.estudo}
            onChange={(e) => set('estudo', e.target.value)} />
        </div>

        {/* Especialidade (preenchida pela equipe) */}
        <div className="col-span-2">
          <Label className="text-xs text-muted-foreground">Especialidade</Label>
          <Input className="mt-1" placeholder="ex: Dermatologia, Reumatologia"
            value={form.especialidade_mv ?? ''}
            onChange={(e) => set('especialidade_mv', e.target.value || null)} />
        </div>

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
          placeholder="Atividades realizadas, condutas, evolução..." />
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
export function PesquisaClinicaPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<PcRecord | null>(null);
  const [viewing, setViewing] = useState<PcRecord | null>(null);
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page), pageSize: '50' });
  if (search) params.set('search', search);

  const { data, isLoading } = useQuery<{ data: PcRecord[]; total: number }>({
    queryKey: ['pesquisa-clinica', search, page],
    queryFn: () => api('/pesquisa-clinica?' + params.toString()),
  });

  function refresh() { qc.invalidateQueries({ queryKey: ['pesquisa-clinica'] }); }

  async function handleSave(formData: Record<string, unknown>, id?: string) {
    if (id) {
      await api('/pesquisa-clinica/' + id, { method: 'PUT', body: formData });
      toast.success('Registro atualizado');
      setEditing(null);
    } else {
      await api('/pesquisa-clinica', { method: 'POST', body: formData });
      toast.success('Registro criado');
      setCreating(false);
    }
    refresh();
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este registro?')) return;
    try {
      await api('/pesquisa-clinica/' + id, { method: 'DELETE' });
      toast.success('Registro excluído');
      refresh();
    } catch (err) {
      toast.error((err as Error)?.message || 'Erro ao excluir registro');
    }
  }

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Pesquisa Clínica"
        description="Pacientes participantes de estudos de pesquisa clínica, cadastrados pelo número do atendimento SoulMV."
      />

      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px] space-y-1">
              <Label className="text-xs text-muted-foreground">Buscar paciente</Label>
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input className="pl-8" placeholder="Nome, prontuário, atendimento ou estudo..." value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
              </div>
            </div>
            <Button className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white" onClick={() => setCreating(true)}>
              <Plus className="mr-2 h-4 w-4" /> Novo Registro
            </Button>
          </div>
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
                      {['Paciente', 'Prontuário', 'Estudo', 'Diagnóstico Principal', 'Status Atual', 'Atividades', 'Médico Responsável', 'Ações'].map((h) => (
                        <th key={h} className="text-left py-2 px-3 font-semibold text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data?.data.map((r) => (
                      <tr key={r.id} className="border-b hover:bg-muted/30">
                        <td className="py-2 px-3 font-medium">{r.patient_name}</td>
                        <td className="py-2 px-3">{r.medical_record ?? '—'}</td>
                        <td className="py-2 px-3">{r.estudo || '—'}</td>
                        <td className="py-2 px-3">{r.diagnosis_name ?? '—'}</td>
                        <td className="py-2 px-3">{r.status_atual || '—'}</td>
                        <td className="py-2 px-3 max-w-[240px] truncate" title={r.atividades ?? ''}>{r.atividades || '—'}</td>
                        <td className="py-2 px-3">{r.doctor_name ?? '—'}</td>
                        <td className="py-2 px-3">
                          <div className="flex gap-1">
                            <Button size="icon" variant="ghost" title="Ver" onClick={() => setViewing(r)}><Eye className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" title="Editar" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" title="Excluir" className="text-red-500 hover:text-red-700"
                              onClick={() => handleDelete(r.id)}><Trash2 className="h-4 w-4" /></Button>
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
              {data && data.total > 50 && (
                <div className="flex justify-between items-center mt-3 text-sm text-muted-foreground">
                  <span>Total: {data.total} registros</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                    <span className="py-1">Pág. {page}</span>
                    <Button size="sm" variant="outline" disabled={page * 50 >= data.total} onClick={() => setPage((p) => p + 1)}>Próxima</Button>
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
                  ['Paciente', viewing.patient_name],
                  ['Prontuário', viewing.medical_record],
                  ['Atendimento SoulMV', viewing.cd_atendimento_mv ?? null],
                  ['Estudo', viewing.estudo],
                  ['Diagnóstico Principal', viewing.diagnosis_name],
                  ['Status Atual', viewing.status_atual],
                  ['Médico Responsável', viewing.doctor_name],
                  ['Especialidade', viewing.especialidade_mv ?? null],
                ] as [string, string | null][]
              ).map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-medium">{value || '—'}</p>
                </div>
              ))}
              <div className="col-span-2">
                <p className="text-xs text-muted-foreground">Atividades</p>
                <p className="font-medium whitespace-pre-wrap">{viewing.atividades || '—'}</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Criar */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo Registro — Pesquisa Clínica</DialogTitle>
            <p className="text-sm text-muted-foreground">Digite o atendimento SoulMV: paciente e prontuário são puxados automaticamente. Especialidade e médico responsável são preenchidos por você.</p>
          </DialogHeader>
          {creating && <PcForm onSave={(d) => handleSave(d)} onCancel={() => setCreating(false)} />}
        </DialogContent>
      </Dialog>

      {/* Editar */}
      <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Registro</DialogTitle>
          </DialogHeader>
          {editing && (
            <PcForm initial={editing} onSave={(d) => handleSave(d, editing.id)} onCancel={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
