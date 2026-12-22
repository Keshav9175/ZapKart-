import { readFileSync } from 'node:fs';

/** The .env values that decide how the MySQL connection is locked. */
interface MysqlTlsSettings { MYSQL_URL?: string; MYSQL_CA?: string }

/**
 * How to encrypt the MySQL connection (TLS). Used by the app, by knexfile.js and by the scripts.
 * - MySQL on this computer uses a certificate it made itself, so there is nobody to check it with.
 * - Any other MySQL must prove who it is: the certificate has to be real AND belong to that address.
 *   AWS RDS signs with Amazon's own list of certificates: MYSQL_CA is the path to that file.
 *   Hosts with a public certificate (like TiDB Cloud) need no file.
 */
export function mysqlTls({ MYSQL_URL, MYSQL_CA }: MysqlTlsSettings) {
  const host = MYSQL_URL ? new URL(MYSQL_URL).hostname : '';
  if (!MYSQL_CA && ['127.0.0.1', 'localhost', '[::1]'].includes(host)) return { rejectUnauthorized: false };
  return { rejectUnauthorized: true, verifyIdentity: true, ...(MYSQL_CA ? { ca: readFileSync(MYSQL_CA, 'utf8') } : {}) };
}
