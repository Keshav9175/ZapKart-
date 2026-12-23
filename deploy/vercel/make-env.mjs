// Makes backend/.env.vercel: the settings of the online copy on Vercel. Run it in the backend folder:
//   npm run online:env
// Your own Gmail, Google and Razorpay TEST keys are copied from .env. The two secrets are new, only for the online copy.
// Nothing secret is printed. The file is never committed (.gitignore).
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const FILE = '.env.vercel';
if (existsSync(FILE)) {
  console.error(`${FILE} is already there. Nothing was changed: its DATA_KEY must stay the same.`);
  process.exit(1);
}
process.loadEnvFile('.env');
const mine = (name) => process.env[name] ?? '';

// Same MongoDB cluster, but its own database, so the online shop and your Mac never mix.
const mongo = new URL(mine('MONGO_URI'));
mongo.pathname = '/zapkart_vercel';

const shop = 'https://zapkart-shop.vercel.app';
const admin = 'https://zapkart-shop-admin.vercel.app';
const settings = {
  MYSQL_URL: 'PASTE-THE-TIDB-ADDRESS-HERE',
  MONGO_URI: mongo.href,
  JWT_SECRET: randomBytes(32).toString('hex'),
  DATA_KEY: randomBytes(32).toString('base64'),
  CLIENT_URLS: `${shop},${admin}`,
  ADMIN_URL: admin,
  PUBLIC_API_URL: shop, // the shop passes /uploads on to the API (frontend/web/vercel.json)
  TRUST_PROXY: '1',
  API_DOCS: 'on',
  GMAIL_USER: mine('GMAIL_USER'),
  GMAIL_APP_PASSWORD: mine('GMAIL_APP_PASSWORD').replace(/\s/g, ''),
  GOOGLE_MAPS_API_KEY: mine('GOOGLE_MAPS_API_KEY'),
  RAZORPAY_KEY_ID: mine('RAZORPAY_KEY_ID'),
  RAZORPAY_KEY_SECRET: mine('RAZORPAY_KEY_SECRET'),
};
const lines = Object.entries(settings).filter(([, value]) => value).map(([name, value]) => `${name}=${value}`);
writeFileSync(FILE, `${lines.join('\n')}\n`, { mode: 0o600 });
console.log(`Made backend/${FILE}. Now open it and put the TiDB address after MYSQL_URL=`);
