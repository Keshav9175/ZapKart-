import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/*
 * Locks short secrets (a bank account number) before they go into MySQL, with AES-256-GCM.
 * Stored bytes: 1 version byte + 12-byte nonce + 16-byte tag + the locked text.
 * - The nonce is new every time, so the same number never looks the same twice.
 * - The tag notices any change: a tampered value fails to open instead of giving wrong digits.
 * Plain functions (not a Nest service) so the seed script can use them too.
 */
const VERSION = 1;

const keyOf = (base64Key: string) => {
  const key = Buffer.from(base64Key, 'base64');
  if (key.length !== 32) throw new Error('DATA_KEY must be 32 bytes in base64.');
  return key;
};

export function seal(text: string, base64Key: string): Buffer {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyOf(base64Key), nonce);
  const locked = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from([VERSION]), nonce, cipher.getAuthTag(), locked]);
}

export function open(stored: Buffer, base64Key: string): string {
  if (stored[0] !== VERSION) throw new Error('Unknown secret format.');
  const decipher = createDecipheriv('aes-256-gcm', keyOf(base64Key), stored.subarray(1, 13));
  decipher.setAuthTag(stored.subarray(13, 29));
  return Buffer.concat([decipher.update(stored.subarray(29)), decipher.final()]).toString('utf8');
}
