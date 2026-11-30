import type { Knex } from 'knex';

/**
 * Outras Especialidades: ajustes da enfermagem sobre as linhas automáticas do
 * SoulMV. Editar uma linha do MV grava aqui (status, atividades, diagnóstico,
 * médico) e esses valores passam a valer na tela; excluir marca `oculto` e a
 * linha some da lista. O MV continua sem ser alterado.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('outras_especialidades_mv', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.bigInteger('cd_paciente_mv').notNullable().unique();
    t.uuid('diagnosis_id').nullable().references('id').inTable('diagnoses');
    t.uuid('doctor_id').nullable().references('id').inTable('doctors');
    t.string('status_atual', 150).nullable();
    t.text('atividades').nullable();
    t.boolean('oculto').notNullable().defaultTo(false);
    t.uuid('created_by').nullable().references('id').inTable('users');
    t.uuid('updated_by').nullable().references('id').inTable('users');
    t.timestamps(true, true);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('outras_especialidades_mv');
}
