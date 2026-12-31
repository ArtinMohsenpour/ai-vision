# Security

How the website protects customers, payments and the admin, what a deployment must set, and what is
still open. Last full review: 2026-12-31. When something happened: [incident-response.md](incident-response.md).
Who may do what: [permission-matrix.md](permission-matrix.md), checked by a test.

## Admin login

- Every admin signs in with a password and a code from an authenticator app. In production there is
  no way around it: the check runs in the `users` `beforeLogin` hook, inside the login transaction
  (`src/lib/admin-auth/second-factor.ts`), so no code path creates a session without it.
- **First login.** After the right password the login page shows a QR code and eight recovery codes.
  The first session starts only when a code from the app works.
- **New phone.** Admin users → the account → "Set up a new phone". Confirm with your current code or
  a recovery code. The account is signed out and sets up a new app at the next login.
- **Phone and recovery codes lost.** Another admin does the step above on your account. Without
  another admin, run this on a machine with the production `DATABASE_URL` and `PAYLOAD_SECRET`:

  ```bash
  pnpm payload run scripts/admin-account.ts reset-second-factor <email>
  ```

- **First admin of a new, empty database.** The public "create first user" page is closed in
  production. Use the script (at least 15 characters):

  ```bash
  ADMIN_PASSWORD='…' pnpm payload run scripts/admin-account.ts create <email> <first name> <last name>
  ```

- Five wrong passwords lock the account for 15 minutes; five wrong codes pause codes for 15 minutes.
  The answer never says which addresses exist. A password reset by email ends every session and
  still needs the code. Deleting an admin ends their sessions at once.
- Locally (`pnpm dev`) the code is asked only after the account has set one up.

## Rules for code

- **Customer data.** Read it as the customer (`user` and `overrideAccess: false`). Where the system
  writes for a customer, compare the owner first. `tests/int/api-isolation.int.spec.ts` attacks every
  private collection as a visitor, another customer, an unverified and a suspended account; add new
  private collections to its list. It fails when a collection relies on Payload's default rule "any
  signed-in user", because customers are signed-in users too.
- **Payload's own collections** (edit locks, preferences) are closed to customers in
  `src/access/internal-collections.ts`.
- **Request bodies** of own routes go through `readBody` (`src/lib/http/bearer.ts`), which stops at a
  limit. Uploads stop at 50 MB.
- **Rate limits** count one IPv4 address, or one IPv6 /64 network, as one visitor
  (`src/lib/customer-auth/rate-limit.ts`).
- **Payments.** Take the order's or bill's lock before reading payments you are going to write back.
  Stripe events may come twice, late or in the wrong order.
- **Double clicks.** Every form is sent twice sooner or later. The same checkout opens the same
  payment page, the same quote request or enquiry within ten minutes is stored once
  (`tests/int/double-submissions.int.spec.ts`).
- **Security log.** Logins, account changes, downloads and reached limits go through
  `noteSecurityEvent` (`src/lib/security-log.ts`). Name accounts by ID; never log passwords, codes,
  cookies, links or form texts.
- **Browser policy** (`src/lib/security-headers.ts`). Scripts, images, fonts and connections come
  from our own domain only. A new outside service needs a deliberate entry there. Login and account
  pages also run only scripts with a one-time number, set in `src/proxy.ts`. Public pages can't have
  one, because they are cached for everybody; they allow inline scripts, which Next.js needs.

## AI chat and reply drafts

- **What Google gets:** the last seven messages of the conversation and up to five excerpts of our
  public pages. Email addresses and phone numbers are masked first. The chat says so below the
  input.
- **What is stored:** nothing. The conversation lives in the visitor's open page. Logs hold only an
  error's status.
- **What it can do:** talk. It has no tools, so no text can make it look up or change anything. Its
  answers are shown as plain text, and the links below them come from our server.
- **Costs:** 1,200 characters a question, about 1,000 tokens an answer, no automatic retries, 8
  questions per visitor in 5 minutes, 30 a minute and `RHEINO_CHAT_DAILY_LIMIT` (150) a day for the
  whole site. `0` turns it off, like Admin → Off switches. Reaching the limit sends an email. Set a
  budget alert in Google Cloud as well.
- **n8n** gets enquiry texts without name, email and company, sends the owner one email with a fixed
  address, and can only fill in the draft that is waiting. Failed runs keep the text for 7 days.

## Customer data

| Data | Who sees it | How long |
| --- | --- | --- |
| Accounts, addresses | Customer, admin | Until the customer asks for deletion *(proposal: also after 3 years without login)* |
| Orders, bills, invoices | Customer, admin, Stripe | 8 years (tax law) |
| Quote requests, messages | Customer, admin | With the account |
| Contact enquiries, AI drafts | Admin (text without names: Google) | *Not decided. Proposal: 12 months after the last reply* |
| Chat | Nobody (Google while answering) | Not stored |
| Security log | Admin | 90 days, then deleted automatically |
| Statistics (Umami) | Admin | No personal data |
| Backups | Owner of the key | *Not decided. Proposal: 30 days* |

- **Someone asks for their data** (Art. 15 and 20 GDPR). Make sure the request comes from that email
  address, then `pnpm payload run scripts/customer-data.ts export <email>`. Read the notes in the
  file before you send it, add the Stripe records, and delete the file afterwards.
- **Someone asks for deletion** (Art. 17). `pnpm payload run scripts/customer-data.ts erase <email>`
  shows what would go; add `confirm` to delete it. An account with orders stays, because orders must
  be kept; suspend it. By hand: Stripe, the mailbox, Brevo.

## Production settings

The server refuses to start without a `PAYLOAD_SECRET` of at least 32 characters, a `DATABASE_URL`
and an `https://` address (`src/lib/production-check.ts`).

| Setting | Value |
| --- | --- |
| `PAYLOAD_SECRET` | `openssl rand -hex 32`, different from the local one. Changing it signs everybody out and breaks all authenticator setups, so choose it before customers use two-step verification. |
| `CUSTOMER_AUTH_IP_HEADER` | `x-real-ip`. Vercel sets this header itself. On Hetzner, Caddy must overwrite it (below) and the app must have no public port. Without it all visitors share one limit. |

**Server image.** The build (`.next/standalone`) must hold no secrets and no customer files.
`outputFileTracingExcludes` in `next.config.ts`, the `postbuild` script and `.dockerignore` keep out
`.env`, `private/` (issued invoices) and `media/`. Pass settings to the container as environment
variables, mount `private/` and `media/` as volumes, and start it with `HOSTNAME=0.0.0.0` (bound to
`127.0.0.1`, Next.js redirects German pages to themselves).

Caddy on Hetzner (deploy repo). An example to start from; not tried on a server yet:

```caddyfile
rheino.example {
	# JSON and forms are small; only uploads in the admin may be large.
	@uploads path /api/media /api/media/*
	request_body @uploads {
		max_size 55MB
	}
	@other not path /api/media /api/media/*
	request_body @other {
		max_size 2MB
	}

	# The admin and its login only from the owner's network (Tailscale or fixed IP).
	@admin path /admin /admin/* /api/users /api/users/*
	@outside not remote_ip 100.64.0.0/10
	handle @admin {
		respond @outside 404
		reverse_proxy app:3000 {
			header_up X-Real-IP {remote_host}
		}
	}
	handle {
		reverse_proxy app:3000 {
			header_up X-Real-IP {remote_host}
		}
	}
}
```

Before relying on it, check from outside: `/admin` answers 404, and a request that sends its own
`X-Real-IP` is still limited after about 15 login attempts.

**Database user.** The website needs no right to change tables. `scripts/database-app-role.sql`
creates `rheino_app` for the website's `DATABASE_URL`; migrations and backups keep using the owner.
Tried on a copy: 65 tests of logins, orders, permissions and content pass with it.

## Open items

This repository is public, so what is still open and known weak points are not listed here. The
owner's list is `private/security-checklist.md` (git-ignored). Report a security problem to the
contact address on the website, not in a GitHub issue.
