import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Eye, Search, BarChart2, Check, X } from 'lucide-react';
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
} from 'recharts';

type CatItem = { id: string; nome: string; active: boolean };
type OralRecord = {
  id: string; patient_id: string; patient_name: string; medical_record: string | null;
  medicacao_id: string | null; medicacao_nome: string | null;
  ciclo: string | null; data_inicio_ciclo: string | null;
  avaliacao_1a_semana: boolean; observacoes: string | null;
};
type DashData = {
  total: number;
  porMedicacao: { nome: string; total: number }[];
  avaliados: number;
};

function SimNao({ value }: { value: boolean }) {
  return value
    ? <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold bg-green-100 text-green-800"><Check className="h-3 w-3" />Sim</span>
    : <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold bg-gray-100 text-gray-500"><X className="h-3 w-3" />Não</span>;
}

function useMedicacoes() {
  return useQuery<CatItem[]>({
    queryKey: ['mon-medicacoes-orais'],
    queryFn: () => api<CatItem[]>('/ext-catalogs/mon_medicacoes_orais?onlyActive=true'),
  });
}

function OralForm({ initial, onSave, onCancel }: {
  initial?: Partial<OralRecord>;
  onSave: (data: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<Record<string, unknown>>({
    patient_id: initial?.patient_id ?? '',
    medicacao_id: initial?.medicacao_id ?? null,
    ciclo: initial?.ciclo ?? '',
    data_inicio_ciclo: (initial?.data_inicio_ciclo ?? '').slice(0, 10),
    avaliacao_1a_semana: initial?.avaliacao_1a_semana ?? false,
    observacoes: initial?.observacoes ?? '',
  });
  const [saving, setSaving] = useState(false);
  const medicacoes = useMedicacoes();

  function set(k: string, v: unknown) { setForm((f) => ({ ...f, [k]: v })); }
  function selVal(v: unknown) { return (v as string) || 'none'; }

  async function handleSubmit() {
    if (!form.patient_id) { toast.error('Selecione um paciente'); return; }
    setSaving(true);
    try { await onSave(form); } finally { setSaving(false); }
  }

  return (
    <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-2">
      <PatientSelector
        selectedPatientId={form.patient_id as string}
        selectedPatientName={initial?.patient_name ?? ''}
        onSelect={(id) => set('patient_id', id)}
      />

      <div className="grid grid-cols-2 gap-x-4 gap-y-4">
        <div className="col-span-2">
          <Label className="text-xs text-muted-foreground">Medicação Oral</Label>
          <Select value={selVal(form.medicacao_id)} onValueChange={(v) => set('medicacao_id', v === 'none' ? null : v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecionar medicação" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Selecionar medicação</SelectItem>
              {medicacoes.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs text-muted-foreground">Ciclo</Label>
          <Input className="mt-1" placeholder="ex: C1 / 6" value={form.ciclo as string}
            onChange={(e) => set('ciclo', e.target.value)} />
        </div>
        <div>
          <Label className="text-xs text-muted-foreground">Data de Início do Ciclo</Label>
          <Input className="mt-1" type="date" value={form.data_inicio_ciclo as string}
            onChange={(e) => set('data_inicio_ciclo', e.target.value || null)} />
        </div>
        <div className="col-span-2">
          <Label className="text-xs text-muted-foreground">Avaliação 1ª Semana?</Label>
          <Select value={form.avaliacao_1a_semana ? 'sim' : 'nao'}
            onValueChange={(v) => set('avaliacao_1a_semana', v === 'sim')}>
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="nao">Não</SelectItem>
              <SelectItem value="sim">Sim</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <Label className="text-xs text-muted-foreground">Observações</Label>
        <Textarea className="mt-1" rows={3} value={form.observacoes as string}
          onChange={(e) => set('observacoes', e.target.value)}
          placeholder="Campo para registrar condutas rápidas..." />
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
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<OralRecord | null>(null);
  const [viewing, setViewing] = useState<OralRecord | null>(null);
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page), pageSize: '50' });
  if (search) params.set('search', search);

  const { data, isLoading } = useQuery<{ data: OralRecord[]; total: number }>({
    queryKey: ['monitoramento-oral', search, page],
    queryFn: () => api(`/monitoramento-oral?${params.toString()}`),
  });

  function refresh() { qc.invalidateQueries({ queryKey: ['monitoramento-oral'] }); }

  async function handleSave(formData: Record<string, unknown>, id?: string) {
    if (id) {
      await api(`/monitoramento-oral/${id}`, { method: 'PUT', body: formData });
      toast.success('Registro atualizado'); setEditing(null);
    } else {
      await api('/monitoramento-oral', { method: 'POST', body: formData });
      toast.success('Registro criado'); setCreating(false);
    }
    refresh();
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este registro?')) return;
    await api(`/monitoramento-oral/${id}`, { method: 'DELETE' });
    toast.success('Registro excluído'); refresh();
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
            <Button className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white" onClick={() => setCreating(true)}>
              <Plus className="mr-2 h-4 w-4" /> Novo Registro
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4">
          {isLoading ? (
            <div className="flex justify-center py-10"><div className="h-6 w-6 animate-spin rounded-full border-2 border-[#4E7D32] border-t-transparent" /></div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      {['Paciente', 'Medicação Oral', 'Ciclo', 'Início do Ciclo', 'Aval. 1ª Semana', 'Ações'].map((h) => (
                        <th key={h} className="text-left py-2 px-3 font-semibold text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data?.data.map((r) => (
                      <tr key={r.id} className="border-b hover:bg-muted/30">
                        <td className="py-2 px-3 font-medium">{r.patient_name}</td>
                        <td className="py-2 px-3">{r.medicacao_nome ?? '—'}</td>
                        <td className="py-2 px-3">{r.ciclo ?? '—'}</td>
                        <td className="py-2 px-3">{r.data_inicio_ciclo ? fmtDateBR(r.data_inicio_ciclo) : '—'}</td>
                        <td className="py-2 px-3"><SimNao value={r.avaliacao_1a_semana} /></td>
                        <td className="py-2 px-3">
                          <div className="flex gap-1">
                            <Button size="icon" variant="ghost" onClick={() => setViewing(r)}><Eye className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" className="text-red-500 hover:text-red-700" onClick={() => handleDelete(r.id)}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!data?.data.length && (
                      <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">Nenhum registro encontrado</td></tr>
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
          <DialogHeader><DialogTitle>Detalhes do Monitoramento Oral</DialogTitle></DialogHeader>
          {viewing && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div><p className="text-xs text-muted-foreground">Paciente</p><p className="font-medium">{viewing.patient_name}</p></div>
                <div><p className="text-xs text-muted-foreground">Prontuário</p><p className="font-medium">{viewing.medical_record ?? '—'}</p></div>
                <div><p className="text-xs text-muted-foreground">Medicação Oral</p><p className="font-medium">{viewing.medicacao_nome ?? '—'}</p></div>
                <div><p className="text-xs text-muted-foreground">Ciclo</p><p className="font-medium">{viewing.ciclo ?? '—'}</p></div>
                <div><p className="text-xs text-muted-foreground">Início do Ciclo</p><p className="font-medium">{viewing.data_inicio_ciclo ? fmtDateBR(viewing.data_inicio_ciclo) : '—'}</p></div>
                <div><p className="text-xs text-muted-foreground">Avaliação 1ª Semana</p><SimNao value={viewing.avaliacao_1a_semana} /></div>
              </div>
              <div><p className="text-xs text-muted-foreground">Observações</p><p className="font-medium">{viewing.observacoes ?? '—'}</p></div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo Monitoramento Oral</DialogTitle>
            <p className="text-sm text-muted-foreground">Preencha os campos abaixo. Itens com * são obrigatórios. Para gerenciar medicações orais, acesse <strong>Cadastros</strong> no menu.</p>
          </DialogHeader>
          <OralForm onSave={(d) => handleSave(d)} onCancel={() => setCreating(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Monitoramento Oral</DialogTitle>
            <p className="text-sm text-muted-foreground">Preencha os campos abaixo. Itens com * são obrigatórios.</p>
          </DialogHeader>
          {editing && <OralForm initial={editing} onSave={(d) => handleSave(d, editing.id)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DashboardTab() {
  const { data, isLoading } = useQuery<DashData>({
    queryKey: ['monitoramento-oral-dashboard'],
    queryFn: () => api('/monitoramento-oral/dashboard'),
  });

  if (isLoading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[#4E7D32] border-t-transparent" /></div>;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">Total de Registros</p><p className="text-3xl font-bold text-[#4E7D32]">{data.total}</p></CardContent></Card>
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">Avaliados 1ª Semana</p><p className="text-3xl font-bold text-[#4E7D32]">{data.avaliados}</p></CardContent></Card>
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">Medicações distintas</p><p className="text-3xl font-bold text-[#4E7D32]">{data.porMedicacao?.length ?? 0}</p></CardContent></Card>
      </div>
      <Card>
        <CardContent className="pt-4">
          <h3 className="font-semibold mb-4">Por Medicação Oral</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data.porMedicacao} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" allowDecimals={false} />
              <YAxis type="category" dataKey="nome" width={150} />
              <Tooltip />
              <Bar dataKey="total" fill="#4E7D32" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}

export function MonitoramentoOralPage() {
  return (
    <div className="space-y-5 p-6">
      <PageHeader title="Monitoramento Medicação Oral" description="Acompanhamento de pacientes em uso de medicação quimioterápica oral." />
      <Tabs defaultValue="lista">
        <TabsList>
          <TabsTrigger value="lista">Registros</TabsTrigger>
          <TabsTrigger value="dashboard"><BarChart2 className="h-4 w-4 mr-1 inline" />Dashboard</TabsTrigger>
        </TabsList>
        <TabsContent value="lista"><ListaTab /></TabsContent>
        <TabsContent value="dashboard"><DashboardTab /></TabsContent>
      </Tabs>
    </div>
  );
}