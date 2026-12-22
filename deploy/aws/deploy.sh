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
  VITE_API_URL="https://$API_DOMAIN" VITE_GOOGLE_MAPS_KEY="${MAPS_WEBSITE_KEY:-}" npm run build

  say 'Update the database tables, then restart the API'
  cd "$app/backend"
  npm run db:migrate
  sudo systemctl restart zapkart-api
  wait_for_api

  say 'Put the new websites in place'
  publish "$app/frontend/web/dist" /opt/zapkart/www/web
  publish "$app/frontend/admin/dist" /opt/zapkart/www/admin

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

# index.html goes last, so nobody gets a page whose files aren't there yet.
publish() {
  local from=$1 to=$2
  # Files in assets/ have a new name whenever they change. The old ones stay for 30 days:
  # a page that is still open somewhere may need them.
  rsync -r --times "$from/assets/" "$to/assets/"
  rsync -r --times --delete --exclude /assets --exclude /index.html "$from/" "$to/"
  install -m 644 "$from/index.html" "$to/index.html.new"
  mv "$to/index.html.new" "$to/index.html"
  find "$to/assets" -type f -mtime +30 -print0 | while IFS= read -r -d '' old; do
    [ -e "$from/assets/${old#"$to/assets/"}" ] || rm -f "$old"
  done
}

main "$@"
