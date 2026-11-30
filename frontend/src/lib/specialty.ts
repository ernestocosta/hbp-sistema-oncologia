export type Specialty = 'oncologia' | 'hematologia' | 'outras';

export interface SpecialtyMeta {
  value: Specialty;
  label: string;
  short: string;
  /** cor sólida (ponto, barra) */
  dot: string;
  /** fundo suave + texto, para etiquetas */
  tag: string;
}

// Onco usa o azul BP; Hemato um vinho (sangue) que não briga com o
// vermelho de alerta/atraso; Outras fica neutro.
export const SPECIALTIES: SpecialtyMeta[] = [
  { value: 'oncologia', label: 'Oncologia', short: 'Onco', dot: 'bg-[#026873]', tag: 'bg-[#E3F0F1] text-[#02525B]' },
  { value: 'hematologia', label: 'Hematologia', short: 'Hemato', dot: 'bg-[#9B2340]', tag: 'bg-[#F6E6EA] text-[#7E1C34]' },
  { value: 'outras', label: 'Outras especialidades', short: 'Outras', dot: 'bg-[#7A8694]', tag: 'bg-[#EDF0F3] text-[#3F4A57]' },
];

export function getSpecialtyMeta(value: string | null | undefined): SpecialtyMeta {
  return SPECIALTIES.find((s) => s.value === value) ?? SPECIALTIES[0];
}
