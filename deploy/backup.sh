#!/usr/bin/env bash
# Nightly MySQL backup for the self-hosted stack; keeps 7 days.
#   crontab -e  →  30 2 * * * /opt/campus-water-drainage-log-portal/deploy/backup.sh >> /var/log/aquatrace-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env.prod; set +a
DEST="${BACKUP_DIR:-/var/backups/aquatrace}"
mkdir -p "$DEST"
STAMP="$(date +%Y%m%d-%H%M%S)"
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T mysql \
  mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --set-gtid-purged=OFF "$MYSQL_DATABASE" \
  | gzip > "$DEST/aquatrace-$STAMP.sql.gz"
find "$DEST" -name 'aquatrace-*.sql.gz' -mtime +7 -delete
echo "Backup written: $DEST/aquatrace-$STAMP.sql.gz"
