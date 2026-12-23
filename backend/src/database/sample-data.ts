/**
 * The sample products, stores, offers and reviews are for development.
 * A live site gets only the roles and the products, never the stores, offers or reviews: npm run db:seed:live
 * (it sets ALLOW_SAMPLE_DATA=yes for the products alone; never put that in .env).
 */
export function checkSampleData(what: string) {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SAMPLE_DATA !== 'yes') throw new Error(`The sample ${what} are for development only.`);
}
