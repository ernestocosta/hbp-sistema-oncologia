import type { Knex } from 'knex';

/**
 * Derramamento: causa e conduta passam a ser texto livre (pedido da enfermagem
 * oncológica, que considera esses campos subjetivos). As colunas causa_id /
 * conduta_id são mantidas por compatibilidade; os nomes já vinculados são
 * copiados para os novos campos de texto.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('derramamentos', (t) => {
    t.text('causa_texto').nullable();
    t.text('conduta_texto').nullable();
  });

  await knex.raw(`
    UPDATE derramamentos d SET causa_texto = c.nome
      FROM der_causas c
     WHERE c.id = d.causa_id AND d.causa_texto IS NULL
  `);
  await knex.raw(`
    UPDATE derramamentos d SET conduta_texto = c.nome
      FROM der_condutas c
     WHERE c.id = d.conduta_id AND d.conduta_texto IS NULL
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('derramamentos', (t) => {
    t.dropColumn('causa_texto');
    t.dropColumn('conduta_texto');
  });
}
