import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Formata uma data (DATE do Postgres) para dd/mm/aaaa.
 * Aceita "YYYY-MM-DD" ou ISO completo ("YYYY-MM-DDT00:00:00.000Z"),
 * sem passar por new Date() pra evitar "Invalid Date" e deslocamento de fuso.
 */
export function fmtDateBR(v?: string | null): string {
  if (!v) return '—';
  const [y, m, dd] = String(v).slice(0, 10).split('-');
  if (!y || !m || !dd) return '—';
  return `${dd}/${m}/${y}`;
}
