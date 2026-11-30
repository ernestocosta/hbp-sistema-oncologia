import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Status de uma solicitação de acesso
  await knex.raw(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'access_request_status') THEN
        CREATE TYPE access_request_status AS ENUM ('pending','approved','rejected');
      END IF;
    END$$;
  `);

  await knex.schema.createTable('access_requests', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.text('justification').nullable();
    t.string('requested_role', 32).nullable(); // perfil desejado (opcional)
    t.specificType('status', 'access_request_status').notNullable().defaultTo('pending');
    t.uuid('reviewed_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.string('reviewed_role', 32).nullable(); // perfil efetivamente concedido
    t.text('review_notes').nullable();
    t.timestamp('reviewed_at', { useTz: true }).nullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  await knex.raw(
    `CREATE INDEX idx_access_requests_status ON access_requests(status) WHERE status = 'pending'`,
  );
  await knex.raw(`CREATE INDEX idx_access_requests_user ON access_requests(user_id)`);

  await knex.raw(`
    CREATE TRIGGER trg_access_requests_updated
    BEFORE UPDATE ON access_requests
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP TRIGGER IF EXISTS trg_access_requests_updated ON access_requests`);
  await knex.schema.dropTableIfExists('access_requests');
  await knex.raw(`DROP TYPE IF EXISTS access_request_status`);
}
