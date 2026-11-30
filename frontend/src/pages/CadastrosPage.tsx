import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Loader2, Pencil, Plus, Power, PowerOff, Trash2,
  Stethoscope, FlaskConical, Users, Droplets, AlertTriangle, Pill, ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { SPECIALTIES, getSpecialtyMeta, type Specialty } from '@/lib/specialty';
import { SpecialtyDot } from '@/components/filters/SpecialtyToggle';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

// ─── Tipos ────────────────────────────────────────────────────────────────────
type Doctor    = { id: string; name: string; crm: string | null; specialty: string | null; active: boolean };
type Diagnosis = { id: string; name: string; cid: string | null; description: string | null; specialty?: Specialty | null; active: boolean };
type Protocol  = { id: string; name: string; description: string | null; totalCycles: number | null; active: boolean };
type SimpleItem = { id: string; nome: string; active: boolean };

type Section = 'clinical' | 'extravasamento' | 'reacao' | 'derramamento' | 'monitoramento';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function useCrudList<T>(endpoint: string, queryKey: string) {
  return useQuery<T[]>({ queryKey: [queryKey], queryFn: () => api<T[]>(endpoint) });
}

async function handleApiAction(fn: () => Promise<unknown>, okMsg: string): Promise<boolean> {
  try { await fn(); toast.success(okMsg); return true; }
  catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro inesperado';
    toast.error(msg, { duration: msg.length > 80 ? 10_000 : 4_000 });
    return false;
  }
}

// ─── Componente genérico para listas simples (nome + active) ──────────────────
function SimpleList({ label, endpoint, queryKey }: { label: string; endpoint: string; queryKey: string }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<SimpleItem[]>({
    queryKey: [queryKey], queryFn: () => api<SimpleItem[]>(endpoint),
  });
  const [editing, setEditing] = useState<SimpleItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [nome, setNome] = useState('');

  function refresh() { qc.invalidateQueries({ queryKey: [queryKey] }); }
  function openCreate() { setNome(''); setCreating(true); }
  function openEdit(item: SimpleItem) { setEditing(item); setNome(item.nome); }
  function closeDialog() { setCreating(false); setEditing(null); setNome(''); }

  async function save() {
    if (!nome.trim()) { toast.error('Nome obrigatório'); return; }
    const body = { nome: nome.trim(), active: editing?.active ?? true };
    const ok = await handleApiAction(
      () => editing ? api(`${endpoint}/${editing.id}`, { method: 'PUT', body }) : api(endpoint, { method: 'POST', body }),
      editing ? `${label} atualizado` : `${label} criado`,
    );
    if (ok) { refresh(); closeDialog(); }
  }

  async function toggleActive(item: SimpleItem) {
    const ok = await handleApiAction(
      () => api(`${endpoint}/${item.id}/active`, { method: 'PATCH', body: { active: !item.active } }),
      item.active ? `${label} desativado` : `${label} reativado`,
    );
    if (ok) refresh();
  }

  async function remove(item: SimpleItem) {
    if (!confirm(`Excluir "${item.nome}"?`)) return;
    const ok = await handleApiAction(() => api(`${endpoint}/${item.id}`, { method: 'DELETE' }), `${label} excluído`);
    if (ok) refresh();
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-muted-foreground">{isLoading ? 'Carregando...' : `${data?.length ?? 0} registro(s)`}</span>
        <Button size="sm" onClick={openCreate} className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white h-8 px-3 text-xs">
          <Plus className="h-3 w-3 mr-1" /> Novo {label}
        </Button>
      </div>

      {isLoading && <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-[#4E7D32]" /></div>}

      {!isLoading && (data ?? []).length === 0 && (
        <div className="text-center py-6 text-sm text-muted-foreground border-2 border-dashed rounded-lg">
          Nenhum {label.toLowerCase()} cadastrado. Clique em <strong>Novo</strong> para começar.
        </div>
      )}

      <div className="space-y-1">
        {data?.map((item) => (
          <div key={item.id} className="flex items-center justify-between rounded-lg border bg-white px-3 py-2 hover:bg-gray-50 transition-colors">
            <div className="flex items-center gap-2 min-w-0">
              {!item.active && <Badge variant="secondary" className="text-[10px] px-1 py-0 shrink-0">Inativo</Badge>}
              <span className={`text-sm font-medium truncate ${!item.active ? 'text-muted-foreground line-through' : ''}`}>{item.nome}</span>
            </div>
            <div className="flex gap-1 shrink-0 ml-2">
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(item)} title="Editar">
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => toggleActive(item)} title={item.active ? 'Desativar' : 'Reativar'}>
                {item.active ? <PowerOff className="h-3.5 w-3.5 text-amber-500" /> : <Power className="h-3.5 w-3.5 text-green-600" />}
              </Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => remove(item)} title="Excluir">
                <Trash2 className="h-3.5 w-3.5 text-red-500" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={creating || !!editing} onOpenChange={(v) => !v && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? `Editar ${label}` : `Novo ${label}`}</DialogTitle>
            <DialogDescription>Cadastro utilizado nos módulos clínicos do sistema.</DialogDescription>
          </DialogHeader>
          <div>
            <Label>Nome *</Label>
            <Input className="mt-1" value={nome} onChange={(e) => setNome(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && save()} placeholder={`Nome do(a) ${label}`} autoFocus />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancelar</Button>
            <Button onClick={save} className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white">Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Card de seção de cadastros ───────────────────────────────────────────────
function CatalogCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="border border-border/60 shadow-sm">
      <CardHeader className="pb-2 pt-4 px-4">
        <h3 className="text-sm font-semibold text-[#4E7D32] uppercase tracking-wide">{title}</h3>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        {children}
      </CardContent>
    </Card>
  );
}

// ─── Seção Clínica (Diagnósticos, Protocolos, Médicos) ───────────────────────
function ClinicalSection() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <CatalogCard title="Diagnósticos">
        <DiagnosesContent />
      </CatalogCard>
      <CatalogCard title="Protocolos">
        <ProtocolsContent />
      </CatalogCard>
      <CatalogCard title="Médicos">
        <DoctorsContent />
      </CatalogCard>
    </div>
  );
}

// ─── Seção Extravasamento ─────────────────────────────────────────────────────
function ExtravasamentoSection() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <CatalogCard title="Classificações">
        <SimpleList label="Classificação" endpoint="/ext-catalogs/ext_classificacoes" queryKey="cat-ext-classificacoes" />
      </CatalogCard>
      <CatalogCard title="Medicamentos">
        <SimpleList label="Medicamento" endpoint="/ext-catalogs/ext_medicamentos" queryKey="cat-ext-medicamentos" />
      </CatalogCard>
      <CatalogCard title="Vias de Acesso">
        <SimpleList label="Via de Acesso" endpoint="/ext-catalogs/ext_vias_acesso" queryKey="cat-ext-vias" />
      </CatalogCard>
      <CatalogCard title="Dispositivos">
        <SimpleList label="Dispositivo" endpoint="/ext-catalogs/ext_dispositivos" queryKey="cat-ext-dispositivos" />
      </CatalogCard>
      <CatalogCard title="Tipos de Compressa">
        <SimpleList label="Tipo de Compressa" endpoint="/ext-catalogs/ext_tipos_compressa" queryKey="cat-ext-compressas" />
      </CatalogCard>
      <CatalogCard title="Antídotos">
        <SimpleList label="Antídoto" endpoint="/ext-catalogs/ext_antidotos" queryKey="cat-ext-antidotos" />
      </CatalogCard>
    </div>
  );
}

// ─── Seção Reação Infusional ──────────────────────────────────────────────────
function ReacaoSection() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <CatalogCard title="Medicações">
        <SimpleList label="Medicação" endpoint="/ext-catalogs/ri_medicacoes" queryKey="cat-ri-medicacoes" />
      </CatalogCard>
      <CatalogCard title="Graus de Gravidade">
        <SimpleList label="Grau de Gravidade" endpoint="/ext-catalogs/ri_graus_gravidade" queryKey="cat-ri-gravidade" />
      </CatalogCard>
    </div>
  );
}

// ─── Seção Derramamento ───────────────────────────────────────────────────────
function DerramamentoSection() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <CatalogCard title="Medicamentos">
        <SimpleList label="Medicamento" endpoint="/ext-catalogs/der_medicamentos" queryKey="cat-der-medicamentos" />
      </CatalogCard>
      <CatalogCard title="Condutas">
        <SimpleList label="Conduta" endpoint="/ext-catalogs/der_condutas" queryKey="cat-der-condutas" />
      </CatalogCard>
      <CatalogCard title="Setores / Unidades">
        <SimpleList label="Setor/Unidade" endpoint="/ext-catalogs/der_setores" queryKey="cat-der-setores" />
      </CatalogCard>
    </div>
  );
}

// ─── Seção Monitoramento Oral ─────────────────────────────────────────────────
function MonitoramentoSection() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <CatalogCard title="Medicações Orais">
        <SimpleList label="Medicação Oral" endpoint="/ext-catalogs/mon_medicacoes_orais" queryKey="cat-mon-medicacoes-orais" />
      </CatalogCard>
    </div>
  );
}

// ─── Navegação lateral de seções ──────────────────────────────────────────────
const SECTIONS: { key: Section; label: string; icon: React.ElementType; desc: string }[] = [
  { key: 'clinical',       label: 'Clínico',           icon: Stethoscope,   desc: 'Diagnósticos, protocolos e médicos' },
  { key: 'extravasamento', label: 'Extravasamento',     icon: Droplets,      desc: 'Classificações, medicamentos, vias, dispositivos...' },
  { key: 'reacao',         label: 'Reação Infusional',  icon: AlertTriangle, desc: 'Medicações, gravidades e condutas' },
  { key: 'derramamento',   label: 'Derramamento',       icon: FlaskConical,  desc: 'Medicamentos e setores' },
  { key: 'monitoramento',  label: 'Monitoramento Oral', icon: Pill,          desc: 'Medicações orais' },
];

export function CadastrosPage() {
  const [active, setActive] = useState<Section>('clinical');
  const current = SECTIONS.find((s) => s.key === active)!;

  return (
    <div className="flex min-h-full">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r bg-white p-4 space-y-1 sticky top-0 self-start min-h-screen">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground px-2 mb-3">Módulos</p>
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          const isActive = s.key === active;
          return (
            <button
              key={s.key}
              onClick={() => setActive(s.key)}
              className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150 ${
                isActive
                  ? 'bg-[#4E7D32] text-white shadow-sm'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium leading-tight">{s.label}</p>
                <p className={`text-[10px] leading-tight truncate ${isActive ? 'text-white/70' : 'text-muted-foreground'}`}>{s.desc}</p>
              </div>
              {isActive && <ChevronRight className="h-3.5 w-3.5 ml-auto shrink-0" />}
            </button>
          );
        })}
      </aside>

      {/* Conteúdo */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        <div className="flex items-center gap-3 mb-2">
          <div className="rounded-xl bg-[#4E7D32]/10 p-2.5">
            <current.icon className="h-5 w-5 text-[#4E7D32]" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-900">{current.label}</h2>
            <p className="text-sm text-muted-foreground">{current.desc}</p>
          </div>
        </div>

        {active === 'clinical'       && <ClinicalSection />}
        {active === 'extravasamento' && <ExtravasamentoSection />}
        {active === 'reacao'         && <ReacaoSection />}
        {active === 'derramamento'   && <DerramamentoSection />}
        {active === 'monitoramento'  && <MonitoramentoSection />}
      </div>
    </div>
  );
}

// ─── Diagnósticos ─────────────────────────────────────────────────────────────
function DiagnosesContent() {
  const qc = useQueryClient();
  const { data, isLoading } = useCrudList<Diagnosis>('/catalogs/diagnoses', 'cadastros-diagnoses');
  const [editing, setEditing] = useState<Diagnosis | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [cid, setCid] = useState('');
  const [description, setDescription] = useState('');
  const [active, setActiveState] = useState(true);
  const [busy, setBusy] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [specialty, setSpecialty] = useState<Specialty>('oncologia');

  function refresh() { qc.invalidateQueries({ queryKey: ['cadastros-diagnoses'] }); qc.invalidateQueries({ queryKey: ['catalog-refs-active'] }); }

  function openCreate() { setSpecialty('oncologia'); setName(''); setCid(''); setDescription(''); setActiveState(true); setCreating(true); }
  function openEdit(d: Diagnosis) { setEditing(d); setName(d.name); setCid(d.cid ?? ''); setDescription(d.description ?? ''); setActiveState(d.active); setSpecialty(d.specialty ?? 'oncologia'); setInitialized(true); }
  function closeDialog() { setCreating(false); setEditing(null); setInitialized(false); }

  async function save() {
    if (!name.trim()) { toast.error('Nome obrigatório'); return; }
    setBusy(true);
    const body = { name: name.trim(), cid: cid.trim() || null, description: description.trim() || null, specialty, active };
    const ok = await handleApiAction(() => editing ? api(`/catalogs/diagnoses/${editing.id}`, { method: 'PUT', body }) : api('/catalogs/diagnoses', { method: 'POST', body }), editing ? 'Diagnóstico atualizado' : 'Diagnóstico criado');
    setBusy(false); if (ok) { refresh(); closeDialog(); }
  }

  async function toggleActive(item: Diagnosis) {
    const ok = await handleApiAction(() => api(`/catalogs/diagnoses/${item.id}/active`, { method: 'PATCH', body: { active: !item.active } }), item.active ? 'Diagnóstico desativado' : 'Diagnóstico reativado');
    if (ok) refresh();
  }

  async function remove(item: Diagnosis) {
    if (!confirm(`Excluir "${item.name}"?`)) return;
    const ok = await handleApiAction(() => api(`/catalogs/diagnoses/${item.id}`, { method: 'DELETE' }), 'Diagnóstico excluído');
    if (ok) refresh();
  }

  if (!initialized && editing) setInitialized(true);

  return (
    <>
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-muted-foreground">{isLoading ? 'Carregando...' : `${data?.length ?? 0} registro(s)`}</span>
        <Button size="sm" onClick={openCreate} className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white h-8 px-3 text-xs">
          <Plus className="h-3 w-3 mr-1" /> Novo
        </Button>
      </div>
      {isLoading && <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-[#4E7D32]" /></div>}
      {!isLoading && (data ?? []).length === 0 && <div className="text-center py-6 text-sm text-muted-foreground border-2 border-dashed rounded-lg">Nenhum diagnóstico cadastrado.</div>}
      <div className="space-y-1">
        {data?.map((item) => (
          <div key={item.id} className="flex items-center justify-between rounded-lg border bg-white px-3 py-2 hover:bg-gray-50">
            <div className="min-w-0">
              <p className={`text-sm font-medium truncate ${!item.active ? 'text-muted-foreground line-through' : ''}`}>{item.name}</p>
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
  <SpecialtyDot value={item.specialty ?? 'oncologia'} />
  {getSpecialtyMeta(item.specialty).label}{item.cid ? ` · CID ${item.cid}` : ''}
</p>
            </div>
            <div className="flex gap-1 shrink-0 ml-2">
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(item)}><Pencil className="h-3.5 w-3.5" /></Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => toggleActive(item)}>
                {item.active ? <PowerOff className="h-3.5 w-3.5 text-amber-500" /> : <Power className="h-3.5 w-3.5 text-green-600" />}
              </Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => remove(item)}><Trash2 className="h-3.5 w-3.5 text-red-500" /></Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={creating || !!editing} onOpenChange={(v) => !v && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar diagnóstico' : 'Novo diagnóstico'}</DialogTitle>
            <DialogDescription>Diagnósticos disponíveis para vinculação aos pacientes.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome *</Label><Input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
            <div><Label>CID</Label><Input className="mt-1" value={cid} onChange={(e) => setCid(e.target.value)} placeholder="ex: C50" /></div>
<fieldset>
  <legend className="text-sm font-medium">Área</legend>
  <p className="text-xs text-muted-foreground">Define em qual filtro (Oncologia, Hematologia ou Outras) o diagnóstico entra nos relatórios.</p>
  <div className="mt-2 grid grid-cols-3 gap-2">
    {SPECIALTIES.map((s) => (
      <label
        key={s.value}
        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${specialty === s.value ? 'border-foreground/40 bg-muted font-medium' : 'hover:bg-muted/60'}`}
      >
        <input type="radio" name="dx-specialty" value={s.value} checked={specialty === s.value} onChange={() => setSpecialty(s.value)} className="sr-only" />
        <SpecialtyDot value={s.value} />
        {s.short}
      </label>
    ))}
  </div>
</fieldset>
            <div><Label>Descrição</Label><Textarea className="mt-1" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">{active ? 'Ativo' : 'Inativo'}</p>
                <p className="text-xs text-muted-foreground">Aparece nos selects do sistema</p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => setActiveState(!active)}>
                {active ? <><PowerOff className="h-4 w-4 mr-1" /> Desativar</> : <><Power className="h-4 w-4 mr-1" /> Ativar</>}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog} disabled={busy}>Cancelar</Button>
            <Button onClick={save} disabled={busy} className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white">
              {busy && <Loader2 className="h-4 w-4 animate-spin mr-1" />} Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Protocolos ───────────────────────────────────────────────────────────────
function ProtocolsContent() {
  const qc = useQueryClient();
  const { data, isLoading } = useCrudList<Protocol>('/catalogs/protocols', 'cadastros-protocols');
  const [editing, setEditing] = useState<Protocol | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [totalCycles, setTotalCycles] = useState('');
  const [active, setActiveState] = useState(true);
  const [busy, setBusy] = useState(false);

  function refresh() { qc.invalidateQueries({ queryKey: ['cadastros-protocols'] }); qc.invalidateQueries({ queryKey: ['catalog-refs-active'] }); }
  function openCreate() { setName(''); setDescription(''); setTotalCycles(''); setActiveState(true); setCreating(true); }
  function openEdit(p: Protocol) { setEditing(p); setName(p.name); setDescription(p.description ?? ''); setTotalCycles(p.totalCycles ? String(p.totalCycles) : ''); setActiveState(p.active); }
  function closeDialog() { setCreating(false); setEditing(null); }

  async function save() {
    if (!name.trim()) { toast.error('Nome obrigatório'); return; }
    setBusy(true);
    const body = { name: name.trim(), description: description.trim() || null, totalCycles: totalCycles ? Number(totalCycles) : null, active };
    const ok = await handleApiAction(() => editing ? api(`/catalogs/protocols/${editing.id}`, { method: 'PUT', body }) : api('/catalogs/protocols', { method: 'POST', body }), editing ? 'Protocolo atualizado' : 'Protocolo criado');
    setBusy(false); if (ok) { refresh(); closeDialog(); }
  }

  async function toggleActive(item: Protocol) {
    const ok = await handleApiAction(() => api(`/catalogs/protocols/${item.id}/active`, { method: 'PATCH', body: { active: !item.active } }), item.active ? 'Protocolo desativado' : 'Protocolo reativado');
    if (ok) refresh();
  }

  async function remove(item: Protocol) {
    if (!confirm(`Excluir "${item.name}"?`)) return;
    const ok = await handleApiAction(() => api(`/catalogs/protocols/${item.id}`, { method: 'DELETE' }), 'Protocolo excluído');
    if (ok) refresh();
  }

  return (
    <>
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-muted-foreground">{isLoading ? 'Carregando...' : `${data?.length ?? 0} registro(s)`}</span>
        <Button size="sm" onClick={openCreate} className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white h-8 px-3 text-xs"><Plus className="h-3 w-3 mr-1" /> Novo</Button>
      </div>
      {isLoading && <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-[#4E7D32]" /></div>}
      {!isLoading && (data ?? []).length === 0 && <div className="text-center py-6 text-sm text-muted-foreground border-2 border-dashed rounded-lg">Nenhum protocolo cadastrado.</div>}
      <div className="space-y-1">
        {data?.map((item) => (
          <div key={item.id} className="flex items-center justify-between rounded-lg border bg-white px-3 py-2 hover:bg-gray-50">
            <div className="min-w-0">
              <p className={`text-sm font-medium truncate ${!item.active ? 'text-muted-foreground line-through' : ''}`}>{item.name}</p>
              {item.totalCycles && <p className="text-[10px] text-muted-foreground">{item.totalCycles} ciclos</p>}
            </div>
            <div className="flex gap-1 shrink-0 ml-2">
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(item)}><Pencil className="h-3.5 w-3.5" /></Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => toggleActive(item)}>
                {item.active ? <PowerOff className="h-3.5 w-3.5 text-amber-500" /> : <Power className="h-3.5 w-3.5 text-green-600" />}
              </Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => remove(item)}><Trash2 className="h-3.5 w-3.5 text-red-500" /></Button>
            </div>
          </div>
        ))}
      </div>
      <Dialog open={creating || !!editing} onOpenChange={(v) => !v && closeDialog()}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? 'Editar protocolo' : 'Novo protocolo'}</DialogTitle><DialogDescription>Esquemas terapêuticos dos tratamentos.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome *</Label><Input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
            <div><Label>Total de ciclos</Label><Input className="mt-1" type="number" value={totalCycles} onChange={(e) => setTotalCycles(e.target.value)} placeholder="ex: 6" /></div>
            <div><Label>Descrição</Label><Textarea className="mt-1" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div><p className="text-sm font-medium">{active ? 'Ativo' : 'Inativo'}</p><p className="text-xs text-muted-foreground">Aparece nos selects do sistema</p></div>
              <Button type="button" size="sm" variant="outline" onClick={() => setActiveState(!active)}>{active ? <><PowerOff className="h-4 w-4 mr-1" />Desativar</> : <><Power className="h-4 w-4 mr-1" />Ativar</>}</Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog} disabled={busy}>Cancelar</Button>
            <Button onClick={save} disabled={busy} className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white">{busy && <Loader2 className="h-4 w-4 animate-spin mr-1" />} Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Médicos ──────────────────────────────────────────────────────────────────
function DoctorsContent() {
  const qc = useQueryClient();
  const { data, isLoading } = useCrudList<Doctor>('/catalogs/doctors', 'cadastros-doctors');
  const [editing, setEditing] = useState<Doctor | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [crm, setCrm] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [active, setActiveState] = useState(true);
  const [busy, setBusy] = useState(false);

  function refresh() { qc.invalidateQueries({ queryKey: ['cadastros-doctors'] }); qc.invalidateQueries({ queryKey: ['catalog-refs-active'] }); }
  function openCreate() { setName(''); setCrm(''); setSpecialty(''); setActiveState(true); setCreating(true); }
  function openEdit(d: Doctor) { setEditing(d); setName(d.name); setCrm(d.crm ?? ''); setSpecialty(d.specialty ?? ''); setActiveState(d.active); }
  function closeDialog() { setCreating(false); setEditing(null); }

  async function save() {
    if (!name.trim()) { toast.error('Nome obrigatório'); return; }
    setBusy(true);
    const body = { name: name.trim(), crm: crm.trim() || null, specialty: specialty.trim() || null, active };
    const ok = await handleApiAction(() => editing ? api(`/catalogs/doctors/${editing.id}`, { method: 'PUT', body }) : api('/catalogs/doctors', { method: 'POST', body }), editing ? 'Médico atualizado' : 'Médico criado');
    setBusy(false); if (ok) { refresh(); closeDialog(); }
  }

  async function toggleActive(item: Doctor) {
    const ok = await handleApiAction(() => api(`/catalogs/doctors/${item.id}/active`, { method: 'PATCH', body: { active: !item.active } }), item.active ? 'Médico desativado' : 'Médico reativado');
    if (ok) refresh();
  }

  async function remove(item: Doctor) {
    if (!confirm(`Excluir "${item.name}"?`)) return;
    const ok = await handleApiAction(() => api(`/catalogs/doctors/${item.id}`, { method: 'DELETE' }), 'Médico excluído');
    if (ok) refresh();
  }

  return (
    <>
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-muted-foreground">{isLoading ? 'Carregando...' : `${data?.length ?? 0} registro(s)`}</span>
        <Button size="sm" onClick={openCreate} className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white h-8 px-3 text-xs"><Plus className="h-3 w-3 mr-1" /> Novo</Button>
      </div>
      {isLoading && <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-[#4E7D32]" /></div>}
      {!isLoading && (data ?? []).length === 0 && <div className="text-center py-6 text-sm text-muted-foreground border-2 border-dashed rounded-lg">Nenhum médico cadastrado.</div>}
      <div className="space-y-1">
        {data?.map((item) => (
          <div key={item.id} className="flex items-center justify-between rounded-lg border bg-white px-3 py-2 hover:bg-gray-50">
            <div className="min-w-0">
              <p className={`text-sm font-medium truncate ${!item.active ? 'text-muted-foreground line-through' : ''}`}>{item.name}</p>
              <p className="text-[10px] text-muted-foreground">{[item.crm && `CRM ${item.crm}`, item.specialty].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="flex gap-1 shrink-0 ml-2">
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(item)}><Pencil className="h-3.5 w-3.5" /></Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => toggleActive(item)}>
                {item.active ? <PowerOff className="h-3.5 w-3.5 text-amber-500" /> : <Power className="h-3.5 w-3.5 text-green-600" />}
              </Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => remove(item)}><Trash2 className="h-3.5 w-3.5 text-red-500" /></Button>
            </div>
          </div>
        ))}
      </div>
      <Dialog open={creating || !!editing} onOpenChange={(v) => !v && closeDialog()}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? 'Editar médico' : 'Novo médico'}</DialogTitle><DialogDescription>Médicos responsáveis pelos tratamentos.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome *</Label><Input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
            <div><Label>CRM</Label><Input className="mt-1" value={crm} onChange={(e) => setCrm(e.target.value)} /></div>
            <div><Label>Especialidade</Label><Input className="mt-1" value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="ex: Oncologia clínica" /></div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div><p className="text-sm font-medium">{active ? 'Ativo' : 'Inativo'}</p><p className="text-xs text-muted-foreground">Aparece nos selects do sistema</p></div>
              <Button type="button" size="sm" variant="outline" onClick={() => setActiveState(!active)}>{active ? <><PowerOff className="h-4 w-4 mr-1" />Desativar</> : <><Power className="h-4 w-4 mr-1" />Ativar</>}</Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog} disabled={busy}>Cancelar</Button>
            <Button onClick={save} disabled={busy} className="bg-[#4E7D32] hover:bg-[#6E9B4F] text-white">{busy && <Loader2 className="h-4 w-4 animate-spin mr-1" />} Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
