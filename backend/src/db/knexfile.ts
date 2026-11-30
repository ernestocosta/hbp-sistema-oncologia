import type { Knex } from 'knex';
import path from 'path';
import { env } from '../config/env';

const config: { [key: string]: Knex.Config } = {
  development: {
    client: 'pg',
    connection: {
      host: env.db.host,
      port: env.db.port,
      database: env.db.name,
      user: env.db.user,
      password: env.db.password,
    },
    pool: { min: 2, max: 10 },
    migrations: {
      directory: path.join(__dirname, 'migrations'),
      extension: 'ts',
      loadExtensions: ['.ts'],
    },
    seeds: {
      directory: path.join(__dirname, 'seeds'),
      extension: 'ts',
      loadExtensions: ['.ts'],
    },
  },
  production: {
    client: 'pg',
    connection: {
      host: env.db.host,
      port: env.db.port,
      database: env.db.name,
      user: env.db.user,
      password: env.db.password,
    },
    pool: { min: 2, max: 20 },
    migrations: {
      directory: path.join(__dirname, 'migrations'),
      extension: 'js',
      loadExtensions: ['.js'],
    },
    seeds: {
      directory: path.join(__dirname, 'seeds'),
      extension: 'js',
      loadExtensions: ['.js'],
    },
  },
};

const profile = env.nodeEnv === 'production' ? 'production' : 'development';
module.exports = config[profile];
export default config[profile];
