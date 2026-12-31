#!/bin/sh
# Proves that a backup can be restored: unpacks it into a new PostgreSQL inside this container and
# checks it. Touches no other database; run it with `--network none`.
#   $1               the backup without its ending, e.g. /backups/rheino-20261231-030000
#   /key.txt         the private age key, mounted read-only
set -eu
umask 077
work=$(mktemp -d)
chmod 755 "$work"
age --decrypt --identity /key.txt --output "$work/database.dump" "$1.database.age"
age --decrypt --identity /key.txt --output "$work/files.tar" "$1.files.age"
mkdir "$work/files" && tar -C "$work/files" -xf "$work/files.tar"

mkdir "$work/pg" && chown postgres "$work/pg" "$work/database.dump"
server() { su postgres -s /bin/sh -c "$1" >/dev/null 2>"$work/log" || { cat "$work/log"; exit 1; }; }
touch "$work/log" && chmod 666 "$work/log"
server "initdb -D '$work/pg' -A trust"
server "pg_ctl -D '$work/pg' -l /dev/null -o '-k /tmp -h 127.0.0.1' -w start"
q() { psql -h /tmp -U postgres -d restored -v ON_ERROR_STOP=1 -Atc "$1"; }
createdb -h /tmp -U postgres restored
pg_restore -h /tmp -U postgres -d restored --no-owner --no-privileges --exit-on-error "$work/database.dump"

echo "migrations: $(q 'select count(*) from payload_migrations')"
for table in users customers orders bills invoices quote_requests form_submissions media; do
  echo "$table: $(q "select count(*) from $table")"
done
problems=0
q "select pdf_file_name || '|' || pdf_sha256 from invoices where pdf_sha256 is not null" > "$work/invoices"
while IFS='|' read -r file sum; do
  actual=$(sha256sum "$work/files/private/invoices/$file" 2>/dev/null | cut -d' ' -f1)
  [ "$actual" = "$sum" ] || { problems=$((problems + 1)); echo "invoice file missing or changed: $file"; }
done < "$work/invoices"
q "select filename from media where filename is not null" > "$work/media"
while read -r file; do
  [ -s "$work/files/media/$file" ] || { problems=$((problems + 1)); echo "media file missing: $file"; }
done < "$work/media"
echo "invoice files checked: $(wc -l < "$work/invoices"), media files checked: $(wc -l < "$work/media"), problems: $problems"
server "pg_ctl -D '$work/pg' -m fast stop"
rm -rf "$work"
[ "$problems" -eq 0 ]
