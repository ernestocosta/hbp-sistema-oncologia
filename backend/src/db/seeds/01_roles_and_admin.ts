import type { Knex } from 'knex';
import bcrypt from 'bcryptjs';

const ROLES = [
  { code: 'admin', label: 'Administrador', description: 'Acesso total ao sistema' },
  { code: 'editor', label: 'Editor', description: 'Cria e edita pacientes, tratamentos e observações' },
  { code: 'visualizador', label: 'Visualizador', description: 'Apenas leitura' },
];

// Usuários SoulMV pré-aprovados como admin desde o primeiro login.
// Adicione/remova matrículas conforme a operação do hospital.
const SOULMV_ADMINS: { cdUsuario: string; nome: string }[] = [
  { cdUsuario: 'F000123', nome: 'Administrador F000123' },
];

export async function seed(knex: Knex): Promise<void> {
  // ─────────────────────────────────────────────
  // 1. Catálogo de papéis (idempotente)
  // ─────────────────────────────────────────────
  for (const r of ROLES) {
    const existing = await knex('roles').where({ code: r.code }).first();
    if (!existing) await knex('roles').insert(r);
  }
  // Remove papéis descontinuados se sobraram
  await knex('roles').whereIn('code', ['medico', 'farmacia', 'recepcao', 'pendente']).del();

  // ─────────────────────────────────────────────
  // 2. Admin local (AUTH_PROVIDER=local)
  // ─────────────────────────────────────────────
  const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@hospital.local';
  const adminPassword = process.env.ADMIN_PASSWORD ?? 'troque-aqui';
  const adminName = process.env.ADMIN_NAME ?? 'Administrador do Sistema';

  const existingLocalAdmin = await knex('users').where({ email: adminEmail }).first();
  let localAdminId: string;
  if (existingLocalAdmin) {
    localAdminId = existingLocalAdmin.id;
  } else {
    const hash = await bcrypt.hash(adminPassword, 12);
    const [row] = await knex('users')
      .insert({
        email: adminEmail,
        full_name: adminName,
        password_hash: hash,
        auth_source: 'local',
        active: true,
      })
      .returning('id');
    localAdminId = row.id;
    // eslint-disable-next-line no-console
    console.log(`[seed] Admin local criado: ${adminEmail}`);
  }
  await knex('user_roles')
    .insert({ user_id: localAdminId, role: 'admin' })
    .onConflict(['user_id', 'role'])
    .ignore();

  // ─────────────────────────────────────────────
  // 3. Admins SoulMV pré-aprovados
  // ─────────────────────────────────────────────
  for (const adm of SOULMV_ADMINS) {
    const cdUsuario = adm.cdUsuario.toUpperCase();
    const email = `${cdUsuario.toLowerCase()}@soulmv.local`;

    let user = await knex('users').where({ soulmv_user: cdUsuario }).first();
    if (!user) {
      const [row] = await knex('users')
        .insert({
          email,
          full_name: adm.nome,
          soulmv_user: cdUsuario,
          auth_source: 'soulmv',
          password_hash: null,
          active: true,
        })
        .returning('*');
      user = row;
      // eslint-disable-next-line no-console
      console.log(`[seed] Admin SoulMV pré-cadastrado: ${cdUsuario}`);
    }

    await knex('user_roles')
      .insert({ user_id: user.id, role: 'admin' })
      .onConflict(['user_id', 'role'])
      .ignore();
  }
}
