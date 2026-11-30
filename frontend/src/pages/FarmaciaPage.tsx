import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock3, Maximize2, Minimize2, RefreshCw, Users, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { PageHeader } from '@/components/PageHeader';
import { DayProgressMeter } from '@/components/DayProgressMeter';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  ConfirmacaoItem,
  STATUS_META,
  STATUS_ORDER,
  agruparPorBox,
  contarStatus,
  formatDataCompleta,
  formatHora,
  hojeISO,
  iniciais,
} from '@/lib/confirmacao';

export function FarmaciaPage() {
  const { user } = useAuth();
  const [fullscreen, setFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const hoje = hojeISO();

  const { data: resposta, isFetching } = useQuery({
    queryKey: ['confirmacao-oncologica', hoje, 'farmacia'],
    queryFn: () => api<{ data: string; agenda: ConfirmacaoItem[] }>(`/confirmacao-oncologica?data=${hoje}`),
    refetchInterval: 5_000,
  });

  const agenda = useMemo(
    () => [...(resposta?.agenda ?? [])].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)),
    [resposta],
  );

  const grupos = useMemo(() => agruparPorBox(agenda), [agenda]);
  const contagem = useMemo(() => contarStatus(agenda), [agenda]);

  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await containerRef.current?.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  };

  return (
    <div ref={containerRef} className={cn('space-y-5 p-6', fullscreen && 'h-full overflow-y-auto bg-background')}>
      <PageHeader
        title="Farmácia"
        description={`Pacientes confirmados pela enfermagem, em tempo real · ${formatDataCompleta(hoje)}`}
        actions={
          <>
            {user && (
              <div className="flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-light text-[10px] font-bold text-primary">
                  {iniciais(user.fullName)}
                </div>
                <span className="text-xs font-medium text-foreground">{user.fullName}</span>
              </div>
            )}
            <Badge variant="outline">Leitura</Badge>
            <Button variant="outline" size="sm" onClick={toggleFullscreen}>
              {fullscreen ? <Minimize2 className="mr-2 h-4 w-4" /> : <Maximize2 className="mr-2 h-4 w-4" />}
              {fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            </Button>
          </>
        }
      />

      <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-primary-light/50 via-card to-card">
        <CardContent className="space-y-4 pt-5">
          <DayProgressMeter contagem={contagem} total={agenda.length} size="lg" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Total" value={agenda.length} icon={Users} iconBg="bg-primary-light" iconText="text-primary" />
            <Tile label="Confirmado" value={contagem.CONFIRMADO} icon={CheckCircle2} iconBg="bg-secondary-light" iconText="text-secondary-dark" />
            <Tile label="Em espera" value={contagem.EM_ESPERA} icon={Clock3} iconBg="bg-warning/15" iconText="text-warning" />
            <Tile label="Adiado" value={contagem.ADIADO} icon={XCircle} iconBg="bg-danger/15" iconText="text-danger" />
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
        Atualiza automaticamente a cada 5 segundos
      </div>

      {agenda.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            Nenhum paciente na agenda oncológica de hoje.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {grupos.map((grupo) => (
            <div key={grupo.box} className="space-y-3">
              <h3 className="border-b border-border pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {grupo.box} · {grupo.itens.length}
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {grupo.itens.map((item) => {
                  const meta = STATUS_META[item.status];
                  return (
                    <Card key={item.id} className={cn('border-2 transition-shadow hover:shadow-md', meta.cardBorder)}>
                      <CardContent className="space-y-3 pt-5">
                        <div className="flex items-center justify-between">
                          <Badge className={meta.badge}>{meta.label}</Badge>
                          <span className="text-xs text-muted-foreground">{formatHora(item.inicio)}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold', meta.avatarBg, meta.avatarText)}>
                            {iniciais(item.paciente)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium">{item.paciente}</p>
                            <p className="text-xs text-muted-foreground">Agend. #{item.id}</p>
                          </div>
                        </div>
                        {(item.pesoKg != null || item.observacao) && (
                          <p className="text-xs text-muted-foreground">
                            {item.pesoKg != null && `Peso do dia: ${item.pesoKg} kg`}
                            {item.pesoKg != null && item.observacao && ' · '}
                            {item.observacao}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Tile({
  label,
  value,
  icon: Icon,
  iconBg,
  iconText,
}: {
  label: string;
  value: number;
  icon: typeof Users;
  iconBg: string;
  iconText: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card/80 p-4">
      <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', iconBg, iconText)}>
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <p className="text-lg font-bold leading-none text-foreground">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}
