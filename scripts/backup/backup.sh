#!/bin/sh
# Encrypted backup of the database and the files that are not in it (docs/incident-response.md).
#   DATABASE_URL      a user who may read every table
#   BACKUP_RECIPIENT  the public key (age1…). The server can write backups but not read them:
#                     keep the private key (`age-keygen`) offline, never on the server.
#   /files            media/ and private/, mounted read-only
#   /backups          where the files go; copy them off the server afterwards
set -eu
umask 077
: "${DATABASE_URL:?}" "${BACKUP_RECIPIENT:?}"
name="/backups/rheino-$(date -u +%Y%m%d-%H%M%S)"

# Two steps, so a failed dump never leaves a file that looks complete.
pg_dump --format=custom --file=/tmp/database.dump "$DATABASE_URL"
age --recipient "$BACKUP_RECIPIENT" --output "$name.database.age" /tmp/database.dump
rm -f /tmp/database.dump

tar -C /files -cf /tmp/files.tar $(cd /files && ls -d media private 2>/dev/null)
age --recipient "$BACKUP_RECIPIENT" --output "$name.files.age" /tmp/files.tar
rm -f /tmp/files.tar
ls -l "$name".*
