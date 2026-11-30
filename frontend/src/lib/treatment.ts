export type TreatmentStatus =
  | 'inicio_tratamento'
  | 'continuacao_tratamento'
  | 'tratamento_finalizado'
  | 'tratamento_suspenso'
  | 'obito'
  | 'aguardando_retorno'
  | 'atrasado';

export const STATUS_OPTIONS: { value: TreatmentStatus; label: string; tone: string }[] = [
  { value: 'inicio_tratamento', label: 'Início de tratamento', tone: 'bg-secondary text-secondary-foreground' },
  { value: 'continuacao_tratamento', label: 'Continuação de tratamento', tone: 'bg-primary text-primary-foreground' },
  { value: 'tratamento_finalizado', label: 'Tratamento finalizado', tone: 'bg-muted text-muted-foreground border border-border' },
  { value: 'tratamento_suspenso', label: 'Tratamento suspenso', tone: 'bg-warning text-warning-foreground' },
  { value: 'obito', label: 'Óbito', tone: 'bg-danger text-danger-foreground' },
  { value: 'aguardando_retorno', label: 'Aguardando retorno', tone: 'bg-accent text-accent-foreground' },
  { value: 'atrasado', label: 'Atrasado', tone: 'bg-danger text-danger-foreground' },
];

export const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
] as const;

export function getStatusMeta(value: string | null | undefined) {
  return STATUS_OPTIONS.find((s) => s.value === value) ?? STATUS_OPTIONS[0];
}

export function formatDate(d?: string | null): string {
  if (!d) return '—';
  // Tolera tanto YYYY-MM-DD quanto ISO completo
  const iso = d.length >= 10 ? d.slice(0, 10) : d;
  const [y, m, day] = iso.split('-');
  if (!y || !m || !day) return d;
  return `${day}/${m}/${y}`;
}

export function formatDateTime(d?: string | null): string {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleString('pt-BR', { hour12: false });
  } catch {
    return d;
  }
}

function toDateOnly(d: string): Date {
  return new Date(`${d.slice(0, 10)}T00:00:00`);
}

function today(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function isOverdue(nextDate?: string | null, status?: string | null): boolean {
  if (!nextDate) return false;
  if (status === 'obito' || status === 'tratamento_finalizado') return false;
  return toDateOnly(nextDate) < today();
}

export function isToday(nextDate?: string | null): boolean {
  if (!nextDate) return false;
  return toDateOnly(nextDate).getTime() === today().getTime();
}

export function daysFromToday(date?: string | null): number | null {
  if (!date) return null;
  return Math.floor((toDateOnly(date).getTime() - today().getTime()) / 86_400_000);
}

export function calcAge(birthDate?: string | null): number | null {
  if (!birthDate) return null;
  const d = toDateOnly(birthDate);
  const t = today();
  let age = t.getFullYear() - d.getFullYear();
  const m = t.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && t.getDate() < d.getDate())) age--;
  return age >= 0 ? age : null;
}
