import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Calendar, CalendarCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { MONTHS, STATUS_OPTIONS, formatDate, getStatusMeta, isOverdue, isToday } from '@/lib/treatment';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { ConfirmacaoOncologicaPanel } from '@/components/ConfirmacaoOncologicaPanel';

interface AgendaItem {
  id: string;
  patientId: string;
  patientName: string;
  cycle: string | null;
  status: string;
  nextTreatmentDate: string | null;
  lastTreatmentDate: string | null;
  doctorName: string | null;
  protocolName: string | null;
}

interface RefItem { id: string; name: string }

export function AgendaPage() {
  const [fDoctor, setFDoctor] = useState('all');
  const [fProto, setFProto] = useState('all');
  const [fStatus, setFStatus] = useState('all');

  const { data: items } = useQuery({
    queryKey: ['agenda'],
    queryFn: () => api<AgendaItem[]>('/agenda'),
  });

  const { data: catalogs } = useQuery({
    queryKey: ['agenda-refs'],
    queryFn: async () => {
      const [doctors, protocols] = await Promise.all([
        api<RefItem[]>('/catalogs/doctors'),
        api<RefItem[]>('/catalogs/protocols'),
      ]);
      return { doctors, protocols };
    },
  });

  const filtered = useMemo(() => {
    const rows = items ?? [];
    return rows.filter((r) => {
      if (fDoctor !== 'all' && r.doctorName !== catalogs?.doctors.find((d) => d.id === fDoctor)?.name) return false;
      if (fProto !== 'all' && r.protocolName !== catalogs?.protocols.find((p) => p.id === fProto)?.name) return false;
      if (fStatus !== 'all' && r.status !== fStatus) return false;
      return r.nextTreatmentDate;
    });
  }, [items, catalogs, fDoctor, fProto, fStatus]);

  const today = filtered.filter((t) => isToday(t.nextTreatmentDate));
  const overdue = filtered.filter((t) => isOverdue(t.nextTreatmentDate, t.status));
  const upcoming7 = filtered.filter((t) => {
    if (!t.nextTreatmentDate) return false;
    const d = new Date(`${t.nextTreatmentDate.slice(0, 10)}T00:00:00`);
    const now = new Date();
    const diff = (d.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000;
    return diff > 0 && diff <= 7;
  });
  const noNext = (items ?? []).filter((t) => !t.nextTreatmentDate);

  // Calendário mensal
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();
  const byDay = new Map<number, AgendaItem[]>();
  filtered.forEach((t) => {
    if (!t.nextTreatmentDate) return;
    const d = new Date(`${t.nextTreatmentDate.slice(0, 10)}T00:00:00`);
    if (d.getMonth() === month && d.getFullYear() === year) {
      const k = d.getDate();
      byDay.set(k, [...(byDay.get(k) ?? []), t]);
    }
  });
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay(); // 0=domingo

  return (
    <div className="space-y-5 p-6">
      <PageHeader title="Agenda de Tratamentos" description={`${MONTHS[month]} de ${year}`} />

      <Card>
        <CardContent className="grid grid-cols-1 gap-3 pt-5 md:grid-cols-3">
          <Filter
            value={fDoctor}
            onChange={setFDoctor}
            options={[{ value: 'all', label: 'Todos médicos' }, ...(catalogs?.doctors ?? []).map((d) => ({ value: d.id, label: d.name }))]}
          />
          <Filter
            value={fProto}
            onChange={setFProto}
            options={[{ value: 'all', label: 'Todos protocolos' }, ...(catalogs?.protocols ?? []).map((d) => ({ value: d.id, label: d.name }))]}
          />
          <Filter
            value={fStatus}
            onChange={setFStatus}
            options={[{ value: 'all', label: 'Todos status' }, ...STATUS_OPTIONS.map((s) => ({ value: s.value, label: s.label }))]}
          />
        </CardContent>
      </Card>

      <Tabs defaultValue="dia">
        <TabsList>
          <TabsTrigger value="dia">Hoje · {today.length}</TabsTrigger>
          <TabsTrigger value="semana">Semana · {upcoming7.length}</TabsTrigger>
          <TabsTrigger value="mes">Mês</TabsTrigger>
          <TabsTrigger value="atrasados">Atrasados · {overdue.length}</TabsTrigger>
          <TabsTrigger value="sem-data">Sem data · {noNext.length}</TabsTrigger>
                      <TabsTrigger value="confirmacao">Confirmacao</TabsTrigger>
        </TabsList>

        <TabsContent value="dia">
          <AgendaList title="Tratamentos de hoje" icon={CalendarCheck} list={today} empty="Nenhum tratamento agendado para hoje." />
        </TabsContent>
        <TabsContent value="semana">
          <AgendaList title="Próximos 7 dias" icon={Calendar} list={upcoming7} empty="Sem tratamentos nos próximos 7 dias." />
        </TabsContent>
        <TabsContent value="atrasados">
          <AgendaList title="Pacientes atrasados" icon={AlertTriangle} list={overdue} empty="Nenhum paciente atrasado." tone="danger" />
        </TabsContent>
        <TabsContent value="sem-data">
          <AgendaList title="Sem próxima data definida" icon={Calendar} list={noNext} empty="Todos os pacientes têm próxima data definida." />
        </TabsContent>
                  <TabsContent value="confirmacao">
                              <ConfirmacaoOncologicaPanel />
                                        </TabsContent>
        <TabsContent value="mes">
          <Card>
            <CardHeader>
              <CardTitle>Visão mensal · {MONTHS[month]}/{year}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-2 text-center text-xs text-muted-foreground mb-2">
                {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-2 text-sm">
                {Array.from({ length: firstWeekday }).map((_, i) => (
                  <div key={`pad-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                  const items = byDay.get(day) ?? [];
                  const isCurrentDay = day === now.getDate();
                  return (
                    <div
                      key={day}
                      className={cn(
                        'min-h-[80px] rounded-md border p-2',
                        items.length > 0 && 'border-primary/30 bg-primary-light/50',
                        isCurrentDay && 'ring-2 ring-secondary',
                      )}
                    >
                      <div className="text-xs font-medium">{day}</div>
                      {items.slice(0, 3).map((t) => (
                        <div key={t.id} className="truncate text-[10px] text-primary">
                          {t.patientName}
                        </div>
                      ))}
                      {items.length > 3 && (
                        <div className="text-[10px] text-muted-foreground">+{items.length - 3}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AgendaList({
  title,
  icon: Icon,
  list,
  empty,
  tone,
}: {
  title: string;
  icon: typeof Calendar;
  list: AgendaItem[];
  empty: string;
  tone?: 'danger';
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className={cn('h-5 w-5', tone === 'danger' ? 'text-danger' : 'text-primary')} />
          {title} · {list.length}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {list.length === 0 && <p className="text-sm text-muted-foreground">{empty}</p>}
        <ul className="divide-y">
          {list.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="font-medium">{t.patientName}</p>
                <p className="text-xs text-muted-foreground">
                  {t.protocolName ?? '—'} · Ciclo {t.cycle ?? '—'} · {t.doctorName ?? '—'}
                </p>
              </div>
              <div className="text-right">
                <Badge className={getStatusMeta(t.status).tone}>{getStatusMeta(t.status).label}</Badge>
                <p className="mt-1 text-xs text-muted-foreground">{formatDate(t.nextTreatmentDate)}</p>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function Filter({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger>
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
