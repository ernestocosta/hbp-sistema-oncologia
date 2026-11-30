import { STATUS_META, STATUS_ORDER, type ConfirmacaoStatus } from '@/lib/confirmacao';
import { cn } from '@/lib/utils';

interface DayProgressMeterProps {
  contagem: Record<ConfirmacaoStatus, number>;
  total: number;
  size?: 'sm' | 'lg';
}

export function DayProgressMeter({ contagem, total, size = 'sm' }: DayProgressMeterProps) {
  const confirmado = contagem.CONFIRMADO;
  const pct = total > 0 ? Math.round((confirmado / total) * 100) : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn('font-bold tabular-nums text-foreground', size === 'lg' ? 'text-3xl' : 'text-xl')}>
          {pct}%
        </span>
        <span className="text-xs font-medium text-muted-foreground">
          {confirmado} de {total} confirmados hoje
        </span>
      </div>
      <div className={cn('flex w-full overflow-hidden rounded-full bg-muted', size === 'lg' ? 'h-3' : 'h-2')}>
        {total === 0 ? (
          <div className="h-full w-full bg-muted" />
        ) : (
          STATUS_ORDER.map((status) => {
            const valor = contagem[status];
            if (!valor) return null;
            return (
              <div
                key={status}
                className={cn('h-full transition-all duration-500 ease-out', STATUS_META[status].barBg)}
                style={{ width: `${(valor / total) * 100}%` }}
                title={`${STATUS_META[status].label}: ${valor}`}
              />
            );
          })
        )}
      </div>
    </div>
  );
}
