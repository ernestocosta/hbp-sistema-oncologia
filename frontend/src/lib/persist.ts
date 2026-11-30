import { useEffect, useState } from 'react';

/**
 * useState que lembra o último valor neste navegador (localStorage).
 * Usado para a tela abrir com os mesmos filtros que a pessoa usou por
 * último. Se o storage falhar (modo privado, cota), vira um useState comum.
 */
export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return initial;
      const parsed = JSON.parse(raw) as T;
      // Garante o mesmo formato do valor inicial (ex.: array continua array)
      if (Array.isArray(initial) !== Array.isArray(parsed)) return initial;
      if (typeof parsed !== typeof initial) return initial;
      return parsed;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* sem storage: segue só em memória */
    }
  }, [key, value]);

  return [value, setValue] as const;
}
