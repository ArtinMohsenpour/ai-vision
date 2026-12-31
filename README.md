# Rheino

Company website: Next.js 16 + Payload 3 + PostgreSQL 18, in German and English. Payload controls content, packages and prices, and also holds the customer accounts, orders and quotes. Stripe handles payments.

- Build plan: [`PLAN.md`](PLAN.md)
- Rules for developers and AI tools: [`CLAUDE.md`](CLAUDE.md)
- Editing pages, navigation and footer: [`docs/cms.md`](docs/cms.md)
- Prices, ordering and Stripe payments (including the Stripe test setup): [`docs/shop.md`](docs/shop.md)

## Local setup

```bash
cp .env.example .env              # then set a strong POSTGRES_PASSWORD (also in DATABASE_URL) and a PAYLOAD_SECRET
pnpm install                      # pnpm 12; downloads Node 26.13.1 for this project
pnpm db:up                        # PostgreSQL 18 on 127.0.0.1:5437
docker compose up -d mailpit       # local email inbox on http://localhost:8025
pnpm payload migrate              # apply database migrations
pnpm content:seed                 # bilingual starter content (only fills empty areas)
pnpm dev
```

- Website: http://localhost:3000 (German; English at `/en`)
- Admin: http://localhost:3000/admin. The first visit asks you to create the admin account.

If you run the development server on another port, set `NEXT_PUBLIC_SERVER_URL`
in `.env` to the exact origin you open in the browser and restart the server.
Payload uses that origin when validating the admin session on writes.

## Customer accounts

Customers use `/login` or `/signup` in German and under `/en` in English. In development,
`RHEINO_MAILPIT=1` delivers account emails to the [Mailpit inbox](http://localhost:8025)
when real SMTP settings are absent. Open the newest message and click the verification
or password reset link. A resend replaces the previous verification link.
With Mailpit disabled, development falls back to the private, git-ignored
`.next/customer-mail/` outbox. Restart the dev server after changing the mail settings.

In production, use an HTTPS `NEXT_PUBLIC_SERVER_URL`, configure the `SMTP_*` values from
`.env.example`, and apply the migrations before starting the site. Authentication uses the
existing Payload customer collection and a separate secure session cookie. Configure
`CUSTOMER_AUTH_IP_HEADER` (`x-real-ip` on Vercel) only behind a reverse proxy that overwrites the
incoming value with a single verified client IP. Database-backed shared limits and account lockouts apply
even when that header is unset.

The customer portal is at `/account`, with password and authenticator settings at
`/account/security`. Authenticator setup codes are generated locally, recovery codes
are displayed once, and email password resets preserve two-step verification. Apply the
auth migrations before deploying portal code. Authenticator secrets are encrypted with a
key derived from `PAYLOAD_SECRET`, so keep that secret stable across deployments.

Admins sign in at `/admin` with a password and, in production, always with an authenticator code.
Setup, lost phones, the first admin of a new database and all production settings:
[docs/security.md](docs/security.md).

## Website assistant

The German and English chat widget runs in the same Next.js deployment as the website.
It searches published Payload content in PostgreSQL and streams replies from `/api/chat`.
Without a Gemini key, it can still suggest related pages and link to the contact form.

For generated replies, set the server-side `GEMINI_API_KEY` from a
billing-enabled Gemini Developer API project and restart the app. `GEMINI_MODEL`
defaults to `gemini-3.1-flash-lite`. Deployments can override these with
`GOOGLE_GENERATIVE_AI_API_KEY` and `RHEINO_CHAT_MODEL`, respectively.
`RHEINO_CHAT_DAILY_LIMIT` defaults to 150 Gemini calls
per shared 24-hour window. The existing database rate-limit migration must be applied.
The app keeps conversation text in the open browser session. It sends bounded recent
turns and selected public excerpts to Gemini, and stores only rate-limit counters.
Review the site's privacy disclosure and Gemini terms before turning on public generation.
If production uses a reverse proxy, verify that it passes the chat event stream without buffering.

## Enquiry assistant (n8n)

When a contact enquiry or quote request is saved, the app asks an n8n workflow for a reply draft.
The draft appears in the admin in an "AI draft (only you see this)" box on the enquiry. The admin
inserts it ("Insert AI draft" on contact enquiries, "Use draft" on quote requests), checks it and
replies as usual. Nothing is sent to a customer automatically. Design:
`docs/superpowers/specs/2026-12-19-enquiry-assistant-design.md`.

The feature is off while `N8N_ENQUIRY_WEBHOOK_URL` is empty. If n8n or Gemini fails, enquiries are
saved, listed and answered exactly as without it; the box says what went wrong and offers "Draft
again". n8n receives only the enquiry text and its context (topic, language, service, answers),
never the sender's name, email address or company, and emails and phone numbers in the text are
masked.

Local setup, once:

1. Fill in `N8N_DB_PASSWORD`, `N8N_ENCRYPTION_KEY`, `N8N_WEBHOOK_SECRET` and
   `N8N_CALLBACK_SECRET` in `.env` (`openssl rand -hex 32` for each), and set
   `N8N_ENQUIRY_WEBHOOK_URL=http://localhost:5678/webhook/enquiry`.
2. Create the n8n database and user in the running postgres container (replace the password):

   ```bash
   docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE USER n8n WITH PASSWORD '"'"'change-me'"'"'" -c "CREATE DATABASE n8n OWNER n8n"'
   ```

3. Start n8n with `docker compose --profile n8n up -d n8n`, open http://localhost:5678 and create
   the owner account.
4. Import `n8n/workflows/enquiry-assistant.json` (Workflows → Import from file). Create three
   "Header Auth" credentials and one SMTP credential and select them in the nodes:
   - Webhook: name `X-Rheino-Secret`, value `N8N_WEBHOOK_SECRET`
   - Save draft and Report failure: name `Authorization`, value `Bearer <N8N_CALLBACK_SECRET>`
   - Gemini: name `x-goog-api-key`, value the Gemini API key (billing enabled)
   - Notify owner: Brevo SMTP (locally Mailpit: host `host.docker.internal`, port 1025)
5. Edit the "Settings" node (callback URL, admin URL, notification address, sender), then
   activate the workflow and restart `pnpm dev`.

Production (deploy repo): run n8n as one more container without a public port, with its own
database and user on the shared PostgreSQL, the editor reachable only through Tailscale, and a
memory limit. Set `N8N_ENQUIRY_WEBHOOK_URL=http://n8n:5678/webhook/enquiry` for the app and the
callback URL `http://app:3000/api/enquiry-drafts/callback` in the workflow. Block
`/api/enquiry-drafts/callback` in Caddy (n8n reaches the app on the internal network). Add the
n8n database to the nightly backup and keep `N8N_ENCRYPTION_KEY` offline. Update the pinned
n8n image deliberately. Add a sentence to the privacy policy that enquiry text is processed by
Google Gemini to prepare replies.
