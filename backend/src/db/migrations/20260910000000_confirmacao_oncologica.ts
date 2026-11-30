import type { Knex } from 'knex';

// Confirmação de presença da enfermagem para a agenda oncológica do MV SOUL
// (GLPI #39422). O MV SOUL não tem campo pra isso: TP_STATUS em
// AGENDAMENTO_ONCOLOGICO é genérico (testamos com SELECT DISTINCT TP_STATUS
// e veio um valor único) — por isso a confirmação é gravada aqui.
// cd_agendamento_oncologico é o id do agendamento no MV SOUL (sem FK).
// Alteracoes ficam em audit_logs, sem tabela de historico propria.
export async function up(knex: Knex): Promise<void> {
await knex.raw(`
DO $$
BEGIN
IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'confirmacao_status') THEN
CREATE TYPE confirmacao_status AS ENUM ('CONFIRMADO','EM_ESPERA','ADIADO');
END IF;
END$$;
`);

await knex.schema.createTable('confirmacao_oncologica', (t) => {
t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
t.bigInteger('cd_agendamento_oncologico').notNullable().unique();
t.specificType('status', 'confirmacao_status').notNullable();
t.decimal('peso_kg', 5, 2).nullable();
t.text('observacao').nullable();
t.uuid('updated_by').nullable().references('id').inTable('users').onDelete('SET NULL');
t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
});
await knex.raw('CREATE INDEX idx_confirmacao_agendamento ON confirmacao_oncologica(cd_agendamento_oncologico)');

await knex.raw(`
CREATE TRIGGER trg_confirmacao_oncologica_updated
BEFORE UPDATE ON confirmacao_oncologica
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
`);
}

export async function down(knex: Knex): Promise<void> {
await knex.raw('DROP TRIGGER IF EXISTS trg_confirmacao_oncologica_updated ON confirmacao_oncologica');
await knex.schema.dropTableIfExists('confirmacao_oncologica');
await knex.raw('DROP TYPE IF EXISTS confirmacao_status');
}
