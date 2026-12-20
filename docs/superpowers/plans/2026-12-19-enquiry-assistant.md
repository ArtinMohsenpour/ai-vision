# Enquiry Assistant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After a contact enquiry or quote request is saved, n8n writes an admin-only AI reply draft. The admin can insert that draft into the reply. Enquiries keep working exactly as today when n8n fails.

**Architecture:**

- A server-side trigger runs after the enquiry is committed (`next/server` `after()`, through `deferAfterCommit`). It creates a row in a new admin-only `enquiry-drafts` collection and posts a minimal, masked payload to an internal n8n webhook.
- n8n calls Gemini and posts the result to a secret-checked callback endpoint. That endpoint can only fill in the pending draft row.
- An admin `ui` field shows the draft, works out failure and stall states, and offers "Draft again" and "Use draft".

**Tech Stack:** Next.js 16.4.6, Payload 3.93.0, PostgreSQL 18, zod 4, Vitest, n8n (Docker, local dev only in this repo).

**Spec:** `docs/superpowers/specs/2026-12-19-enquiry-assistant-design.md`

## Global Constraints

- Do not commit. The owner commits.
- Schema change: run `pnpm payload migrate:create enquiry_drafts`, review it, then `pnpm payload migrate` and `pnpm generate:types`. Run `pnpm generate:importmap` after adding admin components.
- Never send the name, email, company, customer ID or IP to n8n. Mask emails and phone numbers in free text as `[email]` and `[phone]`.
- Secrets are at least 32 characters. If one is missing or short, the feature is off and a warning is logged.
- The trigger never throws into, delays or rolls back the enquiry save.
- Callback body ≤ 32 KB. Draft ≤ 5,000 characters. Summary ≤ 200. Category is a published service slug, `support` or `other`; anything else becomes `other`.
- `pending` for more than 10 minutes counts as stalled.
- Daily cap: `ENQUIRY_DRAFT_DAILY_LIMIT`, default 50, one shared bucket `enquiry-draft` per 86,400 s.
- The app's n8n webhook timeout is 5 s.
- Logs contain ids only, never enquiry text.

## Review Focus

1. **The same enquiry triggered twice** (for example "Draft again" clicked twice quickly): the second click must replace the `requestId`, so the first run's callback gets 409 and isn't stored. *Test in Task 3.*
2. **A callback for a row that is already `ready`, `failed` or `capped`:** return 409 and leave the row unchanged. *Test in Task 3.*
3. **A quote request's owner listing `enquiry-drafts` through REST or the Local API with `overrideAccess: false`:** they get nothing. *Test in Task 1.*
4. **A message that is only an email address or a phone number:** it is masked, and the payload is still valid. Phone numbers use the pattern `\+?\d[\d ()/.-]{6,}\d`, so dates like `2026-12-19` and short numbers are left alone. *Test in Task 2.*
5. **n8n answering slowly (more than 5 s) or with a 500:** the row becomes `failed` with reason `unreachable`, and the enquiry is untouched. *Test in Task 2.*

---

### Task 1: The `enquiry-drafts` collection, with delete cleanup

**Files:**
- Create: `src/collections/EnquiryDrafts.ts`
- Modify:
  - `src/payload.config.ts`: register after `FormSubmissions`
  - `src/collections/FormSubmissions.ts`, `src/collections/QuoteRequests.ts`: add an `afterDelete` hook
  - `src/lib/enquiry-assistant/types.ts`
- Create: migration `src/migrations/<timestamp>_enquiry_drafts.ts`
- Test: `tests/int/enquiry-drafts-access.int.spec.ts`

**Interfaces:**
- Produces:
  - `type EnquiryCollection = 'form-submissions' | 'quote-requests'`
  - `type DraftStatus = 'pending' | 'ready' | 'failed' | 'capped'`
  - `type DraftFailure = 'unreachable' | 'model' | 'stalled'`
  - `deleteEnquiryDraft(payload, collection: EnquiryCollection, id: number, req?): Promise<void>`, exported from `src/lib/enquiry-assistant/rows.ts`
- Collection fields:
  - `enquiryCollection` (select, required)
  - `enquiryId` (number, required)
  - `status` (select, required)
  - `failure` (select of `DraftFailure`, optional)
  - `requestId` (text, required, hidden)
  - `category`, `summary` (≤ 200), `draft` (textarea ≤ 5,000), `urgency` (`normal` | `urgent`)
  - compound unique index on (`enquiryCollection`, `enquiryId`)
- Access:
  - `read: isAdmin`
  - `create`, `update`, `delete`: `() => false`
  - `admin.hidden: true`, `timestamps: true`

- [ ] Write tests:
  - `admin can read drafts`
  - `customer who owns the quote request cannot read its draft (REST find and Local API overrideAccess:false → 0 docs / Forbidden)`
  - `admin cannot create or update drafts through the API`
  - `deleting a form submission deletes its draft`
  - `deleting a quote request deletes its draft`
- [ ] Run `pnpm test:int tests/int/enquiry-drafts-access.int.spec.ts`. Expected: FAIL (the collection is unknown).
- [ ] Implement the collection, the `afterDelete` hooks (which call `deleteEnquiryDraft` with `req` so they share the transaction) and the config registration.
- [ ] Run `pnpm payload migrate:create enquiry_drafts` and review it: one table, the unique index, the enum types. Then `pnpm payload migrate`, then `pnpm generate:types`.
- [ ] Run the tests. Expected: PASS.

### Task 2: Sending a draft request (trigger, masking, cap, failure)

**Files:**
- Create:
  - `src/lib/enquiry-assistant/config.ts`
  - `src/lib/enquiry-assistant/request-body.ts`
  - `src/lib/enquiry-assistant/request.ts`
- Modify:
  - `src/lib/website/contact-action.ts`: after `payload.create`, call `deferEnquiryDraft`
  - `src/lib/shop/quote-request.ts`: after `create`, call `deferEnquiryDraft`
  - `.env.example`
- Test:
  - `tests/int/enquiry-request.int.spec.ts`, with a local `node:http` server standing in for n8n
  - `tests/int/enquiry-request-body.int.spec.ts`

**Interfaces:**
- Produces:
  - `enquiryAssistantConfig(logger?): { webhookUrl: string; webhookSecret: string; callbackSecret: string; dailyLimit: number } | null`. It reads `N8N_ENQUIRY_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`, `N8N_CALLBACK_SECRET` and `ENQUIRY_DRAFT_DAILY_LIMIT`, and logs a warning once when it turns the feature off.
  - `maskContactDetails(text: string): string`
  - `buildDraftRequest(doc: FormSubmission | QuoteRequest, collection, requestId): DraftRequestBody`
    - `DraftRequestBody = { collection, id, requestId, locale, topic?, message?, serviceTitle?, description?, answers?: {question, answer}[] }`
  - `requestEnquiryDraft(payload, collection, id, opts?: { countAgainstCap?: boolean }): Promise<'off' | 'sent' | 'capped' | 'failed'>`
    - It upserts the row with a new `randomUUID()` `requestId` and status `pending`, takes the cap, then posts with header `X-Rheino-Secret: <webhookSecret>`, `AbortSignal.timeout(5000)`.
    - It treats a non-2xx response or a thrown error as `failed` / `unreachable`.
    - It never throws.
  - `deferEnquiryDraft(payload, collection, id): Promise<void>`, which goes through `deferAfterCommit`.

- [ ] Write the body tests:
  - `contact body has no name/email/company keys`
  - `quote body has serviceTitle, description, answers and no customer`
  - `masks a@b.de and +49 221 1234567 and (0221) 123 45 67`
  - `leaves 2026-12-19 and 'call 5 times' unchanged`
- [ ] Write the request tests:
  - `off when URL unset: no row, no call`
  - `off when a secret is shorter than 32`
  - `sent: row pending, n8n received the secret header and masked body`
  - `n8n 500 → failed/unreachable, enquiry unchanged`
  - `n8n slower than 5 s → failed/unreachable` (lower the timeout for the test through an exported test-only constant)
  - `cap reached → capped and no call`
  - `submitEnquiry still returns sent when n8n is down`
  - `createQuoteRequest still sends the owner email when n8n is down`
- [ ] Run them. Expected: FAIL.
- [ ] Implement them.
- [ ] Run them. Expected: PASS. Then rerun `tests/int/quote-request.int.spec.ts`, which must still pass.

### Task 3: The callback and "Draft again" endpoints

**Files:**
- Create:
  - `src/lib/http/bearer.ts`: move `bearerMatches` and `readBody(req, maxBytes)` out of `src/endpoints/guide-draft.ts`, and import them back there
  - `src/lib/enquiry-assistant/callback-input.ts`
  - `src/endpoints/enquiry-drafts.ts`
- Modify: `src/collections/EnquiryDrafts.ts` (`endpoints`)
- Test: `tests/int/enquiry-callback.int.spec.ts` (through `handleEndpoints`, as in `guide-draft.int.spec.ts`)

**Interfaces:**
- Consumes: `enquiryAssistantConfig`, `requestEnquiryDraft`, `bearerMatches`, `readBody`
- Produces:
  - `POST /api/enquiry-drafts/callback`, with a strict zod body:
    - `{ collection, id, requestId, status: 'ready', category, urgency, summary, draft }`
    - or `{ collection, id, requestId, status: 'failed' }`
    - Responses in order: off → 404, bad bearer → 401, body > 32 KB → 413, invalid → 400, no row → 404, row not `pending` or `requestId` mismatch → 409, otherwise 200
    - An unknown category is stored as `other`. Failed sets `failure: 'model'`. It writes with `overrideAccess: true`, and only to the draft row.
  - `POST /api/enquiry-drafts/retry/:collection/:id`:
    - `isAdmin` and `customerRequest()`, else 403
    - Refused with 409 once the enquiry has been answered (form-submission `status !== 'new'`, or quote `repliedAt` set)
    - Otherwise `requestEnquiryDraft(..., { countAgainstCap: true })` and return `{ status }`

- [ ] Write tests:
  - `401 without/with wrong bearer`
  - `404 when feature off`
  - `400 on extra key`
  - `413 over 32 KB`
  - `stores ready draft and leaves the enquiry's updatedAt unchanged`
  - `409 on stale requestId`
  - `409 when row already ready`
  - `unknown category stored as other`
  - `failed callback sets failure model`
  - `retry: 403 for customer, 409 after reply, new requestId for admin`
  - `guide-draft tests still pass`
- [ ] Run them. Expected: FAIL.
- [ ] Implement them.
- [ ] Run these tests and `tests/int/guide-draft.int.spec.ts`. Expected: PASS.

### Task 4: The admin draft box and "Use draft"

**Files:**
- Create:
  - `src/components/admin/enquiry-draft.tsx`: a `ui` field with the label "AI draft (only you see this)"
  - `src/components/admin/use-enquiry-draft.ts`
- Modify:
  - `src/collections/FormSubmissions.ts`, `src/collections/QuoteRequests.ts`: add the `ui` field above "Your reply", with `clientProps: { collection }`
  - `src/components/admin/reply-templates.tsx`: an "Insert AI draft" button that appears only when a ready draft exists. It confirms before replacing, then inserts paragraphs, split on blank lines, as text nodes.
  - `src/app/(payload)/admin/importMap.js` (generated)
- Test: `tests/e2e/enquiry-draft.e2e.spec.ts`. Seed a ready draft row through the Local API, open the submission in the admin, click "Insert AI draft", and expect the reply editor to contain the draft text.

**Interfaces:**
- Consumes: REST `GET /api/enquiry-drafts?where[enquiryCollection][equals]=…&where[enquiryId][equals]=…&limit=1`, and `POST /retry/...`
- Produces: `useEnquiryDraft(collection, id): { draft?: EnquiryDraft; state: 'loading' | 'none' | 'pending' | 'stalled' | 'ready' | 'failed' | 'capped'; retry(): Promise<void> }`. A row counts as stalled when it is `pending` and `updatedAt` is more than 10 minutes old.

Messages, as exact copy:

| State | Text |
|---|---|
| pending | "Writing a draft…" |
| stalled | "No draft arrived. Try again." |
| failed, unreachable | "Draft failed: the assistant isn't reachable. Try again." |
| failed, model | "Draft failed. Try again." |
| capped | "Daily draft limit reached. Reply by hand or try tomorrow." |
| none | "No draft for this enquiry." |

- The box shows "Draft again" only while the enquiry is unanswered.
- For quote requests, "Use draft" sets the `reply` field through `useField`, after a confirm if `reply` isn't empty.
- [ ] Write the e2e test.
- [ ] Run `pnpm test:e2e tests/e2e/enquiry-draft.e2e.spec.ts`. Expected: FAIL.
- [ ] Implement it, then run `pnpm generate:importmap`.
- [ ] Run the test. Expected: PASS. Check by hand at phone width (owner preference).

### Task 5: Local n8n, the workflow file and the docs

**Files:**
- Modify: `docker-compose.yml`
  - Add an `n8n` service with an exact stable image version, bound to `127.0.0.1:5678`, using the existing Postgres with database and user `n8n`.
  - Environment: `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`, `EXECUTIONS_DATA_PRUNE=true`, `EXECUTIONS_DATA_MAX_AGE=168`, `N8N_DIAGNOSTICS_ENABLED=false`, `N8N_ENCRYPTION_KEY`, `RHEINO_CALLBACK_URL`, `RHEINO_WEBHOOK_SECRET`, `RHEINO_CALLBACK_SECRET`, `ENQUIRY_NOTIFY_EMAIL`, `RHEINO_ADMIN_URL`.
  - `extra_hosts: host.docker.internal:host-gateway`.
- Create: `n8n/workflows/enquiry-assistant.json`, with no credentials inside. The flow:
  1. Webhook (POST `enquiry`, header check against `$env.RHEINO_WEBHOOK_SECRET`, respond immediately)
  2. Gemini (HTTP Request to `generativelanguage.googleapis.com`, Query Auth credential `key`, JSON response schema)
  3. Code (parse and validate)
  4. HTTP callback with 3 retries
  5. Send Email (continue on fail)
  6. An error branch that posts `failed`
- Prompt rules: exactly as in the spec's "Prompt rules".
- Modify:
  - `README.md`: an "Enquiry assistant (n8n)" section covering setup, the one-time `CREATE DATABASE n8n` command, workflow import, credentials and env vars
  - `PLAN.md`: the stack row, the "no background workers" note, costs, the roadmap
  - `.env.example`
- [ ] Run `docker compose config`. Expected: valid.
- [ ] Run `docker compose up -d n8n`, import the workflow, and send one contact form locally. Expected: a draft appears in the admin. Skip this check if no Gemini key is set locally, and say so.

### Task 6: Full check

- [ ] Run `pnpm typecheck`, `pnpm lint`, `pnpm test:int` and `pnpm build`. Expected: all pass. Report any failure with its output.
