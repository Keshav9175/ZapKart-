import type { Knex } from 'knex';
import mongoose from 'mongoose';
import { checkSampleData } from '../sample-data.ts'; // .ts: knex runs this file directly with Node

// The design's 6 sample reviews (development only). Run alone with: npx knex seed:run --specific=reviews.ts
// Reviews from real test shoppers stay. Every product's stars are then counted again from the reviews,
// so the numbers under a product always match what is written there.

const samples = [
  { product: 'milk', name: 'Kavya N.', rating: 5, at: '2026-12-02', title: 'Always cold when it arrives', text: 'Packets never leak and the date is always fresh. Sets good thick curd too.' },
  { product: 'milk', name: 'Rohan D.', rating: 4, at: '2026-11-24', title: 'Good for tea', text: 'A bit thin for coffee, but perfect for chai. The six pack saves a few rupees.' },
  { product: 'milk', name: 'Ishita B.', rating: 5, at: '2026-11-11', title: 'My daily order', text: 'Delivery before 7 am has never been late for me.' },
  { product: 'atta', name: 'Sunita Y.', rating: 5, at: '2026-11-30', title: 'Rotis stay soft', text: 'Even at lunch four hours later. Needs slightly more water than my old brand.' },
  { product: 'atta', name: 'Imran Q.', rating: 4, at: '2026-11-18', title: 'Good value', text: 'The 10 kg bag works out cheaper. Wish it had a zip lock.' },
  { product: 'tea', name: 'Dev M.', rating: 5, at: '2026-12-05', title: 'Properly kadak', text: 'One spoon is enough for two cups. Strong colour and no bitterness.' },
];

export async function seed(knex: Knex): Promise<void> {
  checkSampleData('reviews');

  const products: { id: number; slug: string }[] = await knex('products').select('id', 'slug');
  const idOf = new Map(products.map((p) => [p.slug, Number(p.id)]));

  await mongoose.connect(process.env.MONGO_URI!);
  try {
    const reviews = mongoose.connection.collection('reviews');
    await reviews.deleteMany({ customerId: { $lt: 0 } }); // only the samples
    const rows = samples.flatMap(({ product, at, ...words }, i) => {
      const productId = idOf.get(product);
      const time = new Date(`${at}T09:00:00Z`);
      return productId ? [{ ...words, productId, customerId: -(i + 1), orderId: null, createdAt: time, updatedAt: time }] : [];
    });
    if (rows.length) await reviews.insertMany(rows);

    const averages = await reviews.aggregate<{ _id: number; rating: number; count: number }>([
      { $group: { _id: '$productId', rating: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]).toArray();
    await knex.transaction(async (trx) => {
      await trx('products').update({ rating_avg: 0, rating_count: 0, updated_at: trx.ref('updated_at') });
      for (const a of averages) {
        await trx('products').where({ id: a._id }).update({ rating_avg: Math.round(a.rating * 10) / 10, rating_count: a.count, updated_at: trx.ref('updated_at') });
      }
    });
    console.log(`Seeded ${rows.length} sample reviews.`);
  } finally {
    await mongoose.disconnect();
  }
}
