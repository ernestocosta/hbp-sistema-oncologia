export type ConfirmacaoStatus = 'CONFIRMADO' | 'EM_ESPERA' | 'ADIADO' | 'PENDENTE';

export interface ConfirmacaoItem {
  id: number;
  inicio: string;
  fim: string;
  boxSala: string;
  paciente: string;
  status: ConfirmacaoStatus;
  pesoKg: number | null;
  observacao: string | null;
}

export const STATUS_ORDER: ConfirmacaoStatus[] = ['CONFIRMADO', 'EM_ESPERA', 'PENDENTE', 'ADIADO'];

interface StatusMeta {
  label: string;
  badge: string;
  cardBorder: string;
  avatarBg: string;
  avatarText: string;
  barBg: string;
}

export const STATUS_META: Record<ConfirmacaoStatus, StatusMeta> = {
  CONFIRMADO: {
    label: 'Confirmado',
    badge: 'bg-secondary text-secondary-foreground',
    cardBorder: 'border-secondary/40',
    avatarBg: 'bg-secondary-light',
    avatarText: 'text-secondary-dark',
    barBg: 'bg-secondary',
  },
  EM_ESPERA: {
    label: 'Em espera',
    badge: 'bg-warning text-warning-foreground',
    cardBorder: 'border-warning/40',
    avatarBg: 'bg-warning/15',
    avatarText: 'text-warning',
    barBg: 'bg-warning',
  },
  ADIADO: {
    label: 'Adiado',
    badge: 'bg-danger text-danger-foreground',
    cardBorder: 'border-danger/40',
    avatarBg: 'bg-danger/15',
    avatarText: 'text-danger',
    barBg: 'bg-danger',
  },
  PENDENTE: {
    label: 'Pendente',
    badge: 'bg-muted text-muted-foreground border border-border',
    cardBorder: 'border-border',
    avatarBg: 'bg-muted',
    avatarText: 'text-muted-foreground',
    barBg: 'bg-muted-foreground/25',
  },
};

export function hojeISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function somarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatHora(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '-';
  }
}

const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function formatDataLabel(iso: string): string {
  const hoje = hojeISO();
  if (iso === hoje) return 'Hoje';
  if (iso === somarDias(hoje, -1)) return 'Ontem';
  if (iso === somarDias(hoje, 1)) return 'Amanhã';
  const d = new Date(`${iso}T00:00:00`);
  return `${d.getDate()} ${MESES_ABREV[d.getMonth()]}`;
}

export function formatDataCompleta(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  const dia = String(d.getDate()).padStart(2, '0');
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  return `${DIAS_SEMANA[d.getDay()]}, ${dia}/${mes}/${d.getFullYear()}`;
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

export function agruparPorBox<T extends { boxSala: string }>(itens: T[]): Array<{ box: string; itens: T[] }> {
  const mapa = new Map<string, T[]>();
  itens.forEach((item) => {
    const chave = item.boxSala || 'Sem box definido';
    mapa.set(chave, [...(mapa.get(chave) ?? []), item]);
  });
  return Array.from(mapa.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
    .map(([box, itensBox]) => ({ box, itens: itensBox }));
}

export function contarStatus(itens: { status: ConfirmacaoStatus }[]): Record<ConfirmacaoStatus, number> {
  const c: Record<ConfirmacaoStatus, number> = { CONFIRMADO: 0, EM_ESPERA: 0, ADIADO: 0, PENDENTE: 0 };
  itens.forEach((item) => { c[item.status]++; });
  return c;
}
