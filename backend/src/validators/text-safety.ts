/**
 * Validador de segurança de texto — detecta mojibake CP437/Latin1→UTF-8.
 *
 * Contexto: nomes de pacientes/protocolos/diagnósticos já chegaram ao banco
 * com padrões como "Jo├úo", "Ros├ília", "Ciclofosfamida ÔåÆ Paclitaxel".
 * Esse arquivo previne novos casos rejeitando a entrada antes de gravar.
 *
 * Padrões detectados:
 *  - CP437 box-drawing (U+2500–U+257F) misturado com texto: ├, ┤, ┬, ┴, ┼, ─, │, etc.
 *  - Sequências Latin-1 remojibaked como UTF-8: "Ã[Â-ÿ]", "Â[¡-¿]".
 *  - Setas/símbolos CP437 típicos de export mal codificado: Ô[å-ç]Æ.
 *
 * Nomes brasileiros normais com "ã", "ç", "ê", "õ", "ú" NÃO caem no filtro,
 * porque essas letras são caracteres únicos em UTF-8 (U+00E3, U+00E7, etc),
 * não sequências U+00C3 + U+00xx.
 */

// Caracteres CP437 box-drawing que só deveriam aparecer em ASCII-art,
// nunca em nomes próprios ou descrições clínicas.
const CP437_BOX_DRAWING = /[\u2500-\u257F]/;

// Padrão típico de UTF-8 lido como Latin-1: "Ã" (U+00C3) seguido de qualquer
// caractere Latin-1 estendido. Legitimamente, "Ã" isolado nunca aparece em
// português; sempre vem grudado num par que é lixo.
const LATIN1_REMOJIBAKE = /\u00C3[\u0080-\u00BF]|\u00C2[\u00A0-\u00BF]/;

// Sequência específica CP437 de setas exportadas errado (→ virou "ÔåÆ").
const CP437_ARROW = /\u00D4[\u00E0-\u00EF]\u00C6/;

export interface TextSafetyResult {
  ok: boolean;
  reason?: string;
}

/**
 * Verifica se um texto contém padrões de mojibake.
 * Retorna { ok: true } se o texto está limpo, ou { ok: false, reason } se detectou.
 */
export function checkTextSafety(text: string): TextSafetyResult {
  if (CP437_BOX_DRAWING.test(text)) {
    return {
      ok: false,
      reason:
        'Texto contém caracteres de codificação inválida (CP437). ' +
        'Digite manualmente ou cole de uma fonte com codificação UTF-8.',
    };
  }

  if (CP437_ARROW.test(text)) {
    return {
      ok: false,
      reason:
        'Texto contém setas/símbolos com codificação incorreta. ' +
        'Digite manualmente ou substitua os símbolos.',
    };
  }

  if (LATIN1_REMOJIBAKE.test(text)) {
    return {
      ok: false,
      reason:
        'Texto contém sequências de caracteres com codificação Latin-1 mal convertida. ' +
        'Digite manualmente ou verifique a fonte de origem.',
    };
  }

  return { ok: true };
}

/**
 * Helper para uso em Zod: retorna true se o texto é seguro.
 */
export function isSafeText(text: string): boolean {
  return checkTextSafety(text).ok;
}