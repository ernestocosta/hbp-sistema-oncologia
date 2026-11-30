import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { DayProgressMeter } from '@/components/DayProgressMeter';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  ConfirmacaoItem,
  ConfirmacaoStatus,
  STATUS_META,
  agruparPorBox,
  contarStatus,
  formatDataCompleta,
  formatDataLabel,
  formatHora,
  hojeISO,
  iniciais,
  somarDias,
} from '@/lib/confirmacao';

export function ConfirmacaoOncologicaPanel() {
  const { hasAnyRole } = useAuth();
  const podeEditarBase = hasAnyRole(['admin', 'editor']);
  const queryClient = useQueryClient();
  const [data, setData] = useState(hojeISO());
  const [filtro, setFiltro] = useState<'TODOS' | ConfirmacaoStatus>('TODOS');
  const [busca, setBusca] = useState('');
  const [boxFiltro, setBoxFiltro] = useState('all');

  const queryKey = ['confirmacao-oncologica', data];

  const { data: resposta, isFetching } = useQuery({
    queryKey,
    queryFn: () => api<{ data: string; agenda: ConfirmacaoItem[] }>(`/confirmacao-oncologica?data=${data}`),
    refetchInterval: data === hojeISO() ? 60_000 : false,
  });

  const agenda = resposta?.agenda ?? [];
  const somenteLeitura = data !== hojeISO();
  const podeEditar = podeEditarBase && !somenteLeitura;

  const contagem = useMemo(() => contarStatus(agenda), [agenda]);

  const boxes = useMemo(
    () => Array.from(new Set(agenda.map((a) => a.boxSala || 'Sem box definido'))).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [agenda],
  );

  const filtrada = useMemo(() => {
    return agenda.filter((item) => {
      if (filtro !== 'TODOS' && item.status !== filtro) return false;
      if (boxFiltro !== 'all' && (item.boxSala || 'Sem box definido') !== boxFiltro) return false;
      if (busca.trim() && !item.paciente.toLowerCase().includes(busca.trim().toLowerCase())) return false;
      return true;
    });
  }, [agenda, filtro, boxFiltro, busca]);

  const grupos = useMemo(() => agruparPorBox(filtrada), [filtrada]);

  const mutation = useMutation({
    mutationFn: (input: { id: number; status: ConfirmacaoStatus; pesoKg?: number | null; observacao?: string | null }) =>
      api(`/confirmacao-oncologica/${input.id}`, {
        method: 'PATCH',
        body: { status: input.status, pesoKg: input.pesoKg, observacao: input.observacao },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar confirmação');
    },
  });

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-primary-light/50 via-card to-card">
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">Confirmação de presença · Oncologia</h2>
              <p className="text-sm capitalize text-muted-foreground">{formatDataCompleta(data)}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" onClick={() => setData(somarDias(data, -1))} aria-label="Dia anterior">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-[92px] rounded-full border border-border bg-muted px-3 py-1 text-center text-xs font-medium text-foreground">
                {formatDataLabel(data)}
              </span>
              <Button variant="outline" size="icon" onClick={() => setData(somarDias(data, 1))} aria-label="Próximo dia">
                <ChevronRight className="h-4 w-4" />
              </Button>
              {data !== hojeISO() && (
                <Button variant="secondary" size="sm" onClick={() => setData(hojeISO())}>
                  Voltar pra hoje
                </Button>
              )}
            </div>
          </div>
          <DayProgressMeter contagem={contagem} total={agenda.length} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 pt-5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar paciente..."
              className="w-full rounded-md border border-input bg-background py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(['TODOS', 'CONFIRMADO', 'EM_ESPERA', 'ADIADO', 'PENDENTE'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setFiltro(s)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  filtro === s ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-muted-foreground hover:bg-muted',
                )}
              >
                {s === 'TODOS' ? 'Todos' : STATUS_META[s].label}
                {s !== 'TODOS' && ` · ${contagem[s]}`}
              </button>
            ))}
          </div>

          <Select value={boxFiltro} onValueChange={setBoxFiltro}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Box/sala" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os boxes</SelectItem>
              {boxes.map((b) => (
                <SelectItem key={b} value={b}>{b}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button variant="outline" size="sm" onClick={() => queryClient.invalidateQueries({ queryKey })}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isFetching && 'animate-spin')} />
            Atualizar agenda
          </Button>
        </CardContent>
      </Card>

      {somenteLeitura && (
        <div className="flex items-center gap-2 rounded-md border border-warning bg-warning/10 px-4 py-2 text-sm text-warning-foreground">
          <CalendarClock className="h-4 w-4 shrink-0" />
          Consultando um dia diferente de hoje — somente leitura, sem opção de confirmar.
        </div>
      )}

      {grupos.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            Nenhum paciente encontrado com esse filtro.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
          {grupos.map((grupo) => (
            <div key={grupo.box} className="space-y-3">
              <h3 className="border-b border-border pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {grupo.box} · {grupo.itens.length}
              </h3>
              <div className="space-y-3">
                {grupo.itens.map((item) => (
                  <PatientCard
                    key={item.id}
                    item={item}
                    podeEditar={podeEditar}
                    onStatusChange={(status) => mutation.mutate({ id: item.id, status, pesoKg: item.pesoKg, observacao: item.observacao })}
                    onSalvarDetalhes={(pesoKg, observacao) => {
                      const status = item.status === 'PENDENTE' ? 'EM_ESPERA' : item.status;
                      mutation.mutate({ id: item.id, status, pesoKg, observacao });
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PatientCard({
  item,
  podeEditar,
  onStatusChange,
  onSalvarDetalhes,
}: {
  item: ConfirmacaoItem;
  podeEditar: boolean;
  onStatusChange: (status: ConfirmacaoStatus) => void;
  onSalvarDetalhes: (pesoKg: number | null, observacao: string | null) => void;
}) {
  const meta = STATUS_META[item.status];
  return (
    <div className={cn('rounded-xl border-2 bg-card p-4 transition-shadow hover:shadow-md', meta.cardBorder)}>
      <div className="mb-3 flex items-center justify-between">
        <Badge className={meta.badge}>{meta.label}</Badge>
        <span className="text-xs text-muted-foreground">
          {formatHora(item.inicio)} - {formatHora(item.fim)}
        </span>
      </div>
      <div className="mb-3 flex items-center gap-3">
        <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold', meta.avatarBg, meta.avatarText)}>
          {iniciais(item.paciente)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{item.paciente}</p>
          <p className="text-xs text-muted-foreground">
            Agend. #{item.id} · {item.boxSala || 'Sem box'}
          </p>
        </div>
      </div>

      {podeEditar ? (
        <>
          <div className="mb-3 flex gap-1.5">
            <Button
              size="sm"
              variant={item.status === 'CONFIRMADO' ? 'secondary' : 'outline'}
              className="flex-1 px-2 text-xs"
              onClick={() => onStatusChange(item.status === 'CONFIRMADO' ? 'PENDENTE' : 'CONFIRMADO')}
            >
              Confirmar
            </Button>
            <Button
              size="sm"
              variant={item.status === 'EM_ESPERA' ? 'warning' : 'outline'}
              className="flex-1 px-2 text-xs"
              onClick={() => onStatusChange(item.status === 'EM_ESPERA' ? 'PENDENTE' : 'EM_ESPERA')}
            >
              Em espera
            </Button>
            <Button
              size="sm"
              variant={item.status === 'ADIADO' ? 'destructive' : 'outline'}
              className="flex-1 px-2 text-xs"
              onClick={() => onStatusChange(item.status === 'ADIADO' ? 'PENDENTE' : 'ADIADO')}
            >
              Adiar
            </Button>
          </div>
          <div className="flex gap-2">
            <label className="text-xs text-muted-foreground">
              Peso (kg)
              <input
                type="number"
                step="0.1"
                defaultValue={item.pesoKg ?? ''}
                onBlur={(e) => onSalvarDetalhes(e.target.value === '' ? null : Number(e.target.value), item.observacao)}
                className="mt-1 block w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
              />
            </label>
            <label className="flex-1 text-xs text-muted-foreground">
              Observação
              <input
                type="text"
                defaultValue={item.observacao ?? ''}
                onBlur={(e) => onSalvarDetalhes(item.pesoKg, e.target.value || null)}
                className="mt-1 block w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
              />
            </label>
          </div>
        </>
      ) : (
        (item.pesoKg != null || item.observacao) && (
          <p className="text-xs text-muted-foreground">
            {item.pesoKg != null && `Peso do dia: ${item.pesoKg} kg`}
            {item.pesoKg != null && item.observacao && ' · '}
            {item.observacao}
          </p>
        )
      )}
    </div>
  );
}
