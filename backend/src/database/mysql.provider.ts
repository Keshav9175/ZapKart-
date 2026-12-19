import { Logger, type Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import knex, { type Knex } from 'knex';
import type { Env } from '../config/env.js';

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
        // rejectUnauthorized: false = local MySQL uses a self-made certificate; at AWS deploy we'll verify it properly.
        ssl: { rejectUnauthorized: false },
      },
      pool: { min: 0, max: 10 },
    });

    // Fail fast: run one tiny query now, so a wrong password stops the app at start-up.
    const [rows] = await db.raw('SELECT VERSION() AS version');
    new Logger('MySQL').log(`Connected to MySQL ${rows[0].version}`);

    return db;
  },
};