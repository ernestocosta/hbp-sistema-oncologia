import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Cadastros auxiliares – Monitoramento Oral
  await knex.schema.createTable('mon_medicacoes_orais', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 200).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  // Monitoramento do Paciente
  await knex.schema.createTable('monitoramento_paciente', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('patient_id').notNullable().references('id').inTable('patients');
    t.date('data_monitoramento').notNullable();
    t.boolean('envio_orientacoes').notNullable().defaultTo(false);
    t.boolean('consulta_enfermagem').notNullable().defaultTo(false);
    t.boolean('avaliacao_48h').notNullable().defaultTo(false);
    t.boolean('avaliacao_semanal').notNullable().defaultTo(false);
    t.boolean('contato_telefonico').notNullable().defaultTo(false);
    t.text('observacoes').nullable();
    t.uuid('created_by').nullable().references('id').inTable('users');
    t.uuid('updated_by').nullable().references('id').inTable('users');
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
    t.index('patient_id');
    t.index('data_monitoramento');
    t.index('deleted_at');
  });

  // Monitoramento Medicação Oral
  await knex.schema.createTable('monitoramento_oral', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('patient_id').notNullable().references('id').inTable('patients');
    t.uuid('medicacao_id').nullable().references('id').inTable('mon_medicacoes_orais');
    t.string('ciclo', 100).nullable();
    t.date('data_inicio_ciclo').nullable();
    t.boolean('avaliacao_1a_semana').notNullable().defaultTo(false);
    t.text('observacoes').nullable();
    t.uuid('created_by').nullable().references('id').inTable('users');
    t.uuid('updated_by').nullable().references('id').inTable('users');
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
    t.index('patient_id');
    t.index('deleted_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('monitoramento_oral');
  await knex.schema.dropTableIfExists('monitoramento_paciente');
  await knex.schema.dropTableIfExists('mon_medicacoes_orais');
}