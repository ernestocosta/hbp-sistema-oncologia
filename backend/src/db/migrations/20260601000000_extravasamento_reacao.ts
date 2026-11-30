import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // ── Cadastros auxiliares – Extravasamento ──────────────────────────────────

  await knex.schema.createTable('ext_classificacoes', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 150).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('ext_medicamentos', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 200).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('ext_vias_acesso', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 150).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('ext_dispositivos', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 150).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('ext_tipos_compressa', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 150).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('ext_antidotos', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 200).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  // ── Tabela principal – Extravasamento ──────────────────────────────────────
  await knex.schema.createTable('extravasamentos', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('patient_id').notNullable().references('id').inTable('patients');
    t.date('data_extravasamento').notNullable();
    t.uuid('medicamento_id').nullable().references('id').inTable('ext_medicamentos');
    t.uuid('classificacao_id').nullable().references('id').inTable('ext_classificacoes');
    t.uuid('via_acesso_id').nullable().references('id').inTable('ext_vias_acesso');
    t.uuid('dispositivo_id').nullable().references('id').inTable('ext_dispositivos');
    t.text('sinais_sintomas').nullable();
    t.uuid('tipo_compressa_id').nullable().references('id').inTable('ext_tipos_compressa');
    t.uuid('antidoto_id').nullable().references('id').inTable('ext_antidotos');
    t.text('observacao').nullable();
    t.uuid('created_by').nullable().references('id').inTable('users');
    t.uuid('updated_by').nullable().references('id').inTable('users');
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
    t.index('patient_id');
    t.index('data_extravasamento');
    t.index('deleted_at');
  });

  // ── Cadastros auxiliares – Reação Infusional ───────────────────────────────

  await knex.schema.createTable('ri_medicacoes', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 200).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('ri_graus_gravidade', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 150).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  await knex.schema.createTable('ri_condutas', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('nome', 300).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
  });

  // ── Tabela principal – Reação Infusional ──────────────────────────────────
  await knex.schema.createTable('reacoes_infusionais', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('patient_id').notNullable().references('id').inTable('patients');
    t.date('data_reacao').notNullable();
    t.uuid('medicacao_id').nullable().references('id').inTable('ri_medicacoes');
    t.string('ciclo', 50).nullable();
    t.uuid('gravidade_id').nullable().references('id').inTable('ri_graus_gravidade');
    t.uuid('conduta_id').nullable().references('id').inTable('ri_condutas');
    t.text('observacao').nullable();
    t.uuid('created_by').nullable().references('id').inTable('users');
    t.uuid('updated_by').nullable().references('id').inTable('users');
    t.timestamps(true, true);
    t.timestamp('deleted_at').nullable();
    t.index('patient_id');
    t.index('data_reacao');
    t.index('deleted_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('reacoes_infusionais');
  await knex.schema.dropTableIfExists('ri_condutas');
  await knex.schema.dropTableIfExists('ri_graus_gravidade');
  await knex.schema.dropTableIfExists('ri_medicacoes');
  await knex.schema.dropTableIfExists('extravasamentos');
  await knex.schema.dropTableIfExists('ext_antidotos');
  await knex.schema.dropTableIfExists('ext_tipos_compressa');
  await knex.schema.dropTableIfExists('ext_dispositivos');
  await knex.schema.dropTableIfExists('ext_vias_acesso');
  await knex.schema.dropTableIfExists('ext_medicamentos');
  await knex.schema.dropTableIfExists('ext_classificacoes');
}