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
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar,
} from 'recharts';

type MonPacRecord = {
  id: string; patient_id: string; patient_name: string; medical_record: string | null;
  data_monitoramento: string;
  envio_orientacoes: boolean; consulta_enfermagem: boolean;
  avaliacao_48h: boolean; avaliacao_semanal: boolean; contato_telefonico: boolean;
  observacoes: string | null;
};
type DashData = {
  total: number;
  porMes: { mes: string; total: number }[];
  totais: {
    total: number; envio_orientacoes: number; consulta_enfermagem: number;
    avaliacao_48h: number; avaliacao_semanal: number; contato_telefonico: number;
  };
};

function SimNao({ value }: { value: boolean }) {
  return value
    ? <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold bg-green-100 text-green-800"><Check className="h-3 w-3" />Sim</span>
    : <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold bg-gray-100 text-gray-500"><X className="h-3 w-3" />Não</span>;
}

function MonPacForm({ initial, onSave, onCancel }: {
  initial?: Partial<MonPacRecord>;
  onSave: (data: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<Record<string, unknown>>({
    patient_id: initial?.patient_id ?? '',
    data_monitoramento: (initial?.data_monitoramento ?? '').slice(0, 10),
    envio_orientacoes: initial?.envio_orientacoes ?? false,
    consulta_enfermagem: initial?.consulta_enfermagem ?? false,
    avaliacao_48h: initial?.avaliacao_48h ?? false,
    avaliacao_semanal: initial?.avaliacao_semanal ?? false,
    contato_telefonico: initial?.contato_telefonico ?? false,
    observacoes: initial?.observacoes ?? '',
  });
  const [saving, setSaving] = useState(false);

  function set(k: string, v: unknown) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSubmit() {
    if (!form.patient_id) { toast.error('Selecione um paciente'); return; }
    if (!form.data_monitoramento) { toast.error('Informe a data'); return; }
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
          <Label className="text-xs text-muted-foreground">Data do Monitoramento *</Label>
          <Input className="mt-1" type="date" value={form.data_monitoramento as string}
            onChange={(e) => set('data_monitoramento', e.target.value)} />
        </div>

        {([
          { key: 'envio_orientacoes', label: 'Envio de Orientações?' },
          { key: 'consulta_enfermagem', label: 'Consulta de Enfermagem?' },
          { key: 'avaliacao_48h', label: 'Avaliação 48h?' },
          { key: 'avaliacao_semanal', label: 'Avaliação Semanal?' },
          { key: 'contato_telefonico', label: 'Contato Telefônico?' },
        ] as { key: string; label: string }[]).map(({ key, label }) => (
          <div key={key}>
            <Label className="text-xs text-muted-foreground">{label}</Label>
            <Select value={form[key] ? 'sim' : 'nao'} onValueChange={(v) => set(key, v === 'sim')}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="nao">Não</SelectItem>
                <SelectItem value="sim">Sim</SelectItem>
              </SelectContent>
            </Select>
          </div>
        ))}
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
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<MonPacRecord | null>(null);
  const [viewing, setViewing] = useState<MonPacRecord | null>(null);
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page), pageSize: '50' });
  if (search) params.set('search', search);
  if (dataInicio) params.set('data_inicio', dataInicio);
  if (dataFim) params.set('data_fim', dataFim);

  const { data, isLoading } = useQuery<{ data: MonPacRecord[]; total: number }>({
    queryKey: ['monitoramento-paciente', search, dataInicio, dataFim, page],
    queryFn: () => api(`/monitoramento-paciente?${params.toString()}`),
  });

  function refresh() { qc.invalidateQueries({ queryKey: ['monitoramento-paciente'] }); }

  async function handleSave(formData: Record<string, unknown>, id?: string) {
    if (id) {
      await api(`/monitoramento-paciente/${id}`, { method: 'PUT', body: formData });
      toast.success('Registro atualizado'); setEditing(null);
    } else {
      await api('/monitoramento-paciente', { method: 'POST', body: formData });
      toast.success('Registro criado'); setCreating(false);
    }
    refresh();
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este registro?')) return;
    await api(`/monitoramento-paciente/${id}`, { method: 'DELETE' });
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
            <div className="flex justify-center py-10"><div className="h-6 w-6 animate-spin rounded-full border-2 border-[#4E7D32] border-t-transparent" /></div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      {['Paciente', 'Data', 'Orientações', 'Enf.', '48h', 'Semanal', 'Tel.', 'Ações'].map((h) => (
                        <th key={h} className="text-left py-2 px-3 font-semibold text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data?.data.map((r) => (
                      <tr key={r.id} className="border-b hover:bg-muted/30">
                        <td className="py-2 px-3 font-medium">{r.patient_name}</td>
                        <td className="py-2 px-3">{fmtDateBR(r.data_monitoramento)}</td>
                        <td className="py-2 px-3"><SimNao value={r.envio_orientacoes} /></td>
                        <td className="py-2 px-3"><SimNao value={r.consulta_enfermagem} /></td>
                        <td className="py-2 px-3"><SimNao value={r.avaliacao_48h} /></td>
                        <td className="py-2 px-3"><SimNao value={r.avaliacao_semanal} /></td>
                        <td className="py-2 px-3"><SimNao value={r.contato_telefonico} /></td>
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
                      <tr><td colSpan={8} className="py-10 text-center text-muted-foreground">Nenhum registro encontrado</td></tr>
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
          <DialogHeader><DialogTitle>Detalhes do Monitoramento</DialogTitle></DialogHeader>
          {viewing && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div><p className="text-xs text-muted-foreground">Paciente</p><p className="font-medium">{viewing.patient_name}</p></div>
                <div><p className="text-xs text-muted-foreground">Prontuário</p><p className="font-medium">{viewing.medical_record ?? '—'}</p></div>
                <div><p className="text-xs text-muted-foreground">Data</p><p className="font-medium">{fmtDateBR(viewing.data_monitoramento)}</p></div>
              </div>
              <div className="grid grid-cols-2 gap-3 border rounded-lg p-3 bg-muted/20">
                {(
                  [
                    ['Envio de Orientações', viewing.envio_orientacoes],
                    ['Consulta de Enfermagem', viewing.consulta_enfermagem],
                    ['Avaliação 48h', viewing.avaliacao_48h],
                    ['Avaliação Semanal', viewing.avaliacao_semanal],
                    ['Contato Telefônico', viewing.contato_telefonico],
                  ] as [string, boolean][]
                ).map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{label}</span>
                    <SimNao value={value} />
                  </div>
                ))}
              </div>
              <div><p className="text-xs text-muted-foreground">Observações</p><p className="font-medium">{viewing.observacoes ?? '—'}</p></div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo Monitoramento do Paciente</DialogTitle>
            <p className="text-sm text-muted-foreground">Preencha os campos abaixo. Itens com * são obrigatórios.</p>
          </DialogHeader>
          <MonPacForm onSave={(d) => handleSave(d)} onCancel={() => setCreating(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Monitoramento do Paciente</DialogTitle>
            <p className="text-sm text-muted-foreground">Preencha os campos abaixo. Itens com * são obrigatórios.</p>
          </DialogHeader>
          {editing && <MonPacForm initial={editing} onSave={(d) => handleSave(d, editing.id)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DashboardTab() {
  const { data, isLoading } = useQuery<DashData>({
    queryKey: ['monitoramento-paciente-dashboard'],
    queryFn: () => api('/monitoramento-paciente/dashboard'),
  });

  if (isLoading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[#4E7D32] border-t-transparent" /></div>;
  if (!data) return null;

  const mesSorted = [...(data.porMes ?? [])].sort((a, b) => a.mes.localeCompare(b.mes));
  const indicadores = [
    { nome: 'Envio de Orientações', total: Number(data.totais?.envio_orientacoes ?? 0) },
    { nome: 'Consulta de Enfermagem', total: Number(data.totais?.consulta_enfermagem ?? 0) },
    { nome: 'Avaliação 48h', total: Number(data.totais?.avaliacao_48h ?? 0) },
    { nome: 'Avaliação Semanal', total: Number(data.totais?.avaliacao_semanal ?? 0) },
    { nome: 'Contato Telefônico', total: Number(data.totais?.contato_telefonico ?? 0) },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">Total de Monitoramentos</p><p className="text-3xl font-bold text-[#4E7D32]">{data.total}</p></CardContent></Card>
        {indicadores.map((i) => (
          <Card key={i.nome}><CardContent className="pt-4"><p className="text-xs text-muted-foreground">{i.nome}</p><p className="text-3xl font-bold text-[#4E7D32]">{i.total}</p></CardContent></Card>
        ))}
      </div>
      <Card>
        <CardContent className="pt-4">
          <h3 className="font-semibold mb-4">Monitoramentos por Mês</h3>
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
      <Card>
        <CardContent className="pt-4">
          <h3 className="font-semibold mb-4">Indicadores Clínicos</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={indicadores}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="nome" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="total" fill="#4E7D32" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}

export function MonitoramentoPacientePage() {
  return (
    <div className="space-y-5 p-6">
      <PageHeader title="Monitoramento do Paciente" description="Acompanhamento clínico: orientações, consultas, avaliações e contatos." />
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