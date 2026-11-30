import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // ============ EXTENSÕES ============
  await knex.raw(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

  // ============ ENUMS ============
  await knex.raw(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
        CREATE TYPE app_role AS ENUM ('admin','medico','farmacia','recepcao','visualizador');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'treatment_status') THEN
        CREATE TYPE treatment_status AS ENUM (
          'inicio_tratamento','continuacao_tratamento','tratamento_finalizado',
          'tratamento_suspenso','obito','aguardando_retorno','atrasado'
        );
      END IF;
    END$$;
  `);

  // ============ USERS ============
  await knex.schema.createTable('users', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('email', 255).notNullable().unique();
    t.string('full_name', 255).notNullable();
    t.string('password_hash', 255).nullable(); // null quando origem = soulmv
    t.string('soulmv_user', 100).nullable();
    t.string('auth_source', 20).notNullable().defaultTo('local'); // 'local' | 'soulmv'
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamp('last_login_at', { useTz: true }).nullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('deleted_at', { useTz: true }).nullable();
  });
  await knex.raw(`CREATE INDEX idx_users_email ON users(email) WHERE deleted_at IS NULL`);
  await knex.raw(`CREATE INDEX idx_users_active ON users(active) WHERE deleted_at IS NULL`);

  // ============ ROLES (catálogo de papéis disponíveis) ============
  await knex.schema.createTable('roles', (t) => {
    t.increments('id').primary();
    t.string('code', 32).notNullable().unique();
    t.string('label', 64).notNullable();
    t.text('description').nullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // ============ USER_ROLES (associação usuário ↔ papel) ============
  await knex.schema.createTable('user_roles', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.specificType('role', 'app_role').notNullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.unique(['user_id', 'role']);
  });
  await knex.raw(`CREATE INDEX idx_user_roles_user ON user_roles(user_id)`);

  // ============ REFRESH TOKENS ============
  await knex.schema.createTable('refresh_tokens', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.string('token_hash', 128).notNullable().unique();
    t.string('user_agent', 255).nullable();
    t.string('ip', 64).nullable();
    t.timestamp('expires_at', { useTz: true }).notNullable();
    t.timestamp('revoked_at', { useTz: true }).nullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  await knex.raw(`CREATE INDEX idx_refresh_user ON refresh_tokens(user_id)`);
  await knex.raw(`CREATE INDEX idx_refresh_expires ON refresh_tokens(expires_at)`);

  // ============ PASSWORD RESETS ============
  await knex.schema.createTable('password_resets', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.string('token_hash', 128).notNullable().unique();
    t.timestamp('expires_at', { useTz: true }).notNullable();
    t.timestamp('used_at', { useTz: true }).nullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // ============ DOCTORS ============
  await knex.schema.createTable('doctors', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('name', 255).notNullable();
    t.string('crm', 50).nullable();
    t.string('specialty', 100).nullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('deleted_at', { useTz: true }).nullable();
  });
  await knex.raw(`CREATE INDEX idx_doctors_name ON doctors(name) WHERE deleted_at IS NULL`);

  // ============ DIAGNOSES ============
  await knex.schema.createTable('diagnoses', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('name', 255).notNullable();
    t.string('cid', 20).nullable();
    t.text('description').nullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('deleted_at', { useTz: true }).nullable();
  });
  await knex.raw(`CREATE UNIQUE INDEX idx_diagnoses_name ON diagnoses(name) WHERE deleted_at IS NULL`);

  // ============ PROTOCOLS ============
  await knex.schema.createTable('protocols', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('name', 255).notNullable();
    t.text('description').nullable();
    t.integer('total_cycles').nullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('deleted_at', { useTz: true }).nullable();
  });
  await knex.raw(`CREATE UNIQUE INDEX idx_protocols_name ON protocols(name) WHERE deleted_at IS NULL`);

  // ============ PATIENTS ============
  await knex.schema.createTable('patients', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('name', 255).notNullable();
    t.date('birth_date').nullable();
    t.string('soulmv_attendance', 100).nullable();
    t.string('medical_record', 100).nullable();
    t.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.uuid('updated_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('deleted_at', { useTz: true }).nullable();
  });
  await knex.raw(`CREATE INDEX idx_patients_name ON patients(name) WHERE deleted_at IS NULL`);
  await knex.raw(`CREATE INDEX idx_patients_record ON patients(medical_record) WHERE deleted_at IS NULL`);
  await knex.raw(`CREATE INDEX idx_patients_soulmv ON patients(soulmv_attendance) WHERE deleted_at IS NULL`);

  // ============ TREATMENTS ============
  await knex.schema.createTable('treatments', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
    t.uuid('diagnosis_id').nullable().references('id').inTable('diagnoses').onDelete('SET NULL');
    t.uuid('protocol_id').nullable().references('id').inTable('protocols').onDelete('SET NULL');
    t.uuid('doctor_id').nullable().references('id').inTable('doctors').onDelete('SET NULL');
    t.string('cycle', 50).nullable();
    t.date('start_date').nullable();
    t.date('last_treatment_date').nullable();
    t.date('next_treatment_date').nullable();
    t.text('observation').nullable();
    t.specificType('status', 'treatment_status').notNullable().defaultTo('inicio_tratamento');
    t.integer('reference_month').notNullable();
    t.integer('reference_year').notNullable();
    t.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.uuid('updated_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('deleted_at', { useTz: true }).nullable();
  });
  await knex.raw(`CREATE INDEX idx_treatments_patient ON treatments(patient_id) WHERE deleted_at IS NULL`);
  await knex.raw(`CREATE INDEX idx_treatments_next_date ON treatments(next_treatment_date) WHERE deleted_at IS NULL`);
  await knex.raw(`CREATE INDEX idx_treatments_month_year ON treatments(reference_year, reference_month) WHERE deleted_at IS NULL`);
  await knex.raw(`CREATE INDEX idx_treatments_status ON treatments(status) WHERE deleted_at IS NULL`);
  await knex.raw(`CREATE INDEX idx_treatments_doctor ON treatments(doctor_id) WHERE deleted_at IS NULL`);

  // ============ TREATMENT CYCLES (histórico fino) ============
  await knex.schema.createTable('treatment_cycles', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('treatment_id').notNullable().references('id').inTable('treatments').onDelete('CASCADE');
    t.string('cycle_number', 50).notNullable();
    t.date('cycle_date').notNullable();
    t.text('observation').nullable();
    t.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  await knex.raw(`CREATE INDEX idx_cycles_treatment ON treatment_cycles(treatment_id)`);

  // ============ OBSERVATIONS (anotações livres por paciente) ============
  await knex.schema.createTable('observations', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
    t.uuid('treatment_id').nullable().references('id').inTable('treatments').onDelete('SET NULL');
    t.text('content').notNullable();
    t.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  await knex.raw(`CREATE INDEX idx_observations_patient ON observations(patient_id)`);

  // ============ AUDIT LOGS ============
  await knex.schema.createTable('audit_logs', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('table_name', 64).notNullable();
    t.uuid('record_id').nullable();
    t.string('action', 16).notNullable();
    t.string('field_name', 128).nullable();
    t.text('old_value').nullable();
    t.text('new_value').nullable();
    t.uuid('user_id').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.string('user_name', 255).nullable();
    t.string('ip', 64).nullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  await knex.raw(`CREATE INDEX idx_audit_record ON audit_logs(table_name, record_id)`);
  await knex.raw(`CREATE INDEX idx_audit_created ON audit_logs(created_at DESC)`);
  await knex.raw(`CREATE INDEX idx_audit_user ON audit_logs(user_id)`);

  // ============ TRIGGER set_updated_at ============
  await knex.raw(`
    CREATE OR REPLACE FUNCTION set_updated_at()
    RETURNS TRIGGER LANGUAGE plpgsql AS $$
    BEGIN
      NEW.updated_at = now();
      RETURN NEW;
    END;
    $$;
  `);

  for (const tbl of ['users', 'doctors', 'diagnoses', 'protocols', 'patients', 'treatments']) {
    await knex.raw(`
      CREATE TRIGGER trg_${tbl}_updated
      BEFORE UPDATE ON ${tbl}
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);
  }
}

export async function down(knex: Knex): Promise<void> {
  for (const tbl of ['users', 'doctors', 'diagnoses', 'protocols', 'patients', 'treatments']) {
    await knex.raw(`DROP TRIGGER IF EXISTS trg_${tbl}_updated ON ${tbl}`);
  }
  await knex.raw(`DROP FUNCTION IF EXISTS set_updated_at()`);

  await knex.schema.dropTableIfExists('audit_logs');
  await knex.schema.dropTableIfExists('observations');
  await knex.schema.dropTableIfExists('treatment_cycles');
  await knex.schema.dropTableIfExists('treatments');
  await knex.schema.dropTableIfExists('patients');
  await knex.schema.dropTableIfExists('protocols');
  await knex.schema.dropTableIfExists('diagnoses');
  await knex.schema.dropTableIfExists('doctors');
  await knex.schema.dropTableIfExists('password_resets');
  await knex.schema.dropTableIfExists('refresh_tokens');
  await knex.schema.dropTableIfExists('user_roles');
  await knex.schema.dropTableIfExists('roles');
  await knex.schema.dropTableIfExists('users');

  await knex.raw(`DROP TYPE IF EXISTS treatment_status`);
  await knex.raw(`DROP TYPE IF EXISTS app_role`);
}
