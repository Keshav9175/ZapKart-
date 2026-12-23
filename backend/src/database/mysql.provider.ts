import { Logger, type Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import knex, { type Knex } from 'knex';
import type { Env } from '../config/env.js';
import { onVercel, VERCEL_DB_IDLE_MS } from '../common/jobs.js';
import { mysqlTls } from './mysql-tls.js';

// A name ("token") other classes use to ask NestJS for the MySQL connection.
export const MYSQL = Symbol('MYSQL');

export const mysqlProvider: Provider = {
  provide: MYSQL,
  inject: [ConfigService],
  useFactory: async (config: ConfigService<Env, true>): Promise<Knex> => {
    const db = knex({
      client: 'mysql2',
      connection: {
        uri: config.get('MYSQL_URL', { infer: true }),
        // Encrypt the connection (TLS). MySQL 8.4 needs this for the first login after a restart.
        ssl: mysqlTls({ MYSQL_URL: config.get('MYSQL_URL', { infer: true }), MYSQL_CA: config.get('MYSQL_CA', { infer: true }) }),
        timezone: 'Z', // read and write dates in UTC
      },
      pool: {
        min: 0,
        max: onVercel ? 5 : 10, // Vercel may run several copies of the API at once
        ...(onVercel && { idleTimeoutMillis: VERCEL_DB_IDLE_MS, reapIntervalMillis: 500 }),
        // Every connection talks in UTC, so DEFAULT CURRENT_TIMESTAMP is UTC too (same as on AWS).
        afterCreate: (conn: { query: (sql: string, cb: (err: Error | null) => void) => void }, done: (err: Error | null, conn: unknown) => void) =>
          conn.query("SET time_zone = '+00:00'", (err) => done(err, conn)),
      },
    });

    // Fail fast: run one tiny query now, so a wrong password stops the app at start-up.
    const [rows] = await db.raw('SELECT VERSION() AS version');
    new Logger('MySQL').log(`Connected to MySQL ${rows[0].version}`);

    return db;
  },
};