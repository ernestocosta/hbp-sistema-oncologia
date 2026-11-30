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
type RIRecord = {
  id: string; patient_id: string; patient_name: string; medical_record: string | null;
  data_reacao: string; medicacao_nome: string | null; ciclo: string | null;
  gravidade_nome: string | null; conduta_nome: string | null; observacao: string | null;
  medicacao_id: string | null; gravidade_id: string | null; conduta_id: string | null;
};
type DashData = {
  total: number;
  porMes: { mes: string; total: number }[];
  porMedicacao: { nome: string; total: number }[];
  porGravidade: { nome: string; total: number }[];
};

const COLORS = ['#4E7D32', '#89B36A', '#6E9B4F', '#A8D080', '#2D5A1B', '#C5E5A0'];

const GRAVIDADE_COLOR: Record<string, string> = {
  'Grau 1': 'bg-green-100 text-green-800',
  'Grau 2': 'bg-yellow-100 text-yellow-800',
  'Grau 3': 'bg-orange-100 text-orange-800',
  'Grau 4': 'bg-red-100 text-red-800',
  'Grau 5': 'bg-red-900 text-white',
};

function useCat(table: string) {
  return useQuery<CatItem[]>({
    queryKey: ['ri-cat', table],
    queryFn: () => api<CatItem[]>(`/ext-catalogs/${table}?onlyActive=true`),
  });
}

function RIForm({
  initial, onSave, onCancel,
}: {
  initial?: Partial<RIRecord>;
  onSave: (data: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<Record<string, unknown>>({
    patient_id: initial?.patient_id ?? '',
    data_reacao: (initial?.data_reacao ?? '').slice(0, 10),
    medicacao_id: initial?.medicacao_id ?? null,
    ciclo: initial?.ciclo ?? '',
    gravidade_id: initial?.gravidade_id ?? null,
    conduta_id: initial?.conduta_id ?? null,
    observacao: initial?.observacao ?? '',
  });
  const [saving, setSaving] = useState(false);

  const medicacoes = useCat('ri_medicacoes');
  const gravidades = useCat('ri_graus_gravidade');
  const condutas = useCat('ri_condutas');

  function set(k: string, v: unknown) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSubmit() {
    if (!form.patient_id) { toast.error('Selecione um paciente'); return; }
    if (!form.data_reacao) { toast.error('Informe a data'); return; }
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
          <Label className="text-xs text-muted-foreground">Data da Reação *</Label>
          <Input className="mt-1" type="date" value={form.data_reacao as string}
            onChange={(e) => set('data_reacao', e.target.value)} />
        </div>

        <div>
          <Label className="text-xs text-muted-foreground">Ciclo</Label>
          <Input className="mt-1" placeholder="ex: C2 / 6" value={form.ciclo as string}
            onChange={(e) => set('ciclo', e.target.value)} />
        </div>

        <div>
          <Label className="text-xs text-muted-foreground">Medicação</Label>
          <Select value={selVal(form.medicacao_id)} onValueChange={(v) => set('medicacao_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar medicação" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar medicação</SelectItem>
              {medicacoes.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs text-muted-foreground">Gravidade</Label>
          <Select value={selVal(form.gravidade_id)} onValueChange={(v) => set('gravidade_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar gravidade" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar gravidade</SelectItem>
              {gravidades.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="col-span-2">
          <Label className="text-xs text-muted-foreground">Conduta</Label>
          <Select value={selVal(form.conduta_id)} onValueChange={(v) => set('conduta_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar conduta" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar conduta</SelectItem>
              {condutas.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

      </div>

      <div>
        <Label className="text-xs text-muted-foreground">Observação</Label>
        <Textarea className="mt-1" rows={3} value={form.observacao as string}
          onChange={(e) => set('observacao', e.target.value)}
          placeholder="Notas clínicas, intercorrências, etc." />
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
  const [editing, setEditing] = useState<RIRecord | null>(null);
  const [viewing, setViewing] = useState<RIRecord | null>(null);
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page), pageSize: '50' });
  if (search) params.set('search', search);
  if (dataInicio) params.set('data_inicio', dataInicio);
  if (dataFim) params.set('data_fim', dataFim);

  const { data, isLoading } = useQuery<{ data: RIRecord[]; total: number }>({
    queryKey: ['reacoes-infusionais', search, dataInicio, dataFim, page],
    queryFn: () => api(`/reacoes-infusionais?${params.toString()}`),
  });

  function refresh() { qc.invalidateQueries({ queryKey: ['reacoes-infusionais'] }); }

  async function handleSave(formData: Record<string, unknown>, id?: string) {
    if (id) {
      await api(`/reacoes-infusionais/${id}`, { method: 'PUT', body: formData });
      toast.success('Registro atualizado');
      setEditing(null);
    } else {
      await api('/reacoes-infusionais', { method: 'POST', body: formData });
      toast.success('Registro criado');
      setCreating(false);
    }
    refresh();
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este registro?')) return;
    await api(`/reacoes-infusionais/${id}`, { method: 'DELETE' });
    toast.success('Registro excluído');
    refresh();
  }

  function gravBadge(nome: string | null) {
    if (!nome) return <span className="text-muted-foreground">—</span>;
    const cls = GRAVIDADE_COLOR[nome] ?? 'bg-gray-100 text-gray-800';
    return <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${cls}`}>{nome}</span>;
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
              <Plus className="mr-2 h-4 w-4" /> Nova Reação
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
                      {['Paciente', 'Data', 'Medicação', 'Ciclo', 'Gravidade', 'Conduta', 'Ações'].map((h) => (
                        <th key={h} className="text-left py-2 px-3 font-semibold text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data?.data.map((r) => (
                      <tr key={r.id} className="border-b hover:bg-muted/30">
                        <td className="py-2 px-3 font-medium">{r.patient_name}</td>
                        <td className="py-2 px-3">{fmtDateBR(r.data_reacao)}</td>
                        <td className="py-2 px-3">{r.medicacao_nome ?? '—'}</td>
                        <td className="py-2 px-3">{r.ciclo ?? '—'}</td>
                        <td className="py-2 px-3">{gravBadge(r.gravidade_nome)}</td>
                        <td className="py-2 px-3">{r.conduta_nome ?? '—'}</td>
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
          <DialogHeader><DialogTitle>Detalhes da Reação Infusional</DialogTitle></DialogHeader>
          {viewing && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              {(
                [
                  ['Paciente', viewing.patient_name],
                  ['Prontuário', viewing.medical_record],
                  ['Data', fmtDateBR(viewing.data_reacao)],
                  ['Medicação', viewing.medicacao_nome],
                  ['Ciclo', viewing.ciclo],
                  ['Gravidade', viewing.gravidade_nome],
                  ['Conduta', viewing.conduta_nome],
                ] as [string, string | null][]
              ).map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-medium">{value ?? '—'}</p>
                </div>
              ))}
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
            <DialogTitle>Nova Reação Infusional</DialogTitle>
            <p className="text-sm text-muted-foreground">Preencha os campos abaixo. Itens com * são obrigatórios. Para gerenciar medicações, gravidades e condutas, acesse <strong>Cadastros</strong> no menu.</p>
          </DialogHeader>
          <RIForm onSave={(d) => handleSave(d)} onCancel={() => setCreating(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Reação Infusional</DialogTitle>
            <p className="text-sm text-muted-foreground">Preencha os campos abaixo. Itens com * são obrigatórios.</p>
          </DialogHeader>
          {editing && (
            <RIForm initial={editing} onSave={(d) => handleSave(d, editing.id)} onCancel={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DashboardTab() {
  const { data, isLoading } = useQuery<DashData>({
    queryKey: ['reacoes-infusionais-dashboard'],
    queryFn: () => api('/reacoes-infusionais/dashboard'),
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
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {(
          [
            ['Total de Reações', data.total],
            ['Medicações distintas', data.porMedicacao?.length ?? 0],
            ['Graus de gravidade', data.porGravidade?.length ?? 0],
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
          <h3 className="font-semibold mb-4">Reações por Mês</h3>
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
            <h3 className="font-semibold mb-4">Por Gravidade</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={data.porGravidade} dataKey="total" nameKey="nome" cx="50%" cy="50%" outerRadius={80}
                  label={({ nome }: { nome: string }) => nome ?? 'Sem info'}>
                  {data.porGravidade?.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Legend />
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-4">
            <h3 className="font-semibold mb-4">Por Medicação</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.porMedicacao} layout="vertical">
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

export function ReacaoInfusionalPage() {
  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Reação Infusional"
        description="Registro e acompanhamento de reações a medicamentos infusionais."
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