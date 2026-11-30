import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Calendar,
  CalendarCheck,
  CalendarX,
  CheckCircle2,
  Clock,
  HeartPulse,
  Info,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { api } from '@/lib/api';
import { MONTHS } from '@/lib/treatment';
import { PageHeader } from '@/components/PageHeader';
import { DashboardPatientsDialog } from '@/components/DashboardPatientsDialog';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface DashboardData {
  period: { from: string; to: string };
  totals: {
    totalPatients: number;
    emTratamentoAgora: number;
    novosIniciados: number;
  };
  situacaoAtual: {
    iniciandoAgora: number;
    continuando: number;
    aguardandoRetorno: number;
    suspensos: number;
    finalizados: number;
    obitos: number;
  };
  eventos: {
    inicioTratamento: number;
    todayCount: number;
    upcomingCount: number;
    activeDoctors: number;
  };
  topProtocols: { name: string; count: number }[];
  topDiagnoses: { name: string; count: number }[];
  byDoctor: { name: string; count: number }[];
  monthlyEvolution: { month: number; count: number }[];
}

const CHART_COLORS = [
  '#026873', '#3AA637', '#0EA5A4', '#4F46E5',
  '#D97706', '#DC2626', '#7C3AED', '#2F6F7A',
];

function shortName(value: string, limit = 18) {
  if (!value) return '';
  return value.length > limit ? `${value.slice(0, limit)}...` : value;
}

function doctorNameTwoLines(value: string) {
  if (!value) return '';
  const parts = value.trim().split(' ');
  if (parts.length === 1) return parts[0];
  return `${parts[0]}\n${parts[parts.length - 1]}`;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function yearStartISO() {
  return `${new Date().getFullYear()}-01-01`;
}

export function DashboardPage() {
  const [from, setFrom] = useState(yearStartISO());
  const [to, setTo] = useState(todayISO());
  const [appliedFrom, setAppliedFrom] = useState(from);
  const [appliedTo, setAppliedTo] = useState(to);
  const [drillMetric, setDrillMetric] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard', appliedFrom, appliedTo],
    queryFn: () => api<DashboardData>(`/dashboard?from=${appliedFrom}&to=${appliedTo}`),
  });

  function applyFilter() {
    setAppliedFrom(from);
    setAppliedTo(to);
  }

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader
          title="Dashboard"
          description="Indicadores gerais de acompanhamento oncológico"
        />
        <div className="mt-8 flex items-center justify-center text-muted-foreground">
          Carregando indicadores...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6">
        <PageHeader title="Dashboard" />
        <p className="mt-6 text-sm text-red-500">Falha ao carregar dashboard.</p>
      </div>
    );
  }

  const evolution = data.monthlyEvolution.map((m) => ({
    mes: MONTHS[m.month - 1].slice(0, 3),
    tratamentos: m.count,
  }));

  const protocols = data.topProtocols.map((item) => ({
    ...item,
    shortName: shortName(item.name, 20),
  }));

  const doctors = data.byDoctor.map((item) => ({
    ...item,
    shortName: doctorNameTwoLines(item.name),
  }));

  return (
    <div className="space-y-6 p-6 bg-[#F5F7FA] min-h-screen">
      <PageHeader
        title="Dashboard"
        description={`Indicadores gerais · Período de ${data.period.from} até ${data.period.to}`}
      />

      <Card className="border-0 shadow-sm rounded-2xl">
        <CardContent className="flex flex-wrap items-end gap-3 pt-5">
          <div className="space-y-1.5">
            <Label>De</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Até</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button onClick={applyFilter}>Aplicar</Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi
          icon={Users}
          label="Total de pacientes"
          sub="No período"
          value={data.totals.totalPatients}
          tone="primary"
          onClick={() => setDrillMetric('total')}
        />
        <Kpi
          icon={Activity}
          label="Em tratamento agora"
          sub="Iniciando + continuando"
          value={data.totals.emTratamentoAgora}
          tone="success"
        />
        <Kpi
          icon={UserPlus}
          label="Novos iniciados"
          sub="No período"
          value={data.totals.novosIniciados}
          tone="primary"
          onClick={() => setDrillMetric('inicioTratamento')}
        />
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800">Situação atual dos pacientes</h2>
          <p className="text-sm text-muted-foreground">
            Cada paciente entra em uma única categoria abaixo, pelo status mais recente dele no
            período — a soma das 6 bate com o Total de pacientes.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
          <SmallStat
            icon={HeartPulse}
            label="Iniciando agora"
            value={data.situacaoAtual.iniciandoAgora}
            onClick={() => setDrillMetric('iniciandoAgora')}
          />
          <SmallStat
            icon={Activity}
            label="Continuando"
            value={data.situacaoAtual.continuando}
            onClick={() => setDrillMetric('continuando')}
          />
          <SmallStat
            icon={Clock}
            label="Aguardando retorno"
            value={data.situacaoAtual.aguardandoRetorno}
            onClick={() => setDrillMetric('aguardandoRetorno')}
          />
          <SmallStat
            icon={CalendarX}
            label="Suspensos"
            value={data.situacaoAtual.suspensos}
            onClick={() => setDrillMetric('suspensos')}
          />
          <SmallStat
            icon={CheckCircle2}
            label="Finalizados"
            value={data.situacaoAtual.finalizados}
            onClick={() => setDrillMetric('finalizados')}
          />
          <SmallStat
            icon={UserX}
            label="Óbitos"
            value={data.situacaoAtual.obitos}
            onClick={() => setDrillMetric('obitos')}
          />
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800">Eventos do período selecionado</h2>
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            "Início de tratamento" conta um evento, não um status: todo paciente que começou em
            algum mês do período, mesmo que já tenha avançado pra continuação depois. Por isso
            pode se repetir com "Continuando" acima — não some os dois.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <SmallStat
            icon={HeartPulse}
            label="Início de tratamento"
            value={data.eventos.inicioTratamento}
            onClick={() => setDrillMetric('inicioTratamento')}
          />
          <SmallStat
            icon={CalendarCheck}
            label="Tratamentos hoje"
            value={data.eventos.todayCount}
            onClick={() => setDrillMetric('tratamentosHoje')}
          />
          <SmallStat
            icon={Calendar}
            label="Próximos tratamentos"
            value={data.eventos.upcomingCount}
            onClick={() => setDrillMetric('proximosTratamentos')}
          />
          <SmallStat icon={Users} label="Médicos ativos" value={data.eventos.activeDoctors} />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardHeader>
            <CardTitle>Evolução mensal</CardTitle>
            <CardDescription>Quantidade de tratamentos por mês</CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={evolution} margin={{ top: 25, right: 25, left: 0, bottom: 10 }}>
                <defs>
                  <linearGradient id="areaEvolution" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#026873" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#026873" stopOpacity={0.02} />
                  </linearGradient>
                  <filter id="lineShadow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#026873" floodOpacity="0.25" />
                  </filter>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="mes" fontSize={12} stroke="#6B7280" />
                <YAxis allowDecimals={false} fontSize={12} stroke="#6B7280" />
                <Tooltip
                  contentStyle={{ borderRadius: '14px', border: 'none', boxShadow: '0 6px 24px rgba(0,0,0,0.12)' }}
                />
                <Area
                  type="monotone"
                  dataKey="tratamentos"
                  stroke="#026873"
                  strokeWidth={3}
                  fill="url(#areaEvolution)"
                  filter="url(#lineShadow)"
                  dot={{ r: 5, fill: '#3AA637', stroke: '#026873', strokeWidth: 2 }}
                >
                  <LabelList dataKey="tratamentos" position="top" fontSize={12} fill="#026873" />
                </Area>
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm rounded-2xl">
          <CardHeader>
            <CardTitle>Protocolos mais utilizados</CardTitle>
            <CardDescription>Protocolos com maior frequência no período</CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={protocols} layout="vertical" margin={{ top: 10, right: 45, left: 10, bottom: 10 }}>
                <defs>
                  <linearGradient id="barProtocol3d" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#0B7C86" />
                    <stop offset="45%" stopColor="#026873" />
                    <stop offset="100%" stopColor="#014B54" />
                  </linearGradient>
                  <filter id="barShadowTeal" x="-20%" y="-20%" width="150%" height="150%">
                    <feDropShadow dx="3" dy="4" stdDeviation="3" floodColor="#0F172A" floodOpacity="0.25" />
                  </filter>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="shortName" width={145} fontSize={11} tick={{ fill: '#4B5563' }} />
                <Tooltip
                  formatter={(value) => [`${value}`, 'Quantidade']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.name ?? ''}
                  contentStyle={{ borderRadius: '14px', border: 'none', boxShadow: '0 6px 24px rgba(0,0,0,0.12)' }}
                />
                <Bar dataKey="count" fill="url(#barProtocol3d)" radius={[0, 10, 10, 0]} filter="url(#barShadowTeal)">
                  <LabelList dataKey="count" position="right" fontSize={12} fontWeight={700} fill="#026873" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm rounded-2xl">
          <CardHeader>
            <CardTitle>Diagnósticos mais frequentes</CardTitle>
            <CardDescription>Distribuição dos principais diagnósticos no período</CardDescription>
          </CardHeader>
          <CardContent className="h-[390px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <defs>
                  <filter id="pieShadow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#0F172A" floodOpacity="0.18" />
                  </filter>
                </defs>
                <Pie
                  data={data.topDiagnoses}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="42%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={3}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  filter="url(#pieShadow)"
                  labelLine={false}
                  label={({ percent }) => `${((percent ?? 0) * 100).toFixed(0)}%`}
                >
                  {data.topDiagnoses.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px', border: 'none', boxShadow: '0 6px 24px rgba(0,0,0,0.12)',
                    fontSize: '13px', backgroundColor: '#FFFFFF',
                  }}
                />
                <Legend
                  verticalAlign="bottom"
                  align="center"
                  iconType="circle"
                  wrapperStyle={{ fontSize: '11px', lineHeight: '18px', paddingTop: '16px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm rounded-2xl">
          <CardHeader>
            <CardTitle>Pacientes por médico</CardTitle>
            <CardDescription>Pacientes distintos por médico responsável, no período</CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={doctors} margin={{ top: 30, right: 20, left: 0, bottom: 35 }}>
                <defs>
                  <linearGradient id="barDoctor3d" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7BC943" />
                    <stop offset="45%" stopColor="#3AA637" />
                    <stop offset="100%" stopColor="#247A26" />
                  </linearGradient>
                  <filter id="barShadowGreen" x="-20%" y="-20%" width="150%" height="150%">
                    <feDropShadow dx="3" dy="5" stdDeviation="4" floodColor="#0F172A" floodOpacity="0.22" />
                  </filter>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis
                  dataKey="shortName"
                  fontSize={11}
                  interval={0}
                  height={75}
                  tick={({ x, y, payload }) => {
                    const lines = String(payload.value).split('\n');
                    return (
                      <g transform={`translate(${x},${y + 12})`}>
                        {lines.map((line, index) => (
                          <text key={line} x={0} y={index * 13} textAnchor="middle" fill="#374151" fontSize={11} fontWeight={600}>
                            {line}
                          </text>
                        ))}
                      </g>
                    );
                  }}
                />
                <YAxis allowDecimals={false} />
                <Tooltip
                  formatter={(value) => [`${value}`, 'Pacientes']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.name ?? ''}
                  contentStyle={{ borderRadius: '14px', border: 'none', boxShadow: '0 6px 24px rgba(0,0,0,0.12)' }}
                />
                <Bar dataKey="count" fill="url(#barDoctor3d)" radius={[10, 10, 2, 2]} filter="url(#barShadowGreen)">
                  <LabelList dataKey="count" position="top" fontSize={12} fontWeight={700} fill="#3AA637" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <DashboardPatientsDialog
        metric={drillMetric}
        from={data.period.from}
        to={data.period.to}
        onClose={() => setDrillMetric(null)}
      />
    </div>
  );
}

function Kpi({
  icon: Icon,
  label,
  sub,
  value,
  tone,
  onClick,
}: {
  icon: typeof Users;
  label: string;
  sub?: string;
  value: number;
  tone: 'primary' | 'success' | 'danger';
  onClick?: () => void;
}) {
  const palette = {
    primary: 'bg-[#026873]/10 text-[#026873]',
    success: 'bg-[#3AA637]/10 text-[#3AA637]',
    danger: 'bg-red-100 text-red-600',
  };

  return (
    <Card
      className={`border-0 shadow-sm rounded-2xl ${onClick ? 'cursor-pointer transition-shadow hover:shadow-md' : ''}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
    >
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
          <p className="mt-2 text-4xl font-bold text-slate-800">{value}</p>
          {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
        </div>
        <div className={`rounded-xl p-3 ${palette[tone]}`}>
          <Icon className="h-6 w-6" />
        </div>
      </CardContent>
    </Card>
  );
}

function SmallStat({
  icon: Icon,
  label,
  value,
  onClick,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  onClick?: () => void;
}) {
  return (
    <Card
      className={`border-0 shadow-sm rounded-2xl ${onClick ? 'cursor-pointer transition-shadow hover:shadow-md' : ''}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
    >
      <CardContent className="flex items-center gap-4 p-5">
        <div className="rounded-xl bg-slate-100 p-3 text-slate-600">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="text-2xl font-bold text-slate-800">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}
