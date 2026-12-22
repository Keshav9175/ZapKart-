#!/usr/bin/env bash
# Puts the newest code from GitHub (main) online: the API, the shop and the admin. Run it as the "ubuntu" user.
#   bash /opt/zapkart/app/deploy/aws/deploy.sh
# Everything is built before the API restarts. If a step fails, the script stops there.
set -euo pipefail

# Everything is inside main(), so bash has read the whole file before "git pull" may change it.
main() {
  local app=/opt/zapkart/app
  # shellcheck source=/dev/null
  . /opt/zapkart/deploy.conf
  export AWS_REGION

  say 'Newest code from GitHub'
  cd "$app"
  git pull --ff-only

  say 'Build the API'
  cd "$app/backend"
  npm ci --no-audit --no-fund
  npm run build

  say 'Build the shop and the admin'
  cd "$app/frontend"
  npm ci --no-audit --no-fund
  VITE_API_URL="https://$API_DOMAIN" npm run build

  say 'Update the database tables, then restart the API'
  cd "$app/backend"
  npm run db:migrate
  sudo systemctl restart zapkart-api
  wait_for_api

  say 'Send the websites to S3'
  upload "$app/frontend/web/dist" "$WEB_BUCKET"
  upload "$app/frontend/admin/dist" "$ADMIN_BUCKET"

  say "Online: https://$WEB_DOMAIN and https://$ADMIN_DOMAIN"
}

say() { printf '\n==> %s\n' "$*"; }

wait_for_api() {
  for _ in $(seq 30); do
    if curl -fsS http://127.0.0.1:8080/api/v1/health 2>/dev/null; then echo; return; fi
    sleep 2
  done
  echo 'The API did not start. Its last messages:'
  sudo journalctl -u zapkart-api -n 40 --no-pager
  exit 1
}

# index.html goes last, and browsers always ask for it again, so nobody gets a page whose files aren't there yet.
upload() {
  local from=$1 bucket=$2
  # Files in assets/ have a new name whenever they change, so browsers may keep them for a year.
  # Old ones stay in the bucket: a page that is still open somewhere may need them.
  aws s3 sync "$from/assets" "s3://$bucket/assets" --only-show-errors --cache-control 'public,max-age=31536000,immutable'
  aws s3 sync "$from" "s3://$bucket" --only-show-errors --delete --exclude 'assets/*' --exclude index.html --cache-control 'public,max-age=86400'
  aws s3 cp "$from/index.html" "s3://$bucket/index.html" --only-show-errors --cache-control 'no-cache'
}

main "$@"
