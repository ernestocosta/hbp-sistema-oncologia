import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
  }
  return v;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 8000),
  tz: process.env.TZ ?? 'America/Belem',

  db: {
    host: required('DB_HOST', 'localhost'),
    port: Number(process.env.DB_PORT ?? 5432),
    name: required('DB_NAME', 'oncologia'),
    user: required('DB_USER', 'oncologia_app'),
    password: required('DB_PASSWORD', 'oncologia_pass_change_me'),
  },

  jwt: {
    secret: required('JWT_SECRET', 'dev_secret_change_me'),
    expiresIn: process.env.JWT_EXPIRES_IN ?? '8h',
    refreshSecret: required('REFRESH_SECRET', 'dev_refresh_change_me'),
    refreshExpiresIn: process.env.REFRESH_EXPIRES_IN ?? '30d',
  },

  auth: {
    // 'local' = bcrypt local (homologação) | 'soulmv' = Oracle DBAMV (produção)
    provider: (process.env.AUTH_PROVIDER ?? 'local') as 'local' | 'soulmv',
  },

  oracle: {
    host: process.env.ORACLE_MV_HOST ?? 'SEU_SERVIDOR',
    port: process.env.ORACLE_MV_PORT ?? '1521',
    service: process.env.ORACLE_MV_SERVICE ?? '',
    user: process.env.ORACLE_MV_USER ?? '',
    password: process.env.ORACLE_MV_PASSWORD ?? '',
  },

  admin: {
    email: process.env.ADMIN_EMAIL ?? 'admin@hospital.local',
    password: process.env.ADMIN_PASSWORD ?? 'troque-aqui',
    name: process.env.ADMIN_NAME ?? 'Administrador do Sistema',
  },

  // Monitoramento ePRO embutido (aba com login único).
  // EPRO_URL sem barra no final (ex.: http://SEU_SERVIDOR:8097);
  // EPRO_SSO_SECRET = o mesmo valor do .env do ePRO (mínimo 32 caracteres).
  epro: {
    url: (process.env.EPRO_URL ?? '').trim().replace(/\/+$/, ''),
    ssoSecret: (process.env.EPRO_SSO_SECRET ?? '').trim(),
  },

  corsOrigin: process.env.CORS_ORIGIN ?? '*',
} as const;

export type Env = typeof env;
