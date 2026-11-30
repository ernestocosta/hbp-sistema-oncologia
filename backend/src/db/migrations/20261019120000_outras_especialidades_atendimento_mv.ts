import type { Knex } from 'knex';

/**
 * Outras Especialidades: cadastro pelo número do atendimento SoulMV (mesmo
 * fluxo da aba Pacientes). Guarda o atendimento e o que veio do MV
 * (CID/diagnóstico, médico e especialidade) para exibir quando não houver
 * item equivalente nos catálogos do sistema.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('outras_especialidades', (t) => {
    t.string('cd_atendimento_mv', 20).nullable();
    t.string('cd_cid_mv', 10).nullable();
    t.text('diagnosis_mv').nullable();
    t.string('doctor_mv', 200).nullable();
    t.string('especialidade_mv', 150).nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('outras_especialidades', (t) => {
    t.dropColumn('cd_atendimento_mv');
    t.dropColumn('cd_cid_mv');
    t.dropColumn('diagnosis_mv');
    t.dropColumn('doctor_mv');
    t.dropColumn('especialidade_mv');
  });
}
