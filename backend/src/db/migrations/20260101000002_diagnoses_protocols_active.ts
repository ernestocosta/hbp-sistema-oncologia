import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Adiciona coluna `active` em diagnoses e protocols (doctors já tem)
  const hasDxActive = await knex.schema.hasColumn('diagnoses', 'active');
  if (!hasDxActive) {
    await knex.schema.alterTable('diagnoses', (t) => {
      t.boolean('active').notNullable().defaultTo(true);
    });
  }

  const hasProtoActive = await knex.schema.hasColumn('protocols', 'active');
  if (!hasProtoActive) {
    await knex.schema.alterTable('protocols', (t) => {
      t.boolean('active').notNullable().defaultTo(true);
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  const hasDxActive = await knex.schema.hasColumn('diagnoses', 'active');
  if (hasDxActive) {
    await knex.schema.alterTable('diagnoses', (t) => t.dropColumn('active'));
  }
  const hasProtoActive = await knex.schema.hasColumn('protocols', 'active');
  if (hasProtoActive) {
    await knex.schema.alterTable('protocols', (t) => t.dropColumn('active'));
  }
}