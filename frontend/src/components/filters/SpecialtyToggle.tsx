import { useRef } from 'react';
import { SPECIALTIES, getSpecialtyMeta, type Specialty } from '@/lib/specialty';
import { cn } from '@/lib/utils';

export function SpecialtyDot({ value, className }: { value: string | null | undefined; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block h-2 w-2 shrink-0 rounded-full', getSpecialtyMeta(value).dot, className)}
    />
  );
}

export function SpecialtyTag({ value }: { value: string | null | undefined }) {
  const meta = getSpecialtyMeta(value);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-medium',
        meta.tag,
      )}
    >
      <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
      {meta.short}
    </span>
  );
}

interface Props {
  value: Specialty | 'all';
  onChange: (v: Specialty | 'all') => void;
  /** contagem por área, opcional (aparece ao lado do nome) */
  counts?: Partial<Record<Specialty | 'all', number>>;
  className?: string;
}

const OPTIONS: { value: Specialty | 'all'; label: string; short: string }[] = [
  { value: 'all', label: 'Todas', short: 'Todas' },
  ...SPECIALTIES.map((s) => ({ value: s.value, label: s.value === 'outras' ? 'Outras' : s.label, short: s.short })),
];

/** Seletor de área: Todas | Oncologia | Hematologia | Outras (radiogroup com setas). */
export function SpecialtyToggle({ value, onChange, counts, className }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (index + dir + OPTIONS.length) % OPTIONS.length;
    onChange(OPTIONS[next].value);
    refs.current[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label="Área"
      className={cn('inline-flex h-9 w-full items-stretch rounded-md border border-input bg-[#F1F4F7] p-0.5', className)}
    >
      {OPTIONS.map((o, i) => {
        const active = value === o.value;
        const count = counts?.[o.value];
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] px-2 sm:px-2.5 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'bg-white text-foreground shadow-[0_1px_2px_rgba(16,24,40,0.08),0_1px_1px_rgba(16,24,40,0.04)]'
                : 'text-[#5B6776] hover:text-foreground',
            )}
          >
            {o.value !== 'all' && <SpecialtyDot value={o.value} />}
            <span className="sm:hidden">{o.short}</span>
            <span className="hidden sm:inline">{o.label}</span>
            {count !== undefined && (
              <span className="tabular-nums text-[11.5px] font-normal text-muted-foreground">{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
