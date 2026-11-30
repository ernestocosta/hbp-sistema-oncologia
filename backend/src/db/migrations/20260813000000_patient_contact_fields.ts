import type { Knex } from 'knex';

// RECUPERACAO (2026-09-11): esta migration estava registrada como aplicada
// na tabela knex_migrations de producao (20260813000000_patient_contact_fields.js),
// mas o arquivo original nunca foi commitado neste repositorio - nao existe
// em nenhum commit do historico do Git desta pasta. Alguem deve ter rodado
// uma migration manual direto no servidor, fora do fluxo de deploy via CI/CD.
//
// Isso quebrava o boot do backend: o Knex valida que todo registro em
// knex_migrations tem um arquivo correspondente em disco e, como o arquivo
// nao existia, o entrypoint falhava com "migration directory is corrupt" e
// o container oncologia-backend ficava em crash-loop (causando 502 no
// /api/auth/login, pois o nginx nao conseguia alcancar o backend).
//
// 2026-09-11 (2): como esta migration ja esta marcada como executada em
// producao, o Knex NUNCA roda o up() abaixo la - ele so confere que o
// arquivo existe em disco. Por isso e seguro preencher aqui, de forma
// idempotente (hasColumn), as colunas que a tela de pacientes espera
// (telefone e plano de saude). Isso garante que um banco novo
// (homologacao, restore, disaster recovery) fique com o mesmo formato
// esperado pela aplicacao.
//
// ATENCAO: os nomes de coluna abaixo (phone, health_plan) sao uma
// suposicao razoavel, nao uma confirmacao direta do schema de producao -
// ninguem tinha acesso ao banco de producao no momento em que este
// arquivo foi escrito para rodar `\d patients` e confirmar. O backend
// (patients.routes.ts) detecta essas colunas em runtime via
// `knex.schema.hasColumn` antes de usa-las, entao um nome diferente em
// producao nao quebra a aplicacao - os campos so ficam em branco ate
// alguem confirmar o nome real e ajustar aqui.
export async function up(knex: Knex): Promise<void> {
  const hasPhone = await knex.schema.hasColumn('patients', 'phone');
  if (!hasPhone) {
    await knex.schema.alterTable('patients', (t) => {
      t.string('phone', 30).nullable();
    });
  }

  const hasHealthPlan = await knex.schema.hasColumn('patients', 'health_plan');
  if (!hasHealthPlan) {
    await knex.schema.alterTable('patients', (t) => {
      t.string('health_plan', 150).nullable();
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  const hasPhone = await knex.schema.hasColumn('patients', 'phone');
  if (hasPhone) {
    await knex.schema.alterTable('patients', (t) => {
      t.dropColumn('phone');
    });
  }

  const hasHealthPlan = await knex.schema.hasColumn('patients', 'health_plan');
  if (hasHealthPlan) {
    await knex.schema.alterTable('patients', (t) => {
      t.dropColumn('health_plan');
    });
  }
}
