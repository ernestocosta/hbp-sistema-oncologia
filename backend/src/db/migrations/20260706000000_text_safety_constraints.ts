import type { Knex } from 'knex';

/**
 * Adiciona CHECK constraints nas colunas de texto livre pra impedir gravação
 * de mojibake CP437 / Latin1 remojibaked no nível do banco.
 *
 * Camada de defesa extra: mesmo que alguém rode INSERT via SQL direto (importação
 * de planilha, script de migração, etc), o Postgres rejeita a operação.
 *
 * Padrões bloqueados:
 *  - Caracteres CP437 box-drawing (U+2500–U+257F) — típicos de "Jo├úo", "Le├úo".
 *  - Sequência Ã[Â-ÿ] — Latin-1 lido como UTF-8 e regravado.
 *  - Sequência Â[¡-¿] — variante da mesma família.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE patients
      ADD CONSTRAINT chk_patients_name_safe_encoding
        CHECK (
          name !~ '[\u2500-\u257F]'
          AND name !~ '\u00C3[\u0080-\u00BF]'
          AND name !~ '\u00C2[\u00A0-\u00BF]'
        )
  `);

  await knex.raw(`
    ALTER TABLE doctors
      ADD CONSTRAINT chk_doctors_name_safe_encoding
        CHECK (
          name !~ '[\u2500-\u257F]'
          AND name !~ '\u00C3[\u0080-\u00BF]'
          AND name !~ '\u00C2[\u00A0-\u00BF]'
        )
  `);

  await knex.raw(`
    ALTER TABLE diagnoses
      ADD CONSTRAINT chk_diagnoses_name_safe_encoding
        CHECK (
          name !~ '[\u2500-\u257F]'
          AND name !~ '\u00C3[\u0080-\u00BF]'
          AND name !~ '\u00C2[\u00A0-\u00BF]'
        )
  `);

  await knex.raw(`
    ALTER TABLE protocols
      ADD CONSTRAINT chk_protocols_name_safe_encoding
        CHECK (
          name !~ '[\u2500-\u257F]'
          AND name !~ '\u00C3[\u0080-\u00BF]'
          AND name !~ '\u00C2[\u00A0-\u00BF]'
        )
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('ALTER TABLE patients DROP CONSTRAINT IF EXISTS chk_patients_name_safe_encoding');
  await knex.raw('ALTER TABLE doctors DROP CONSTRAINT IF EXISTS chk_doctors_name_safe_encoding');
  await knex.raw('ALTER TABLE diagnoses DROP CONSTRAINT IF EXISTS chk_diagnoses_name_safe_encoding');
  await knex.raw('ALTER TABLE protocols DROP CONSTRAINT IF EXISTS chk_protocols_name_safe_encoding');
}