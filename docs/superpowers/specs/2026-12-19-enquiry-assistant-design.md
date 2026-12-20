# Enquiry assistant (n8n) — design

Date: 2026-12-19 · Branch: `feature/enquiry-assistant` (from `feature/chat-bot`)

## Intent

When someone sends the contact form or a quote request, an n8n workflow sorts it and writes a reply draft. The draft is visible only to the admin. The admin reads it, copies it into the reply and sends it as today.

Why:

1. It saves the owner time on every enquiry.
2. Rheino sells "AI automation with n8n". A workflow that runs Rheino's own business is a real example to show customers: a case study, a guide and an n8n.io template.

## Goals

- A draft is ready within seconds of an enquiry being saved, for both `form-submissions` and `quote-requests`.
- The admin gets one notification email per enquiry, with a link to it in the admin.
- Every customer-facing word is still written or approved by the admin. Nothing is sent automatically.
- The workflow is a versioned file in this repo, so it can later become the public template.

## Non-goals (this round)

- The public showcase: the case study, the guide and the n8n.io template. That comes later, once the assistant has run on real enquiries.
- Telegram or other chat notifications.
- Auto-sending replies, or AI on bills, orders or customer accounts.
- Using price or package data in drafts.

## Anti-goals (a failure even if it "works")

- A customer sees an AI draft. Quote-request replies publish to the customer's account on save, and customers can read their own quote requests.
- An enquiry is lost, delayed or fails to save because n8n or the AI is down.
- A draft states a price, a date or a promise the owner didn't make.
- n8n holds a key that can read or change anything beyond writing one draft.
- The workflow becomes a background job inside the Next.js app.

## Constraints

- One Hetzner CX23 (4 GB). n8n runs as one more container next to the app, PostgreSQL, Caddy and Umami. Expected use is ~1.3–1.9 GB in normal use and ~2.5–3 GB at peaks. Use 2 GB of swap and per-container memory limits, and resize to a CX33 if needed.
- No new paid accounts. Use the existing billing-enabled Gemini Developer API key and the existing Brevo SMTP.
- The production Compose file and Caddy config live in the separate deploy repo. This repo holds the app code, the workflow file and a local-dev n8n service.
- Payload rules from `CLAUDE.md` apply: migrations, `generate:types`, access helpers in `src/access/`, admin-only fields use field-level access.

## Approaches considered

| | How | Trade-off |
|---|---|---|
| **A. Site notifies n8n (picked)** | After the enquiry is saved, the server action posts it to an internal n8n webhook. n8n writes the draft back through one narrow, secret-checked endpoint. | The draft arrives in seconds. n8n needs only a "write one draft" key. It needs a small amount of app code: a trigger, endpoints and one collection. |
| B. n8n checks the site | An n8n schedule reads new enquiries through the REST API and writes drafts back. | No outgoing call from the app, but drafts are up to minutes late, it polls all day, and n8n would need admin-level read access to every enquiry. |
| C. No n8n | The app calls Gemini itself. | The simplest option, but it removes the n8n showcase, which is half the reason for this work. |

The owner picked A on 2026-12-19.

## Decisions made with the owner

- **Connection:** approach A.
- **AI provider:** the existing Gemini Developer API key (`gemini-3.1-flash-lite` or `GEMINI_MODEL`). No EU region and no Vertex setup. The cheapest option wins. **To limit personal data, n8n receives only the enquiry text and its context (topic, locale, service, questionnaire answers), never the name, email address or company.**
- **Notifications:** email through Brevo, sent by n8n.
  - It goes to `ENQUIRY_NOTIFY_EMAIL`, set as an n8n environment variable, so no address travels in the payload.
  - It only says a draft is ready.
  - The site's existing quote-request email to `orderNotificationEmail` (`src/lib/shop/quote-request.ts`) stays unchanged as the fallback. A quote request therefore still produces an email when n8n is down or capped.
  - The contact form sends no owner email today, and that stays the same. *(Builder-check call.)*

## How it works

```
Contact form / quote form
   │ (saved as today)
   ▼
Server action (contact form, quote form), after the enquiry is committed (next/server `after()`, like the quote email)
   │ creates the enquiry-drafts row: new requestId, status = pending
   │ POST http://n8n:5678/webhook/enquiry   (secret header, 5 s timeout)
   │ n8n refused/unreachable → row status = failed (reason: unreachable)
   ▼
n8n workflow "Enquiry assistant"
   1. Check the secret header
   2. Gemini: return JSON {category, urgency, summary, draft} in the enquiry's language
   3. POST {app}/api/enquiry-drafts    (callback secret, collection, id, draftRequestId, fields)
   4. Email the owner: category, urgency, summary, admin link (no customer data beyond that)
   on error → POST the same endpoint with status = failed
```

### Data sent to n8n

```
collection, id, draftRequestId, locale, topic,
message (contact)  |  serviceTitle, description, answers[] (quote)
```

No name, email, company, customer ID or IP. Before sending, the app also replaces obvious email addresses and phone numbers inside the free text with `[email]` and `[phone]`, using a simple pattern match. *(Builder-check call: cheap, and it lowers the personal data sent to Gemini.)*

### New admin-only collection `enquiry-drafts`

*(Builder-check call: drafts live in their own collection, not as fields on the enquiry.)* Writing a draft therefore never changes the enquiry's `updatedAt`, which the existing "Send reply" check in `form-reply.ts` relies on. An open admin form can't overwrite a draft, and customers can't reach a draft through their quote requests.

- Access:
  - `read`: `isAdmin`
  - `create`, `update`, `delete`: `() => false` (only the system writes, through the Local API)
  - Hidden from the admin navigation
- Fields:
  - `enquiryCollection`: `form-submissions` | `quote-requests`
  - `enquiryId`: number
  - unique index on (`enquiryCollection`, `enquiryId`): one row per enquiry
  - `status`: `pending` | `ready` | `failed` | `capped`
  - `category`: text, checked on write against the current service slugs plus `support` and `other`; anything else is stored as `other` *(builder-check call: no migration when services change)*
  - `urgency`: `normal` | `urgent`
  - `summary`: text, one line
  - `draft`: textarea, plain text
  - `requestId`: the id of the draft request currently expected

Access tests prove that a customer, including the owner of the quote request, can't read `enquiry-drafts`, and that the admin can.

### Callback endpoint `POST /api/enquiry-drafts`

- Auth: `Authorization: Bearer <N8N_CALLBACK_SECRET>`, compared in constant time. Without it, return 401 and change nothing.
- Body: checked with a strict zod schema with the same limits as the fields. `collection` must be `form-submissions` or `quote-requests`.
- It updates only the matching `enquiry-drafts` row, and only when `draftRequestId` equals the stored `requestId`. Otherwise it returns 409. This drops stale drafts after "Draft again" and makes repeats harmless.
- It writes with the Local API as the system. It never touches the enquiry itself.
- Caddy (deploy repo) blocks the endpoint from the public internet. n8n reaches the app on the internal network.

### Admin UI

- A `ui` field on both enquiry collections, labelled "AI draft (only you see this)", loads that enquiry's `enquiry-drafts` row and shows the category, urgency, summary and draft.
- **"Use draft"** copies the draft into the reply field.
  - Contact: plain text to Lexical paragraphs, reusing how `reply-templates.tsx` inserts templates.
  - Quote: sets the `reply` textarea.
  - The admin still saves and sends as today.
- **"Draft again"** calls an admin-only endpoint that sets a new `requestId`, sets `pending` and posts to n8n again. It's available only until the first reply goes out (contact `status` is `new`; quote has no `repliedAt`), and it counts against the daily cap. *(Builder-check call.)*
- The box shows "Draft in progress…" or "Draft failed — reply by hand or try again".

### Failure scenarios

The rule for every case: **enquiries and quote requests are saved, listed and answered in the admin exactly as today, whatever n8n does.** The draft is an extra. Its failure shows as a message in the AI box, never as an error on the enquiry. (Owner requirement, 2026-12-19.)

| # | What fails | What the customer sees | What the admin sees | How it's handled |
|---|---|---|---|---|
| 1 | Feature off (`N8N_ENQUIRY_WEBHOOK_URL` unset) | Normal "sent" | No AI box | Nothing is called |
| 2 | n8n down, refuses or times out (5 s) | Normal "sent" (the call runs after the response) | "Draft failed: assistant not reachable. Try again" | The row is marked `failed` right away |
| 3 | n8n accepts but never calls back (crash, Gemini hang, app restart) | Normal | After 10 minutes `pending` counts as stalled: "No draft arrived. Try again" | Worked out when the box loads; no background job |
| 4 | Gemini errors, refuses or returns invalid JSON | Normal | "Draft failed. Try again" | The n8n error branch posts `failed` |
| 5 | The callback to the app fails (app restarting) | Normal | Stalled after 10 min (case 3) | The n8n HTTP node retries 3× with backoff |
| 6 | A repeated or late callback (retry, old "Draft again" run) | — | The latest draft only | Accepted only while `pending` and the `requestId` matches; otherwise 409 and n8n stops |
| 7 | The daily cap is reached | Normal | "Daily draft limit reached. Reply by hand or try tomorrow" | Row `capped`; n8n isn't called |
| 8 | The notification email fails | — | The draft is still in the admin | The n8n email node continues on error |
| 9 | The enquiry is deleted before the callback | — | — | Its draft row is deleted with it (afterDelete hook); a late callback gets 404 |
| 10 | Creating the draft row fails (database blip) | Normal | No AI box, plus "Draft again" | Logged as a warning; the enquiry is unaffected |
| 11 | The AI writes something wrong or injected | — | A draft to read | A human always reviews it; it's plain text only; it's never sent automatically |

### Security

- **Two separate secrets of at least 32 characters:** `N8N_WEBHOOK_SECRET` (app → n8n) and `N8N_CALLBACK_SECRET` (n8n → app). If either is missing or short, the feature stays off and a warning is logged, as with `GUIDE_DRAFT_TOKEN`. The callback compares them in constant time, reusing the guide-draft helper.
- **The callback can do one thing only:** fill in the draft for the pending request it was given. It can't read any enquiry, can't change an enquiry or a reply, and can't create rows. Leaking it at worst lets someone write a fake draft, which the admin still reads before anything is sent.
- **Network:** n8n has no public port. The editor is reachable only through Tailscale. Caddy blocks `/api/enquiry-drafts` from the internet (deploy repo), and the app reaches n8n only at the URL in its environment, never at one taken from a request.
- **Input checks:** the callback body is capped at 32 KB and checked with a strict zod schema whose limits match the fields: the draft ≤ 5,000 characters, the summary ≤ 200, and the category from the allowed list or else `other`.
- **Prompt injection:** the enquiry text is untrusted. The model gets no tools and no data beyond that one enquiry. Its output goes only into an admin-only plain-text draft, inserted into the reply as plain text nodes and never as HTML. Nothing is sent without the admin.
- **Personal data:** no name, email, company, customer ID or IP is sent, and emails and phone numbers in the text are masked. n8n is set to keep no successful execution data and to delete error executions after 7 days (`EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`, `EXECUTIONS_DATA_PRUNE=true`, `EXECUTIONS_DATA_MAX_AGE=168`). The app logs ids, never enquiry text.
- **Costs and abuse:** the forms keep their existing rate limits. The daily cap bounds Gemini spending even if the forms are flooded. "Draft again" is admin-only (`isAdmin` plus the same-origin check `customerRequest()` used by `form-reply.ts`).
- **Access:** `enquiry-drafts` can be read only by the admin and written only by the system. Customers' access to their own quote requests is unchanged.
- **n8n itself:** pin the image to an exact stable version and update it deliberately. Use no community nodes. Give the owner account a strong password and two-factor authentication. Back up `N8N_ENCRYPTION_KEY` offline.

### Prompt rules (inside the n8n workflow)

- Reply in the enquiry's language (`de` uses formal "Sie"). Sign as Rheino.
- Never state prices, dates, availability or guarantees. Point to `/preise` (`/en/pricing`) or offer a call instead.
- If the request is unclear, ask at most three questions.
- Output only the JSON schema above. If it fails to parse, report `failed`.

### Environment

| Variable | Where | Purpose |
|---|---|---|
| `N8N_ENQUIRY_WEBHOOK_URL` | app | e.g. `http://n8n:5678/webhook/enquiry` |
| `N8N_WEBHOOK_SECRET` | app + n8n | The app proves itself to n8n |
| `N8N_CALLBACK_SECRET` | app + n8n | n8n proves itself to the app (a different secret) |
| `ENQUIRY_DRAFT_DAILY_LIMIT` | app | Default 50 |
| `GEMINI_API_KEY`, Brevo SMTP | n8n credentials | Stored encrypted in n8n |
| `N8N_ENCRYPTION_KEY` | n8n | Must be backed up |

## Hosting

- **Local dev:** add an `n8n` service to `docker-compose.yml`.
  - Pin an exact stable image version.
  - Bind it to `127.0.0.1:5678`.
  - Use the existing Postgres container with a separate `n8n` database and user.
  - Because the app runs on the host in dev, the callback URL is `http://host.docker.internal:3000`.
- **Production (deploy repo, listed here, done there):**
  - Add an `n8n` container with no public port and a memory limit (~768 MB).
  - Give it its own database and user on the shared PostgreSQL.
  - Make the editor reachable only through Tailscale.
  - Add the n8n database to the nightly backup and keep `N8N_ENCRYPTION_KEY` offline.
  - Add 2 GB of swap.
- **Workflow file:** `n8n/workflows/enquiry-assistant.json`, exported without credentials. Import it with the n8n CLI or the editor.

## Also to update

- `PLAN.md`:
  - Stack row for n8n.
  - The "no background workers" line: n8n is an allowed side service, and the app itself still runs no workers.
  - The running-cost table (no server change; Gemini costs a few cents).
  - The roadmap.
- `README.md`: the env vars and how to run n8n locally.
- Privacy policy (content in Payload): enquiry text is processed by Google Gemini to prepare replies. This is the owner's legal text. Provide a draft sentence only.

## Tests

- Integration:
  - The callback rejects a missing or wrong secret, an unknown collection or id, and a stale `draftRequestId`. It accepts the current one and changes neither the enquiry nor its `updatedAt`.
  - A customer, including the quote request's owner, can't read `enquiry-drafts`. The admin can, and can't write to it.
  - Creating an enquiry with the URL unset sends nothing.
  - With the URL set and n8n unreachable, the create still succeeds.
  - The daily cap holds.
- Unit: the request payload never contains the name, email or company, and emails and phone numbers in the free text are replaced.
- E2E (optional): the admin sees the AI box and "Use draft" fills the reply.

## Left to the builder

- The file layout under `src/lib/enquiry-assistant/`, and whether the endpoints are Payload collection endpoints or Next route handlers. Follow the existing pattern in `form-reply.ts`.
- The exact n8n nodes: Webhook, Google Gemini (or HTTP Request to the Gemini API), Code for JSON checks, HTTP Request, and Send Email.
- The exact prompt wording within the rules above.
- How the local `n8n` database is created on an existing Postgres volume: a documented one-time command.
