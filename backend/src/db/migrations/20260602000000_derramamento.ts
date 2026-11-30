import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('der_medicamentos', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 200).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('der_causas', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 200).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('der_condutas', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 300).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('der_setores', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 200).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('derramamentos', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('patient_id').notNullable().references('id').inTable('patients');
    t.date('data_derramamento').notNullable();
    t.uuid('setor_id').nullable().references('id').inTable('der_setores');
    t.uuid('medicamento_id').nullable().references('id').inTable('der_medicamentos');
    t.string('volume_estimado', 100).nullable();
    t.uuid('causa_id').nullable().references('id').inTable('der_causas');
    t.boolean('atingiu_profissional').notNullable().defaultTo(false);
    t.boolean('atingiu_paciente').notNullable().defaultTo(false);
    t.uuid('conduta_id').nullable().references('id').inTable('der_condutas');
    t.text('observacao').nullable();
    t.uuid('created_by').nullable().references('id').inTable('users');
    t.uuid('updated_by').nullable().references('id').inTable('users');
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
    t.index('patient_id');
    t.index('data_derramamento');
    t.index('deleted_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('derramamentos');
  await knex.schema.dropTableIfExists('der_condutas');
  await knex.schema.dropTableIfExists('der_causas');
  await knex.schema.dropTableIfExists('der_medicamentos');
  await knex.schema.dropTableIfExists('der_setores');
}