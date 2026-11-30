import knex from 'knex';
import config from './knexfile';

export const db = knex(config);
export type DB = typeof db;
