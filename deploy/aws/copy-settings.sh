#!/usr/bin/env bash
# Run this on your Mac. Copies the settings the AWS server also needs, ready to paste into set-secrets.sh.
# Nothing is shown on the screen.
#   bash deploy/aws/copy-settings.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
{
  grep -E '^(MONGO_URI|GMAIL_USER|GMAIL_APP_PASSWORD|GOOGLE_MAPS_API_KEY|RAZORPAY_KEY_ID|RAZORPAY_KEY_SECRET)=' backend/.env.vercel
  # The key of the address map. It goes to deploy.conf on the server.
  sed -n 's/^VITE_GOOGLE_MAPS_KEY=/MAPS_WEBSITE_KEY=/p' frontend/web/.env.local
} | pbcopy
echo "Copied $(pbpaste | grep -c =) settings. Now paste them in the server's terminal."
