// Makes the empty "zapkart" database on TiDB Cloud. Run it in the backend folder, after pasting TiDB's
// connection string after MYSQL_URL= in .env.vercel:
//   npm run online:database
// It also fixes the end of that address (TiDB gives "/test"). Running it again changes nothing. Nothing secret is printed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { mysqlTls } from '../../backend/src/database/mysql-tls.ts';

const mysql = createRequire(new URL('../../backend/package.json', import.meta.url))('mysql2/promise');
const FILE = process.env.ENV_FILE || '.env.vercel';
const text = readFileSync(FILE, 'utf8');
const pasted = /^MYSQL_URL=(.*)$/m.exec(text)?.[1].trim().replace(/^(["'])(.*)\1$/, '$2') ?? '';

let url;
try {
  url = new URL(pasted);
  if (url.protocol !== 'mysql:' || !url.password || /[<>]/.test(decodeURIComponent(url.password))) throw new Error();
} catch {
  console.error(`MYSQL_URL in ${FILE} is not complete yet. It must look like mysql://USER:PASSWORD@HOST:4000/test, with the real password in it.`);
  process.exit(1);
}
url.pathname = '/zapkart';
url.search = '';

const db = await mysql.createConnection({
  host: url.hostname, port: Number(url.port || 4000),
  user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
  ssl: mysqlTls({ MYSQL_URL: url.href }),
}).catch((error) => {
  console.error(`Can't connect: ${error.message}`);
  process.exit(1);
});
// The same way of comparing text as MySQL 8 (capital letters don't matter), not TiDB's own
await db.query('CREATE DATABASE IF NOT EXISTS zapkart CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci');
const [[{ version }]] = await db.query('SELECT VERSION() AS version');
await db.end();

writeFileSync(FILE, text.replace(/^MYSQL_URL=.*$/m, () => `MYSQL_URL=${url.href}`), { mode: 0o600 });
console.log(`The database "zapkart" is ready (${version}). Next: npm run online:migrate`);
