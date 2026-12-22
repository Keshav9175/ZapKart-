/**
 * The sample products, stores, offers and reviews are for development.
 * A demo site online needs them once too: then set ALLOW_SAMPLE_DATA=yes for that ONE command, never in .env:
 *   ALLOW_SAMPLE_DATA=yes npm run db:seed
 */
export function checkSampleData(what: string) {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SAMPLE_DATA !== 'yes') throw new Error(`The sample ${what} are for development only.`);
}
