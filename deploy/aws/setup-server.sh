#!/usr/bin/env bash
# Prepares a new Ubuntu 24.04 server for ZapKart. Run it as the "ubuntu" user, once.
# Safe to run again: it never replaces an existing backend/.env.
#   bash /opt/zapkart/app/deploy/aws/setup-server.sh
set -euo pipefail

BASE=/opt/zapkart
APP=$BASE/app
HERE=$APP/deploy/aws
CONF=$BASE/deploy.conf
say() { printf '\n==> %s\n' "$*"; }

[ "$(id -un)" != root ] || { echo 'Run this as the ubuntu user, not as root.'; exit 1; }
[ -d "$APP/.git" ] || { echo "Clone the project into $APP first (see the guide)."; exit 1; }
[ -f "$CONF" ] || { echo "Make $CONF first: cp $HERE/deploy.conf.example $CONF"; exit 1; }
! grep -q '^[^#]*CHANGE-ME' "$CONF" || { echo "Put your own bucket name in $CONF first."; exit 1; }
# shellcheck source=/dev/null
. "$CONF"

say '2 GB of swap, so building the websites never runs out of memory'
if [ ! -f /swapfile ]; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi
swapon --show | grep -q /swapfile || sudo swapon /swapfile

say 'Node.js 24, Caddy and the MySQL client'
sudo apt-get update
sudo apt-get install -y ca-certificates curl git gnupg rsync mysql-client debian-keyring debian-archive-keyring apt-transport-https unattended-upgrades
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
sudo chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update
sudo apt-get install -y nodejs caddy

say 'The certificates that prove the RDS database is the real one'
curl -fsSL https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o "$BASE/rds-global-bundle.pem"

say 'A user without any rights, only to run the API'
id zapkart >/dev/null 2>&1 || sudo useradd --system --no-create-home --shell /usr/sbin/nologin zapkart

say 'Settings for the API'
if [ -f "$APP/backend/.env" ]; then
  echo 'backend/.env is already there. Left as it is.'
else
  (umask 077; sed \
    -e "s|@WEB_DOMAIN@|$WEB_DOMAIN|g" -e "s|@ADMIN_DOMAIN@|$ADMIN_DOMAIN|g" -e "s|@API_DOMAIN@|$API_DOMAIN|g" \
    -e "s|@PHOTOS_BUCKET@|$PHOTOS_BUCKET|g" -e "s|@AWS_REGION@|$AWS_REGION|g" \
    -e "s|@JWT_SECRET@|$(openssl rand -hex 32)|g" -e "s|@DATA_KEY@|$(openssl rand -base64 32)|g" \
    "$HERE/env.production.example" > "$APP/backend/.env")
  echo 'Made backend/.env with new random secrets. Fill in the TODO lines next.'
fi
# Only ubuntu can change it, only the API's user can read it, nobody else sees it.
sudo chown ubuntu:zapkart "$APP/backend/.env"
sudo chmod 640 "$APP/backend/.env"

say 'Caddy and the API service'
mkdir -p "$BASE/www/web" "$BASE/www/admin" # deploy.sh puts the built websites here
caddyfile=$(mktemp)
sed -e "s|@WEB_DOMAIN@|$WEB_DOMAIN|g" -e "s|@ADMIN_DOMAIN@|$ADMIN_DOMAIN|g" -e "s|@API_DOMAIN@|$API_DOMAIN|g" "$HERE/Caddyfile" > "$caddyfile"
caddy validate --adapter caddyfile --config "$caddyfile" # a mistake stops here, and the running Caddy keeps its old settings
sudo install -m 644 "$caddyfile" /etc/caddy/Caddyfile
rm -f "$caddyfile"
sudo systemctl reload-or-restart caddy
sudo cp "$HERE/zapkart-api.service" /etc/systemd/system/zapkart-api.service
sudo systemctl daemon-reload
sudo systemctl enable zapkart-api

say 'Done. Next: fill in the TODO lines, then run deploy.sh'
echo "  nano $APP/backend/.env"
echo "  bash $HERE/deploy.sh"
