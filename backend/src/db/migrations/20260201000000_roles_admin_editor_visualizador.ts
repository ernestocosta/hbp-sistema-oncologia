import type { Knex } from 'knex';

/**
 * Reduz o conjunto de papéis para apenas: admin, editor, visualizador.
 *
 * Estratégia:
 *  1) Migra papéis legados em user_roles:
 *       - admin            -> admin           (mantém)
 *       - medico/farmacia/recepcao -> editor  (consolidados)
 *       - visualizador     -> visualizador    (mantém)
 *  2) Recria o ENUM app_role com os 3 valores finais usando uma coluna
 *     temporária texto, já que Postgres exige que nenhuma coluna referencie
 *     o type antigo na hora do DROP TYPE.
 *  3) Atualiza catálogo `roles` (idempotente — seeds reaplicam depois).
 */
export async function up(knex: Knex): Promise<void> {
  // ─────────────────────────────────────────────
  // 1. Converter user_roles.role para text temporariamente
  // ─────────────────────────────────────────────
  await knex.raw(`ALTER TABLE user_roles ALTER COLUMN role TYPE text USING role::text`);

  // ─────────────────────────────────────────────
  // 2. Mapear papéis legados -> novos
  // ─────────────────────────────────────────────
  // medico, farmacia, recepcao  -> editor
  await knex.raw(`
    UPDATE user_roles
    SET role = 'editor'
    WHERE role IN ('medico','farmacia','recepcao')
  `);

  // Remove duplicatas que possam ter surgido (ex.: usuário era medico + farmacia,
  // viraria editor duas vezes — unique(user_id, role) impediria, então
  // deduplica antes de recriar a constraint).
  await knex.raw(`
    DELETE FROM user_roles a
    USING user_roles b
    WHERE a.ctid < b.ctid
      AND a.user_id = b.user_id
      AND a.role    = b.role
  `);

  // Qualquer outro valor inesperado (defensivo) vira visualizador
  await knex.raw(`
    UPDATE user_roles
    SET role = 'visualizador'
    WHERE role NOT IN ('admin','editor','visualizador')
  `);

  // ─────────────────────────────────────────────
  // 3. Recriar o ENUM app_role com os 3 valores finais
  // ─────────────────────────────────────────────
  await knex.raw(`DROP TYPE IF EXISTS app_role`);
  await knex.raw(`CREATE TYPE app_role AS ENUM ('admin','editor','visualizador')`);

  // Volta a coluna pro tipo enumerado
  await knex.raw(`
    ALTER TABLE user_roles
    ALTER COLUMN role TYPE app_role USING role::app_role
  `);

  // ─────────────────────────────────────────────
  // 4. Catálogo `roles` — limpa códigos descontinuados
  // ─────────────────────────────────────────────
  await knex('roles').whereIn('code', ['medico', 'farmacia', 'recepcao', 'pendente']).del();

  // Garante existência dos três códigos finais (idempotente)
  const wanted = [
    { code: 'admin', label: 'Administrador', description: 'Acesso total ao sistema' },
    { code: 'editor', label: 'Editor', description: 'Cria e edita pacientes, tratamentos e observações' },
    { code: 'visualizador', label: 'Visualizador', description: 'Apenas leitura' },
  ];
  for (const r of wanted) {
    const exists = await knex('roles').where({ code: r.code }).first();
    if (!exists) await knex('roles').insert(r);
  }
}

export async function down(knex: Knex): Promise<void> {
  // Reverte para o conjunto antigo (admin/medico/farmacia/recepcao/visualizador).
  // Editor vira "medico" como aproximação — perda de informação é esperada.
  await knex.raw(`ALTER TABLE user_roles ALTER COLUMN role TYPE text USING role::text`);

  await knex.raw(`UPDATE user_roles SET role = 'medico' WHERE role = 'editor'`);

  await knex.raw(`DROP TYPE IF EXISTS app_role`);
  await knex.raw(`
    CREATE TYPE app_role AS ENUM ('admin','medico','farmacia','recepcao','visualizador')
  `);
  await knex.raw(`
    ALTER TABLE user_roles
    ALTER COLUMN role TYPE app_role USING role::app_role
  `);

  await knex('roles').where({ code: 'editor' }).del();
}
