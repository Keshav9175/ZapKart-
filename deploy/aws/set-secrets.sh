#!/usr/bin/env bash
# Run this on the server. Asks for the secret settings and saves them. Nothing you paste is shown.
#   bash set-secrets.sh RDS-ENDPOINT
set -euo pipefail
export ENV_FILE=${ENV_FILE:-/opt/zapkart/app/backend/.env} CONF_FILE=${CONF_FILE:-/opt/zapkart/deploy.conf}
export RDS_HOST=${1:?Give the address of the database}
trap 'stty echo 2>/dev/null || true' EXIT
stty -echo 2>/dev/null || true
echo '1. Paste the DATABASE password, then press Enter:'
IFS= read -r DB_PASSWORD
echo '2. Paste the settings copied on your Mac, then press Enter twice:'
PASTED=
while IFS= read -r line; do
  if [ -n "$line" ]; then PASTED+=$line$'\n'; elif [ -n "$PASTED" ]; then break; fi
done
export DB_PASSWORD PASTED
node <<'JS'
const fs = require('node:fs');
const { ENV_FILE, CONF_FILE, RDS_HOST, DB_PASSWORD, PASTED } = process.env;
const names = ['MONGO_URI', 'GMAIL_USER', 'GMAIL_APP_PASSWORD', 'GOOGLE_MAPS_API_KEY', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'MAPS_WEBSITE_KEY'];
const got = {};
for (const line of PASTED.split('\n')) {
  const at = line.indexOf('=');
  const name = line.slice(0, at).trim();
  if (at > 0 && names.includes(name)) got[name] = line.slice(at + 1).trim();
}
const password = DB_PASSWORD.trim();
const missing = names.filter((name) => !got[name]);
if (!password) missing.unshift('the database password');
if (missing.length) {
  console.log(`Nothing was saved. Missing: ${missing.join(', ')}. Run this again.`);
  process.exit(1);
}
if (!got.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
  console.log('Nothing was saved. The Razorpay key is not a TEST key.');
  process.exit(1);
}
// This server has its own MongoDB database: never the Mac's or Vercel's.
got.MONGO_URI = got.MONGO_URI.replace(/^(mongodb(?:\+srv)?:\/\/[^/]+)(?:\/[^?]*)?/, '$1/zapkart_live');
if (!/^mongodb(\+srv)?:\/\/[^/]+\/zapkart_live(\?|$)/.test(got.MONGO_URI)) {
  console.log('Nothing was saved. MONGO_URI looks wrong.');
  process.exit(1);
}
got.MYSQL_URL = `mysql://zapkart:${encodeURIComponent(password)}@${RDS_HOST}:3306/zapkart`;
const save = (file, values) => {
  let text = fs.readFileSync(file, 'utf8');
  for (const [name, value] of Object.entries(values)) {
    const row = new RegExp(`^${name}=.*$`, 'm');
    text = row.test(text) ? text.replace(row, () => `${name}=${value}`) : `${text.trimEnd()}\n${name}=${value}\n`;
  }
  fs.writeFileSync(file, text);
};
const { MAPS_WEBSITE_KEY, ...env } = got;
save(ENV_FILE, env);
save(CONF_FILE, { MAPS_WEBSITE_KEY });
console.log(`Saved: ${Object.keys(got).join(', ')}`);
JS
