import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MultiOption {
  value: string;
  label: string;
  /** elemento antes do nome (ex.: ponto de cor da área) */
  leading?: React.ReactNode;
}

interface Props {
  /** nome do filtro no plural, ex.: "Médicos" */
  label: string;
  /** texto quando nada está marcado, ex.: "Todos médicos" */
  allLabel: string;
  options: MultiOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  searchPlaceholder?: string;
  align?: 'left' | 'right';
  className?: string;
}

function normalize(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Filtro com seleção múltipla: botão no formato dos selects da tela e um
 * painel com busca e caixas de marcação. Nada marcado = "todos".
 */
export function MultiSelectFilter({
  label,
  allLabel,
  options,
  selected,
  onChange,
  searchPlaceholder = 'Buscar...',
  align = 'left',
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const panelId = useId();

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const visible = useMemo(() => {
    const t = normalize(term.trim());
    if (!t) return options;
    return options.filter((o) => normalize(o.label).includes(t));
  }, [options, term]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setTerm('');
  }, [open]);

  function toggle(value: string) {
    if (selectedSet.has(value)) onChange(selected.filter((v) => v !== value));
    else onChange([...selected, value]);
  }

  function selectVisible() {
    const next = new Set(selected);
    visible.forEach((o) => next.add(o.value));
    onChange(Array.from(next));
  }

  const selectedLabels = options.filter((o) => selectedSet.has(o.value)).map((o) => o.label);
  // Valores marcados que não existem mais nas opções (ex.: área mudou)
  const count = selectedLabels.length;

  let summary: React.ReactNode = <span className="truncate">{allLabel}</span>;
  if (count === 1) summary = <span className="truncate">{selectedLabels[0]}</span>;
  if (count > 1)
    summary = (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate">{label}</span>
        <span className="rounded-full bg-[#4E7D32] px-1.5 py-px text-[11px] font-semibold tabular-nums leading-4 text-white">
          {count}
        </span>
      </span>
    );

  return (
    <div ref={rootRef} className={cn('relative min-w-0', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={count === 0 ? `${label}: todos` : `${label}: ${selectedLabels.join(', ')}`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm shadow-sm transition-colors',
          'hover:border-[#C9D1DA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
          count > 0 && 'border-[#4E7D32]/50 bg-[#F4F8F1]',
          open && 'ring-2 ring-ring ring-offset-1',
        )}
      >
        {summary}
        <ChevronDown
          aria-hidden="true"
          className={cn('h-4 w-4 shrink-0 opacity-50 transition-transform duration-150', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={`Filtrar por ${label.toLowerCase()}`}
          className={cn(
            'absolute top-[calc(100%+6px)] z-50 w-[min(320px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-[#E1E6EC] bg-white',
            'shadow-[0_12px_32px_-8px_rgba(16,24,40,0.18),0_2px_6px_rgba(16,24,40,0.06)]',
            'animate-in fade-in-0 zoom-in-95 duration-150',
            align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left',
          )}
        >
          {options.length > 6 && (
            <div className="border-b border-[#EDF0F3] p-2">
              <div className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  ref={searchRef}
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between px-3 pb-1 pt-2 text-xs">
            <span className="text-muted-foreground">
              {count === 0 ? 'Nenhum marcado: mostra todos' : `${count} marcado${count > 1 ? 's' : ''}`}
            </span>
            <div className="flex gap-3">
              {visible.length > 0 && visible.length <= 60 && (
                <button type="button" onClick={selectVisible} className="font-medium text-[#3F6828] hover:underline">
                  Marcar {term ? 'resultados' : 'todos'}
                </button>
              )}
              {count > 0 && (
                <button type="button" onClick={() => onChange([])} className="font-medium text-[#5B6776] hover:underline">
                  Limpar
                </button>
              )}
            </div>
          </div>

          <ul role="group" aria-label={label} className="max-h-72 overflow-y-auto overscroll-contain px-1.5 pb-1.5">
            {visible.length === 0 && (
              <li className="px-2 py-6 text-center text-sm text-muted-foreground">Nada encontrado para “{term}”.</li>
            )}
            {visible.map((o) => {
              const checked = selectedSet.has(o.value);
              return (
                <li key={o.value}>
                  <label
                    className={cn(
                      'flex min-h-[36px] cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors',
                      'has-[:focus-visible]:bg-[#F1F5F2] hover:bg-[#F4F6F8]',
                      checked && 'font-medium text-foreground',
                    )}
                  >
                    <input type="checkbox" checked={checked} onChange={() => toggle(o.value)} className="peer sr-only" />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                        'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-1',
                        checked ? 'border-[#4E7D32] bg-[#4E7D32] text-white' : 'border-[#B8C1CC] bg-white',
                      )}
                    >
                      {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    {o.leading}
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Etiquetas dos filtros ativos, cada uma com botão de remover. */
export interface ActiveChip {
  key: string;
  group: string;
  label: string;
  onRemove: () => void;
}

export function ActiveFilterChips({ chips, onClearAll }: { chips: ActiveChip[]; onClearAll: () => void }) {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-[#EDF0F3] pt-3">
      {chips.map((c) => (
        <span
          key={c.key}
          className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#D9E3D2] bg-[#F4F8F1] py-0.5 pl-2.5 pr-1 text-[12.5px] text-[#2E4A1E]"
        >
          <span className="text-[#5E7A4D]">{c.group}:</span>
          <span className="truncate font-medium">{c.label}</span>
          <button
            type="button"
            onClick={c.onRemove}
            aria-label={`Remover filtro ${c.group}: ${c.label}`}
            className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[#5E7A4D] transition-colors hover:bg-[#E2ECDB] hover:text-[#2E4A1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X aria-hidden="true" className="h-3 w-3" />
          </button>
        </span>
      ))}
      <button
        type="button"
        onClick={onClearAll}
        className="ml-1 rounded px-1.5 py-0.5 text-[12.5px] font-medium text-[#5B6776] underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Limpar filtros
      </button>
    </div>
  );
}
