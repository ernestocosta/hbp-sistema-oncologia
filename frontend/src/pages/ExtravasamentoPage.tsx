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
type ExtRecord = {
  id: string; patient_id: string; patient_name: string; medical_record: string | null;
  data_extravasamento: string; medicamento_nome: string | null; classificacao_nome: string | null;
  via_acesso_nome: string | null; dispositivo_nome: string | null; tipo_compressa_nome: string | null;
  antidoto_nome: string | null; sinais_sintomas: string | null; observacao: string | null;
  medicamento_id: string | null; classificacao_id: string | null; via_acesso_id: string | null;
  dispositivo_id: string | null; tipo_compressa_id: string | null; antidoto_id: string | null;
};
type DashData = {
  total: number;
  porMes: { mes: string; total: number }[];
  porMedicamento: { nome: string; total: number }[];
  porClassificacao: { nome: string; total: number }[];
  porDispositivo: { nome: string; total: number }[];
};

const COLORS = ['#4E7D32', '#89B36A', '#6E9B4F', '#A8D080', '#2D5A1B', '#C5E5A0', '#1A3D0A', '#D4F0A0'];

function useCat(table: string) {
  return useQuery<CatItem[]>({
    queryKey: ['ext-cat', table],
    queryFn: () => api<CatItem[]>(`/ext-catalogs/${table}?onlyActive=true`),
  });
}

function ExtForm({
  initial, onSave, onCancel,
}: {
  initial?: Partial<ExtRecord>;
  onSave: (data: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<Record<string, unknown>>({
    patient_id: initial?.patient_id ?? '',
    data_extravasamento: (initial?.data_extravasamento ?? '').slice(0, 10),
    medicamento_id: initial?.medicamento_id ?? null,
    classificacao_id: initial?.classificacao_id ?? null,
    via_acesso_id: initial?.via_acesso_id ?? null,
    dispositivo_id: initial?.dispositivo_id ?? null,
    sinais_sintomas: initial?.sinais_sintomas ?? '',
    tipo_compressa_id: initial?.tipo_compressa_id ?? null,
    antidoto_id: initial?.antidoto_id ?? null,
    observacao: initial?.observacao ?? '',
  });
  const [saving, setSaving] = useState(false);

  const meds = useCat('ext_medicamentos');
  const classificacoes = useCat('ext_classificacoes');
  const vias = useCat('ext_vias_acesso');
  const dispositivos = useCat('ext_dispositivos');
  const compressas = useCat('ext_tipos_compressa');
  const antidotos = useCat('ext_antidotos');

  function set(k: string, v: unknown) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSubmit() {
    if (!form.patient_id) { toast.error('Selecione um paciente'); return; }
    if (!form.data_extravasamento) { toast.error('Informe a data'); return; }
    setSaving(true);
    try { await onSave(form); } finally { setSaving(false); }
  }

  function selVal(v: unknown) { return (v as string) || 'none'; }

  return (
    <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-2">

      <PatientSelector
        selectedPatientId={form.patient_id as string}
        selectedPatientName={initial?.patient_name ?? ''}
        onSelect={(id) => set('patient_id', id)}
      />

      <div className="grid grid-cols-2 gap-x-4 gap-y-4">

        <div>
          <Label className="text-xs text-muted-foreground">Data do Extravasamento *</Label>
          <Input className="mt-1" type="date" value={form.data_extravasamento as string}
            onChange={(e) => set('data_extravasamento', e.target.value)} />
        </div>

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

        <div>
          <Label className="text-xs text-muted-foreground">Classificação</Label>
          <Select value={selVal(form.classificacao_id)} onValueChange={(v) => set('classificacao_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar classificação" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar classificação</SelectItem>
              {classificacoes.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs text-muted-foreground">Via de Acesso</Label>
          <Select value={selVal(form.via_acesso_id)} onValueChange={(v) => set('via_acesso_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar via" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar via</SelectItem>
              {vias.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs text-muted-foreground">Dispositivo</Label>
          <Select value={selVal(form.dispositivo_id)} onValueChange={(v) => set('dispositivo_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar dispositivo" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar dispositivo</SelectItem>
              {dispositivos.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs text-muted-foreground">Tipo de Compressa</Label>
          <Select value={selVal(form.tipo_compressa_id)} onValueChange={(v) => set('tipo_compressa_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar compressa" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar compressa</SelectItem>
              {compressas.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="col-span-2">
          <Label className="text-xs text-muted-foreground">Antídoto</Label>
          <Select value={selVal(form.antidoto_id)} onValueChange={(v) => set('antidoto_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar antídoto" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar antídoto</SelectItem>
              {antidotos.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

      </div>

      <div>
        <Label className="text-xs text-muted-foreground">Sinais e Sintomas</Label>
        <Textarea className="mt-1" rows={3} value={form.sinais_sintomas as string}
          onChange={(e) => set('sinais_sintomas', e.target.value)}
          placeholder="Descreva os sinais e sintomas observados..." />
      </div>

      <div>
        <Label className="text-xs text-muted-foreground">Observação</Label>
        <Textarea className="mt-1" rows={2} value={form.observacao as string}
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

function ListaTab() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ExtRecord | null>(null);
  const [viewing, setViewing] = useState<ExtRecord | null>(null);
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page), pageSize: '50' });
  if (search) params.set('search', search);
  if (dataInicio) params.set('data_inicio', dataInicio);
  if (dataFim) params.set('data_fim', dataFim);

  const { data, isLoading } = useQuery<{ data: ExtRecord[]; total: number }>({
    queryKey: ['extravasamentos', search, dataInicio, dataFim, page],
    queryFn: () => api(`/extravasamentos?${params.toString()}`),
  });

  function refresh() { qc.invalidateQueries({ queryKey: ['extravasamentos'] }); }

  async function handleSave(formData: Record<string, unknown>, id?: string) {
    if (id) {
      await api(`/extravasamentos/${id}`, { method: 'PUT', body: formData });
      toast.success('Registro atualizado');
      setEditing(null);
    } else {
      await api('/extravasamentos', { method: 'POST', body: formData });
      toast.success('Registro criado');
      setCreating(false);
    }
    refresh();
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este registro?')) return;
    await api(`/extravasamentos/${id}`, { method: 'DELETE' });
    toast.success('Registro excluído');
    refresh();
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
                      {['Paciente', 'Data', 'Medicamento', 'Classificação', 'Via', 'Dispositivo', 'Ações'].map((h) => (
                        <th key={h} className="text-left py-2 px-3 font-semibold text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data?.data.map((r) => (
                      <tr key={r.id} className="border-b hover:bg-muted/30">
                        <td className="py-2 px-3 font-medium">{r.patient_name}</td>
                        <td className="py-2 px-3">{fmtDateBR(r.data_extravasamento)}</td>
                        <td className="py-2 px-3">{r.medicamento_nome ?? <span className="text-muted-foreground">—</span>}</td>
                        <td className="py-2 px-3">
                          {r.classificacao_nome
                            ? <Badge variant="outline" className="border-[#4E7D32] text-[#4E7D32]">{r.classificacao_nome}</Badge>
                            : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="py-2 px-3">{r.via_acesso_nome ?? '—'}</td>
                        <td className="py-2 px-3">{r.dispositivo_nome ?? '—'}</td>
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
                      <tr><td colSpan={7} className="py-10 text-center text-muted-foreground">Nenhum registro encontrado</td></tr>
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

      <Dialog open={!!viewing} onOpenChange={() => setViewing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Detalhes do Extravasamento</DialogTitle></DialogHeader>
          {viewing && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              {(
                [
                  ['Paciente', viewing.patient_name],
                  ['Prontuário', viewing.medical_record],
                  ['Data', fmtDateBR(viewing.data_extravasamento)],
                  ['Medicamento', viewing.medicamento_nome],
                  ['Classificação', viewing.classificacao_nome],
                  ['Via de Acesso', viewing.via_acesso_nome],
                  ['Dispositivo', viewing.dispositivo_nome],
                  ['Tipo de Compressa', viewing.tipo_compressa_nome],
                  ['Antídoto', viewing.antidoto_nome],
                ] as [string, string | null][]
              ).map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-medium">{value ?? '—'}</p>
                </div>
              ))}
              <div className="col-span-2">
                <p className="text-xs text-muted-foreground">Sinais e Sintomas</p>
                <p className="font-medium">{viewing.sinais_sintomas ?? '—'}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs text-muted-foreground">Observação</p>
                <p className="font-medium">{viewing.observacao ?? '—'}</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo Extravasamento</DialogTitle>
            <p className="text-sm text-muted-foreground">Preencha os campos abaixo. Itens com * são obrigatórios. Para gerenciar classificações, medicamentos e outros, acesse <strong>Cadastros</strong> no menu.</p>
          </DialogHeader>
          <ExtForm onSave={(d) => handleSave(d)} onCancel={() => setCreating(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Extravasamento</DialogTitle>
            <p className="text-sm text-muted-foreground">Preencha os campos abaixo. Itens com * são obrigatórios.</p>
          </DialogHeader>
          {editing && (
            <ExtForm initial={editing} onSave={(d) => handleSave(d, editing.id)} onCancel={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DashboardTab() {
  const { data, isLoading } = useQuery<DashData>({
    queryKey: ['extravasamentos-dashboard'],
    queryFn: () => api('/extravasamentos/dashboard'),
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
            ['Total de Extravasamentos', data.total],
            ['Medicamentos distintos', data.porMedicamento?.length ?? 0],
            ['Classificações', data.porClassificacao?.length ?? 0],
            ['Dispositivos', data.porDispositivo?.length ?? 0],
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
          <h3 className="font-semibold mb-4">Extravasamentos por Mês</h3>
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
            <h3 className="font-semibold mb-4">Por Classificação</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={data.porClassificacao} dataKey="total" nameKey="nome" cx="50%" cy="50%" outerRadius={80}
                  label={({ nome }: { nome: string }) => nome ?? 'Sem info'}>
                  {data.porClassificacao?.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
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

export function ExtravasamentoPage() {
  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Extravasamento de Antineoplásicos"
        description="Registro e monitoramento de extravasamentos de quimioterápicos."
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