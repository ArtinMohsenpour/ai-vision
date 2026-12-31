# Incident response

What to do when something looks wrong: a security email you did not expect, strange orders, a lost
laptop, a leaked password. Work from top to bottom. The commands were tried on a copy of the
database on 2026-12-31.

Run commands on a machine with the production `DATABASE_URL` and `PAYLOAD_SECRET` set.

## 1. Stop it

| Problem | Do this |
| --- | --- |
| AI costs or abuse of the chat | Admin → Off switches → untick "AI answers in the website chat". Works at once. |
| Fake enquiries drafted by AI | Admin → Off switches → "AI reply drafts for enquiries". |
| Fake accounts | Admin → Off switches → "New customer accounts". |
| Wrong or fake orders | Admin → Shop settings → untick "Online ordering is open". |
| One customer account is in strange hands | Admin → Customers → tick "Suspended". Ends every session. |
| One admin account is in strange hands | Another admin deletes it, or changes its password and removes its authenticator. |
| Nobody knows how far it goes | `pnpm payload run scripts/incident.ts sign-everybody-out` |
| Payments | Stripe dashboard → roll the secret key and the webhook secret. |
| Too many requests | Vercel → Firewall → Attack Challenge Mode. On Hetzner: block the network in the firewall. |

## 2. Find out what happened

- Admin → Security log: logins, changes and downloads of the last 90 days.
- Everything one account did, with the invoices it downloaded:
  `pnpm payload run scripts/incident.ts activity "admin 3"` (or `"customer 12"`).
- Stripe → Developers → Events and Logs. Vercel or server logs for the same time.
- Write down times and what you see. Don't delete anything yet.

The log shows downloads and changes, not every page an admin opened. If an admin account was in
strange hands, assume that all customer data was seen.

## 3. Close the hole: change secrets

Change every secret the attacker may have seen, in the service first and then in the website's
settings, and deploy again.

| Secret | After changing it |
| --- | --- |
| `PAYLOAD_SECRET` | Everybody is signed out and all authenticator apps stop working. Run `pnpm payload run scripts/incident.ts remove-all-second-factors`; admins set theirs up at the next login, customers in their account. |
| `DATABASE_URL` | New password for the database user. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe sends missed events again for three days. |
| `SMTP_PASS`, `GEMINI_API_KEY`, `S3_*` | Delete the old key in the service. |
| `N8N_WEBHOOK_SECRET`, `N8N_CALLBACK_SECRET` | Change them in n8n's credentials, too. |
| `GUIDE_DRAFT_TOKEN` | Change it where drafts are imported. |

## 4. Restore, if data was changed or lost

- **Neon:** the project keeps 6 hours of history. Create a branch from a time before the incident,
  look at it, then restore. For anything older you need your own backup.
- **Own backup** (`scripts/backup`): test it first. This unpacks it in a container without network
  and compares every invoice with its checksum:

  ```bash
  docker run --rm --network none -v "$PWD/backups:/backups:ro" -v "$PWD/key.txt:/key.txt:ro" rheino-backup restore-test.sh /backups/rheino-<date>
  ```

## 5. Tell people

- If personal data may have been seen, changed or lost, the data protection authority must know
  **within 72 hours** after you noticed (Art. 33 GDPR). In North Rhine-Westphalia: LDI NRW, online
  form. If the risk for the customers is high, tell them as well (Art. 34).
- Write down every case, also the ones you don't report, with the reason.

## Backups

Build once: `docker build -t rheino-backup scripts/backup`. Create the key pair on your own
computer with `docker run --rm rheino-backup age-keygen > key.txt` and keep `key.txt` offline. The
server gets only the public key (`age1…`), so it can write backups but not read them.

```bash
docker run --rm -e DATABASE_URL -e BACKUP_RECIPIENT=age1… -v "$PWD/media:/files/media:ro" -v "$PWD/private:/files/private:ro" -v "$PWD/backups:/backups" rheino-backup
```

Every night, copied off the server, and one restore test every three months.
