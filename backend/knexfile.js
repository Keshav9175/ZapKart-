// Settings for the Knex command line (npm run db:migrate and friends).
// The NestJS app does not read this file: it uses src/database/mysql.provider.ts.
import { mysqlTls } from './src/database/mysql-tls.ts'; // .ts: Node runs it directly

process.loadEnvFile(process.env.ENV_FILE || '.env'); // ENV_FILE=.env.vercel works on the online copy // read .env into process.env

export default {
  client: 'mysql2',
  connection: {
    uri: process.env.MYSQL_URL,
    ssl: mysqlTls(process.env), // encrypted, like the app
    timezone: 'Z', // dates in UTC
  },
  pool: {
    // Every connection talks in UTC, so DEFAULT CURRENT_TIMESTAMP is UTC too.
    afterCreate: (conn, done) => conn.query("SET time_zone = '+00:00'", (err) => done(err, conn)),
  },
  migrations: {
    directory: './src/database/migrations',
    extension: 'ts',
  },
  seeds: {
    directory: './src/database/seeds', // npm run db:seed
    extension: 'ts',
  },
};
