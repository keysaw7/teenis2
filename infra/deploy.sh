#!/bin/bash
# Met en ligne le serveur de match à partir du dernier commit.
# Adresse du VPS dans .env.deploy : DEPLOY_HOST=utilisateur@adresse
set -euo pipefail
cd "$(dirname "$0")/.."
source .env.deploy
DOMAIN=$(sed -n 's#^VITE_SERVER_URL=https://##p' apps/client/.env.production)

git archive HEAD | ssh "$DEPLOY_HOST" "mkdir -p /opt/teenis2 && tar -x -C /opt/teenis2"
ssh "$DEPLOY_HOST" DOMAIN="$DOMAIN" bash -s <<'REMOTE'
set -euo pipefail
cd /opt/teenis2/infra
docker compose up -d --build --quiet-pull 2>&1 | tail -5
site=/etc/nginx/sites-available/teenis2
link=/etc/nginx/sites-enabled/teenis2
if [ ! -d "/etc/letsencrypt/live/$DOMAIN" ]; then
  mkdir -p /var/www/teenis2-acme
  printf 'server {\n listen 80;\n listen [::]:80;\n server_name %s;\n location ^~ /.well-known/acme-challenge/ { root /var/www/teenis2-acme; }\n}\n' "$DOMAIN" > "$site"
  ln -sf "$site" "$link"
  nginx -t -q && systemctl reload nginx
  certbot certonly --webroot -w /var/www/teenis2-acme -d "$DOMAIN" --non-interactive --quiet \
    --deploy-hook 'systemctl reload nginx'
fi
sed "s/__DOMAIN__/$DOMAIN/g" nginx.conf > "$site"
ln -sf "$site" "$link"
# Une configuration invalide ne doit jamais gêner les autres sites.
if ! nginx -t -q; then rm -f "$link"; echo "Configuration nginx refusée" >&2; exit 1; fi
systemctl reload nginx
for _ in $(seq 20); do
  if (exec 3<>/dev/tcp/127.0.0.1/8061) 2>/dev/null; then echo "Serveur de match en ligne"; exit 0; fi
  sleep 1
done
docker compose logs --tail 30; exit 1
REMOTE
