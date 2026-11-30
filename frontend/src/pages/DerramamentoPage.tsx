import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Eye, Search, BarChart2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { fmtDateBR } from '@/lib/utils';
import { PageHeader } from '@/components/PageHeader';
import { PatientSelector } from '@/components/PatientSelector';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, Legend,
} from 'recharts';

type CatItem = { id: string; nome: string; active: boolean };
type DerRecord = {
  id: string; patient_id: string; patient_name: string; medical_record: string | null;
  data_derramamento: string;
  setor_id: string | null; setor_nome: string | null;
  medicamento_id: string | null; medicamento_nome: string | null;
  volume_estimado: string | null;
  causa_id: string | null; causa_nome: string | null;
  atingiu_profissional: boolean;
  atingiu_paciente: boolean;
  conduta_id: string | null; conduta_nome: string | null;
  observacao: string | null;
  causa_texto: string | null;
  conduta_texto: string | null;
};
type DashData = {
  total: number;
  porMes: { mes: string; total: number }[];
  porMedicamento: { nome: string; total: number }[];
  porCausa: { nome: string; total: number }[];
  atingiuProfissional: number;
  atingiuPaciente: number;
};

const COLORS = ['#4E7D32', '#89B36A', '#6E9B4F', '#A8D080', '#2D5A1B', '#C5E5A0', '#1A3D0A', '#D4F0A0'];

function useCat(table: string) {
  return useQuery<CatItem[]>({
    queryKey: ['der-cat', table],
    queryFn: () => api<CatItem[]>(`/ext-catalogs/${table}?onlyActive=true`),
  });
}

// ─── Formulário ───────────────────────────────────────────────────────────────
function DerForm({
  initial, onSave, onCancel,
}: {
  initial?: Partial<DerRecord>;
  onSave: (data: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<Record<string, unknown>>({
    patient_id: initial?.patient_id ?? '',
    data_derramamento: (initial?.data_derramamento ?? '').slice(0, 10),
    setor_id: initial?.setor_id ?? null,
    medicamento_id: initial?.medicamento_id ?? null,
    volume_estimado: initial?.volume_estimado ?? '',
    causa_texto: initial?.causa_texto ?? initial?.causa_nome ?? '',
    atingiu_profissional: initial?.atingiu_profissional ?? false,
    atingiu_paciente: initial?.atingiu_paciente ?? false,
    conduta_texto: initial?.conduta_texto ?? initial?.conduta_nome ?? '',
    observacao: initial?.observacao ?? '',
  });
  const [saving, setSaving] = useState(false);

  const setores = useCat('der_setores');
  const meds = useCat('der_medicamentos');

  function set(k: string, v: unknown) { setForm((f) => ({ ...f, [k]: v })); }
  function selVal(v: unknown) { return (v as string) || 'none'; }

  async function handleSubmit() {
    if (!form.patient_id) { toast.error('Selecione um paciente'); return; }
    if (!form.data_derramamento) { toast.error('Informe a data'); return; }
    setSaving(true);
    try { await onSave(form); } finally { setSaving(false); }
  }

  return (
    <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-2">

      {/* Paciente */}
      <PatientSelector
        selectedPatientId={form.patient_id as string}
        selectedPatientName={initial?.patient_name ?? ''}
        onSelect={(id) => set('patient_id', id)}
      />

      {/* Grade 2 colunas */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-4">

        {/* Data */}
        <div>
          <Label className="text-xs text-muted-foreground">Data do Derramamento *</Label>
          <Input className="mt-1" type="date" value={form.data_derramamento as string}
            onChange={(e) => set('data_derramamento', e.target.value)} />
        </div>

        {/* Setor/Unidade */}
        <div>
          <Label className="text-xs text-muted-foreground">Setor/Unidade</Label>
          <Select value={selVal(form.setor_id)} onValueChange={(v) => set('setor_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar setor" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar setor</SelectItem>
              {setores.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Medicamento */}
        <div>
          <Label className="text-xs text-muted-foreground">Medicamento</Label>
          <Select value={selVal(form.medicamento_id)} onValueChange={(v) => set('medicamento_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar medicamento" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar medicamento</SelectItem>
              {meds.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Volume Estimado */}
        <div>
          <Label className="text-xs text-muted-foreground">Volume Estimado</Label>
          <Input className="mt-1" placeholder="ex: 50 mL"
            value={form.volume_estimado as string}
            onChange={(e) => set('volume_estimado', e.target.value)} />
        </div>

        {/* Causa do Derramamento */}
        <div className="col-span-2">
          <Label className="text-xs text-muted-foreground">Causa do Derramamento</Label>
          <Textarea className="mt-1" rows={2} value={(form.causa_texto as string) ?? ''}
            onChange={(e) => set('causa_texto', e.target.value)}
            placeholder="Descreva a causa do derramamento" />
        </div>

        {/* Conduta */}
        <div className="col-span-2">
          <Label className="text-xs text-muted-foreground">Conduta</Label>
          <Textarea className="mt-1" rows={2} value={(form.conduta_texto as string) ?? ''}
            onChange={(e) => set('conduta_texto', e.target.value)}
            placeholder="Descreva a conduta adotada" />
        </div>

        {/* Atingiu Profissional */}
        <div>
          <Label className="text-xs text-muted-foreground">Atingiu o Profissional?</Label>
          <Select
            value={form.atingiu_profissional ? 'sim' : 'nao'}
            onValueChange={(v) => set('atingiu_profissional', v === 'sim')}
          >
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="nao">NÃO</SelectItem>
              <SelectItem value="sim">SIM</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Atingiu Paciente */}
        <div>
          <Label className="text-xs text-muted-foreground">Atingiu o Paciente?</Label>
          <Select
            value={form.atingiu_paciente ? 'sim' : 'nao'}
            onValueChange={(v) => set('atingiu_paciente', v === 'sim')}
          >
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="nao">NÃO</SelectItem>
              <SelectItem value="sim">SIM</SelectItem>
            </SelectContent>
          </Select>
        </div>

      </div>

      {/* Observação */}
      <div>
        <Label className="text-xs text-muted-foreground">Observação</Label>
        <Textarea className="mt-1" rows={3} value={form.observacao as string}
          onChange={(e) => set('observacao', e.target.value)}
          placeholder="Notas adicionais, intercorrências, etc." />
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

// ─── Aba Lista ────────────────────────────────────────────────────────────────
function ListaTab() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<DerRecord | null>(null);
  const [viewing, setViewing] = useState<DerRecord | null>(null);
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page), pageSize: '50' });
  if (search) params.set('search', search);
  if (dataInicio) params.set('data_inicio', dataInicio);
  if (dataFim) params.set('data_fim', dataFim);

  const { data, isLoading } = useQuery<{ data: DerRecord[]; total: number }>({
    queryKey: ['derramamentos', search, dataInicio, dataFim, page],
    queryFn: () => api(`/derramamentos?${params.toString()}`),
  });

  function refresh() { qc.invalidateQueries({ queryKey: ['derramamentos'] }); }

  async function handleSave(formData: Record<string, unknown>, id?: string) {
    if (id) {
      await api(`/derramamentos/${id}`, { method: 'PUT', body: formData });
      toast.success('Registro atualizado');
      setEditing(null);
    } else {
      await api('/derramamentos', { method: 'POST', body: formData });
      toast.success('Registro criado');
      setCreating(false);
    }
    refresh();
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este registro?')) return;
    await api(`/derramamentos/${id}`, { method: 'DELETE' });
    toast.success('Registro excluído');
    refresh();
  }

  function simNao(v: boolean) {
    return v
      ? <Badge className="bg-red-100 text-red-800 border-red-200">SIM</Badge>
      : <Badge variant="outline" className="text-muted-foreground">NÃO</Badge>;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px] space-y-1">
              <Label className="text-xs text-muted-foreground">Buscar paciente</Label>
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input className="pl-8" placeholder="Nome do paciente..." value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Data início</Label>
              <Input type="date" value={dataInicio} onChange={(e) => { setDataInicio(e.target.value); setPage(1); }} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Data fim</Label>
              <Input type="date" value={dataFim} onChange={(e) => { setDataFim(e.target.value); setPage(1); }} />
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
                      {['Paciente', 'Data', 'Setor', 'Medicamento', 'Volume', 'Causa', 'Prof.', 'Pac.', 'Ações'].map((h) => (
                        <th key={h} className="text-left py-2 px-3 font-semibold text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data?.data.map((r) => (
                      <tr key={r.id} className="border-b hover:bg-muted/30">
                        <td className="py-2 px-3 font-medium">{r.patient_name}</td>
                        <td className="py-2 px-3">{fmtDateBR(r.data_derramamento)}</td>
                        <td className="py-2 px-3">{r.setor_nome ?? '—'}</td>
                        <td className="py-2 px-3">{r.medicamento_nome ?? '—'}</td>
                        <td className="py-2 px-3">{r.volume_estimado ?? '—'}</td>
                        <td className="py-2 px-3 max-w-[260px] truncate" title={r.causa_texto || r.causa_nome || ''}>{r.causa_texto || r.causa_nome || '—'}</td>
                        <td className="py-2 px-3">{simNao(r.atingiu_profissional)}</td>
                        <td className="py-2 px-3">{simNao(r.atingiu_paciente)}</td>
                        <td className="py-2 px-3">
                          <div className="flex gap-1">
                            <Button size="icon" variant="ghost" onClick={() => setViewing(r)}><Eye className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" className="text-red-500 hover:text-red-700"
                              onClick={() => handleDelete(r.id)}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!data?.data.length && (
                      <tr><td colSpan={9} className="py-10 text-center text-muted-foreground">Nenhum registro encontrado</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {data && data.total > 50 && (
                <div className="flex justify-between items-center mt-3 text-sm text-muted-foreground">
                  <span>Total: {data.total} registros</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Anterior</Button>
                    <span className="py-1">Pág. {page}</span>
                    <Button size="sm" variant="outline" disabled={page * 50 >= data.total} onClick={() => setPage(p => p + 1)}>Próxima</Button>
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
          <DialogHeader><DialogTitle>Detalhes do Derramamento</DialogTitle></DialogHeader>
          {viewing && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              {(
                [
                  ['Paciente', viewing.patient_name],
                  ['Prontuário', viewing.medical_record],
                  ['Data', fmtDateBR(viewing.data_derramamento)],
                  ['Setor/Unidade', viewing.setor_nome],
                  ['Medicamento', viewing.medicamento_nome],
                  ['Volume Estimado', viewing.volume_estimado],
                  ['Causa', viewing.causa_texto || viewing.causa_nome],
                  ['Conduta', viewing.conduta_texto || viewing.conduta_nome],
                ] as [string, string | null][]
              ).map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-medium">{value ?? '—'}</p>
                </div>
              ))}
              <div>
                <p className="text-xs text-muted-foreground">Atingiu o Profissional?</p>
                <p className="font-medium">{viewing.atingiu_profissional ? 'SIM' : 'NÃO'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Atingiu o Paciente?</p>
                <p className="font-medium">{viewing.atingiu_paciente ? 'SIM' : 'NÃO'}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs text-muted-foreground">Observação</p>
                <p className="font-medium">{viewing.observacao ?? '—'}</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Criar */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo Derramamento</DialogTitle>
            <p className="text-sm text-muted-foreground">
              Preencha os campos abaixo. Itens com * são obrigatórios. Para gerenciar medicamentos e setores, acesse <strong>Cadastros</strong> no menu.
            </p>
          </DialogHeader>
          <DerForm onSave={(d) => handleSave(d)} onCancel={() => setCreating(false)} />
        </DialogContent>
      </Dialog>

      {/* Editar */}
      <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Derramamento</DialogTitle>
            <p className="text-sm text-muted-foreground">Preencha os campos abaixo. Itens com * são obrigatórios.</p>
          </DialogHeader>
          {editing && (
            <DerForm initial={editing} onSave={(d) => handleSave(d, editing.id)} onCancel={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Aba Dashboard ────────────────────────────────────────────────────────────
function DashboardTab() {
  const { data, isLoading } = useQuery<DashData>({
    queryKey: ['derramamentos-dashboard'],
    queryFn: () => api('/derramamentos/dashboard'),
  });

  if (isLoading) return (
    <div className="flex justify-center py-20">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#4E7D32] border-t-transparent" />
    </div>
  );
  if (!data) return null;

  const mesSorted = [...(data.porMes ?? [])].sort((a, b) => a.mes.localeCompare(b.mes));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {(
          [
            ['Total de Derramamentos', data.total],
            ['Medicamentos distintos', data.porMedicamento?.length ?? 0],
            ['Atingiu Profissional', data.atingiuProfissional],
            ['Atingiu Paciente', data.atingiuPaciente],
          ] as [string, number][]
        ).map(([label, value]) => (
          <Card key={label}>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-3xl font-bold text-[#4E7D32]">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="pt-4">
          <h3 className="font-semibold mb-4">Derramamentos por Mês</h3>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={mesSorted}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="mes" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Line type="monotone" dataKey="total" stroke="#4E7D32" strokeWidth={2} dot />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardContent className="pt-4">
            <h3 className="font-semibold mb-4">Por Causa</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={data.porCausa} dataKey="total" nameKey="nome" cx="50%" cy="50%" outerRadius={80}
                  label={({ nome }: { nome: string }) => nome ?? 'Sem info'}>
                  {data.porCausa?.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Legend />
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-4">
            <h3 className="font-semibold mb-4">Por Medicamento</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.porMedicamento} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="nome" width={120} />
                <Tooltip />
                <Bar dataKey="total" fill="#4E7D32" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────
export function DerramamentoPage() {
  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Derramamento de Antineoplásico"
        description="Registro e monitoramento de derramamentos de quimioterápicos."
      />
      <Tabs defaultValue="lista">
        <TabsList>
          <TabsTrigger value="lista">Registros</TabsTrigger>
          <TabsTrigger value="dashboard">
            <BarChart2 className="h-4 w-4 mr-1 inline" />Dashboard
          </TabsTrigger>
        </TabsList>
        <TabsContent value="lista"><ListaTab /></TabsContent>
        <TabsContent value="dashboard"><DashboardTab /></TabsContent>
      </Tabs>
    </div>
  );
}