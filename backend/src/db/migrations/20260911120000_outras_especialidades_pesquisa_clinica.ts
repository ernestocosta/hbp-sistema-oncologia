import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('outras_especialidades', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('patient_id').notNullable().references('id').inTable('patients');
    t.uuid('diagnosis_id').nullable().references('id').inTable('diagnoses');
    t.uuid('doctor_id').nullable().references('id').inTable('doctors');
    t.string('status_atual', 150).nullable();
    t.text('atividades').nullable();
    t.uuid('created_by').nullable().references('id').inTable('users');
    t.uuid('updated_by').nullable().references('id').inTable('users');
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
    t.index('patient_id');
    t.index('deleted_at');
  });

  await knex.schema.createTable('pesquisa_clinica', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('patient_id').notNullable().references('id').inTable('patients');
    t.string('estudo', 255).nullable();
    t.uuid('diagnosis_id').nullable().references('id').inTable('diagnoses');
    t.uuid('doctor_id').nullable().references('id').inTable('doctors');
    t.string('status_atual', 150).nullable();
    t.text('atividades').nullable();
    t.uuid('created_by').nullable().references('id').inTable('users');
    t.uuid('updated_by').nullable().references('id').inTable('users');
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
    t.index('patient_id');
    t.index('deleted_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('pesquisa_clinica');
  await knex.schema.dropTableIfExists('outras_especialidades');
}
