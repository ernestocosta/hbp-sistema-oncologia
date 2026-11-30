import type { Knex } from 'knex';

/**
 * Área (especialidade) de cada diagnóstico: oncologia, hematologia ou outras.
 *
 * Usada nos filtros "Oncologia / Hematologia / Outras" das telas de
 * Pacientes e Relatórios. A classificação inicial abaixo é só um ponto de
 * partida por nome; a equipe ajusta cada diagnóstico em Cadastros > Clínico.
 */
const HEMATO_PATTERNS = [
  '%leucem%',
  '%linfoma%',
  '%hodgkin%',
  '%mieloma%',
  '%mielodispl%',
  '%mielofibrose%',
  '%mieloprolifer%',
  '%policitemia%',
  '%trombocit%',
  '%anemia%',
  '%talassemia%',
  '%falciform%',
  '%hemofilia%',
  '%purpura%',
  '%púrpura%',
  '%macroglobulinemia%',
  '%waldenstr%',
  '%plasmocitoma%',
  '%gamopatia%',
  '%neutropenia%',
  '%histiocitose%',
  '%amiloidose%',
];

const HEMATO_ACRONYMS = '\\m(lma|lla|llc|lmc|lmmc|smd|lnh|lh)\\M';

const OUTRAS_PATTERNS = [
  '%psoria%',
  '%psoría%',
  '%osteoporose%',
  '%artrite%',
  '%lupus%',
  '%lúpus%',
  '%espondilite%',
  '%crohn%',
  '%retocolite%',
  '%dermatite%',
  '%hidradenite%',
  '%urticaria%',
  '%urticária%',
  '%asma%',
  '%esclerose%',
];

export async function up(knex: Knex): Promise<void> {
  const has = await knex.schema.hasColumn('diagnoses', 'specialty');
  if (!has) {
    await knex.schema.alterTable('diagnoses', (t) => {
      t.string('specialty', 20).notNullable().defaultTo('oncologia');
    });
    await knex.raw(
      `ALTER TABLE diagnoses ADD CONSTRAINT diagnoses_specialty_check
       CHECK (specialty IN ('oncologia', 'hematologia', 'outras'))`,
    );

    await knex('diagnoses')
      .where((b) => {
        HEMATO_PATTERNS.forEach((p) => b.orWhereRaw('lower(name) LIKE ?', [p]));
        b.orWhereRaw('lower(name) ~ ?', [HEMATO_ACRONYMS]);
      })
      .update({ specialty: 'hematologia' });

    await knex('diagnoses')
      .where('specialty', 'oncologia')
      .andWhere((b) => {
        OUTRAS_PATTERNS.forEach((p) => b.orWhereRaw('lower(name) LIKE ?', [p]));
      })
      .update({ specialty: 'outras' });
  }
}

export async function down(knex: Knex): Promise<void> {
  const has = await knex.schema.hasColumn('diagnoses', 'specialty');
  if (has) {
    await knex.raw('ALTER TABLE diagnoses DROP CONSTRAINT IF EXISTS diagnoses_specialty_check');
    await knex.schema.alterTable('diagnoses', (t) => t.dropColumn('specialty'));
  }
}
