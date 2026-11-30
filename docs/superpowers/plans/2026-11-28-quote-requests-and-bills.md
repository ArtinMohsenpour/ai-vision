# Quote requests and bills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Customers can request a quote from every service's order page; the owner answers in the admin and creates bills (payment requests) with hourly or fixed lines; customers see and pay their bills through Stripe hosted Checkout in a new account section.

**Architecture:** Two new Payload collections, `quote-requests` and `bills`, next to `orders` (orders and their tested checkout stay as they are). Pure money logic for bills lives in `src/lib/shop/bill-pricing.ts` and reuses `vatFor` and `paymentState`. Bills get their own server action and Checkout Session through the existing `StripeGateway`; the existing webhook dispatches on `metadata.billId`, sharing one payment-settling function and the `stripe-events` table with orders.

**Tech Stack:** Next.js 16 (App Router, server actions), Payload 3.93 (Postgres, Local API), Stripe (hosted Checkout, test mode), next-intl, Vitest (`pnpm test:int`), Playwright (`pnpm test:e2e`).

**Spec:** `docs/superpowers/specs/2026-11-28-quote-requests-and-bills-design.md` (read it first; this plan does not repeat its tables).

## Global Constraints

- **No commits.** The owner commits. Where the skill would commit, run the task's checks instead.
- Before any Payload change, read `.claude/skills/payload/SKILL.md` and the relevant `reference/*.md` (ACCESS-CONTROL, HOOKS, FIELDS, QUERIES).
- Schema change steps: `pnpm payload migrate:create <name>` → review the SQL → `pnpm payload migrate` → `pnpm generate:types`. Never edit an applied migration. Never hand-edit `src/payload-types.ts` or `importMap.js`; run `pnpm generate:importmap` after adding admin components.
- Money: integer cents. Prices and totals only from Payload, read on the server.
- Local API for a customer: `user` + `overrideAccess: false`. System writes: `overrideAccess: true, context: { shopSystem: true }`.
- Website wording for a bill: **Zahlungsanforderung / Payment request**; account section **Zahlungen / Payments**; requests section **Anfragen / Requests**; switch buttons **Paket wählen / Choose a package** and **Angebot anfragen / Request a quote**. Never call the bill "Rechnung" or "invoice" on the website (the optional `invoiceNumber` is shown as "Rechnung Nr. … / Invoice no. …", the real invoice from the invoicing tool).
- Numbers: requests `A-<year>-<id padded to 4>`, bills `Z-<year>-<id padded to 4>`.
- Limits: description 20–5,000 characters; bill lines 1–50; hours > 0, ≤ 1,000, at most 2 decimals; bill total 50–10,000,000 cents when sent; bill title ≤ 120, bill description ≤ 2,000, line title ≤ 120, line description ≤ 500.
- Rounding: line total `Math.round(hours * hourlyRate)`; VAT per line with `vatFor()` (half up).
- Draft text of the quote form: `localStorage`, 7 days, never in the URL.
- UI strings in `messages/de.json` and `messages/en.json` (German first, existing tone). Color tokens from `src/app/(frontend)/globals.css` only.
- Links: next-intl `Link` from `@/i18n/navigation` or `localizedPath()`.
- Admin must work at 390 px width.
- Before finishing: `pnpm typecheck`, `pnpm lint`, `pnpm test:int`, the relevant `pnpm test:e2e`, `pnpm build`.

## Review Focus

1. **A customer reaching a draft bill through a side door** (REST `/api/bills/<id>`, `/api/quote-requests/<id>?depth=1` join, `/api/bills/<id>/versions`, `/api/customers/me`): must never return a draft or another customer's data. Test owner: Task 2.
2. **A bank transfer recorded while a Stripe session for the full amount is open**: paying must not charge more than the balance due. Test owner: Task 6 (`expires the open session when the balance changed`).
3. **Double click on "Pay"**: one open Stripe session per bill (the second call reuses it), never two live sessions for the same amount. Test owner: Task 6 (`reuses the open session`).
4. **The owner cancels a bill while the customer is on Stripe's page**: the open session is expired; a payment that still arrives is recorded and logged, not lost. Test owners: Task 3 (cancel expires sessions), Task 7 (`records a payment on a cancelled bill`).
5. **A service's questions change between page load and sending** (question added, answer removed): the request is refused with "please check your answers", never stored with a stale answer. Test owner: Task 4.

---

## File Structure

| File | Responsibility |
| --- | --- |
| `src/lib/shop/bill-pricing.ts` (new) | Pure: line totals, bill totals, Stripe lines for a bill |
| `src/lib/shop/numbering.ts` (new) | `documentNumber(prefix, createdAt, id)`, shared by orders, requests and bills |
| `src/access/customer-records.ts` (new) | `ownCustomerRecords()` read access for customer-owned collections |
| `src/collections/QuoteRequests.ts` (new) | Collection config, reply hook, numbering |
| `src/collections/Bills.ts` (new) | Collection config; hooks call `src/lib/shop/bill-lifecycle.ts` |
| `src/lib/shop/bill-lifecycle.ts` (new) | `beforeValidate`/`beforeChange`/`afterChange`/`beforeDelete` logic for bills |
| `src/components/admin/bill-line-label.tsx` (new) | Array row label "title · line total" |
| `src/lib/shop/quote-request.ts` (new) | `createQuoteRequest()` (validation, snapshot, owner email) |
| `src/lib/shop/quote-actions.ts` (new) | `'use server'` `sendQuoteRequest()` |
| `src/lib/shop/quote-page.ts` (new) | `quotePageData()` display data |
| `src/lib/shop/quote-draft.ts` (new) | `localStorage` draft of the description |
| `src/components/shop/order-switch.tsx` (new) | The two-button switch |
| `src/components/shop/quote-form.tsx` (new) | Quote form (client) |
| `src/app/(frontend)/[locale]/services/[slug]/quote/page.tsx` (new) | Quote route |
| `src/lib/shop/settle-payment.ts` (new) | Shared: apply a Checkout Session event to one payment entry |
| `src/lib/shop/bill-checkout.ts` (new) | `createBillCheckout()` |
| `src/lib/shop/bill-webhook.ts` (new) | Bill branch of the webhook |
| `src/lib/shop/bill-email.ts` (new) | Bill payment emails, quote request owner email |
| `src/lib/shop/bill-visibility.ts` (new) | Display status, payable, awaiting Stripe |
| `src/components/account/portal-requests.tsx`, `portal-request.tsx`, `portal-bills.tsx`, `portal-bill.tsx`, `pay-bill.tsx` (new) | Account pages |
| `src/app/(frontend)/[locale]/account/{requests,payments}/page.tsx` and `[id]/page.tsx` (new) | Account routes |
| Modified | `src/payload.config.ts`, `src/collections/Orders.ts` (numbering helper), `src/collections/Customers.ts` (delete rules), `src/fields/ordering.ts`, `src/lib/shop/config.ts`, `pricing.ts`, `payment-state.ts`, `types.ts`, `stripe.ts`, `webhook.ts`, `actions.ts`, `labels.ts`, `checkout-state.ts`, `src/lib/pages.ts`, `src/lib/customer-auth/rate-limit.ts`, `src/components/shop/order-configurator.tsx`, `order-questions.tsx`, `pricing-table.tsx`, `src/components/site/offer.tsx`, `service-cards.tsx`, `src/lib/website/structured-data.ts`, `src/app/(frontend)/[locale]/services/[slug]/order/page.tsx`, `src/components/account/portal-shell.tsx`, `portal-icons.tsx`, `messages/*.json`, `docs/shop.md`, `PLAN.md` |

---

### Task 1: Bill money logic (pure)

**Files:**
- Create: `src/lib/shop/bill-pricing.ts`, `src/lib/shop/numbering.ts`
- Modify: `src/lib/shop/payment-state.ts` (accept entries without `kind`), `src/lib/shop/labels.ts`, `src/collections/Orders.ts` (use `documentNumber`)
- Test: `tests/int/bill-pricing.int.spec.ts`

**Interfaces:**
- Produces:
  - `type BillLineInput = { title: string; pricing: 'hourly' | 'fixed'; hours?: number | null; hourlyRate?: number | null; amount?: number | null }`
  - `lineTotal(line: BillLineInput): number` — `Math.round(hours * hourlyRate)` or `amount`; throws `BillLineError` (exported class) for missing/invalid values (hours ≤ 0, > 1000, more than 2 decimals; rate/amount not a positive integer).
  - `billTotals(lines: BillLineInput[], vatRate: VatRate): { lineTotals: number[]; subtotal: number; vat: number; total: number }` — VAT is `sum(vatFor(lineTotal, vatRate))`.
  - `billVatRate(vatMode: 'shop' | 'reverse_charge', shopRate: VatRate): VatRate`
  - `billCharge(bill: { number: string; lines: (BillLineInput & { lineTotal: number })[]; vatRate: VatRate; vat: number; total: number; amountPaid: number; balanceDue: number }, labels: BillLabels): { name: string; amount: number }[]` — nothing paid: one line per bill line (hourly name `"<title> · <hours> h × <rate>"`, fixed name `<title>`) plus a VAT line when `vat > 0`; partly paid: one line `"<remainingLabel> · <number>"` with `balanceDue`.
  - `billLabels(locale: 'de' | 'en', vatRate: VatRate): BillLabels` in `labels.ts`: `{ vatLabel, remainingLabel ('Restbetrag' / 'Remaining amount'), formatHours(hours): string, formatRate(cents): string }` (German `3,5 h`, `80,00 €`; English `3.5 h`, `€80.00`).
  - `documentNumber(prefix: 'R' | 'A' | 'Z', createdAt: string, id: number): string` → `R-2026-0042`.
  - `paymentState(total, payments: readonly Pick<PaymentEntry, 'status' | 'amount' | 'refunded'>[], manual)` (signature widened only).

- [ ] **Step 1: Write the failing tests** (`tests/int/bill-pricing.int.spec.ts`, no database):
  - `lineTotal({ pricing: 'hourly', hours: 3.5, hourlyRate: 8000 })` → `28000`
  - `lineTotal({ pricing: 'hourly', hours: 1.25, hourlyRate: 3333 })` → `4166`
  - `lineTotal({ pricing: 'fixed', amount: 200000 })` → `200000`
  - `lineTotal` throws `BillLineError` for hours `0`, `1000.5`, `1.234`, a missing rate, and a fixed line without amount.
  - `billTotals([3.5 h × 8000, fixed 1001], 19)` → `{ lineTotals: [28000, 1001], subtotal: 29001, vat: 5510, total: 34511 }` (5320 + 190)
  - `billTotals(..., 0)` → `vat: 0`, `total === subtotal`
  - `billVatRate('reverse_charge', 19)` → `0`; `billVatRate('shop', 19)` → `19`
  - `billCharge` with nothing paid and VAT 19 → lines' amounts sum to `total`, last line named `USt. 19 %` (de); the hourly line is named `Wartung · 3,5 h × 80,00 €` (de) and `Maintenance · 3.5 h × €80.00` (en).
  - `billCharge` with `amountPaid: 10000, balanceDue: 24511` → exactly `[{ name: 'Remaining amount · Z-2026-0007', amount: 24511 }]` (en).
  - `documentNumber('Z', '2026-11-28T10:00:00.000Z', 7)` → `'Z-2026-0007'`.
- [ ] **Step 2: Run** `pnpm vitest run tests/int/bill-pricing.int.spec.ts` — expected: FAIL (module not found).
- [ ] **Step 3: Implement** the functions above. Replace the inline number in `Orders.ts` `afterChange` with `documentNumber('R', doc.createdAt, doc.id)`.
- [ ] **Step 4: Run** `pnpm vitest run tests/int/bill-pricing.int.spec.ts tests/int/shop-orders.int.spec.ts` — expected: PASS (orders still get `R-<year>-<0000>`).
- [ ] **Step 5: Check** `pnpm typecheck` — expected: no errors.

---

### Task 2: Collections, access and migration

**Files:**
- Create: `src/access/customer-records.ts`, `src/collections/QuoteRequests.ts`, `src/collections/Bills.ts` (fields and access only; hooks in Task 3 except numbering), `src/components/admin/bill-line-label.tsx`
- Modify: `src/payload.config.ts` (add both after `Orders`), `src/collections/Customers.ts`
- Generated: `src/migrations/<timestamp>_quote_requests_and_bills.{ts,json}`, `src/migrations/index.ts`, `src/payload-types.ts`, `src/app/(payload)/admin/importMap.js`
- Test: `tests/int/quote-requests-bills-access.int.spec.ts`

**Interfaces:**
- Consumes: `documentNumber` (Task 1), `moneyField` (`src/fields/money.ts`), `hasGrantedCustomerSession`, `isAdmin`, `isAdminField`.
- Produces:
  - `ownCustomerRecords(where?: Where): Access` — admin `true`; verified, not suspended customer with granted session → `{ and: [{ customer: { equals: user.id } }, ...(where ? [where] : [])] }`; else `false`.
  - Collection slugs `quote-requests` and `bills` with the fields of spec §3 and §4 (exact names: `number, status, customer, service, serviceTitle, serviceSlug, locale, answers[questionId, question, answerId, answer], description, reply, repliedAt, bills (join on bills.quoteRequest), adminNotes` and `number, status, paymentStatus, customer, quoteRequest, title, description, lines[title, description, workDate, pricing, hours, hourlyRate, amount, lineTotal], vatMode, subtotal, vatRate, vat, total, invoiceNumber, sentAt, cancelledAt, locale, amountPaid, balanceDue, amountRefunded, payments[status, amount, refunded, checkoutSessionId, checkoutUrl, expiresAt, paymentIntentId, paidAt], manualPayments[amount, method, date, note], billing{…same as orders}, termsAcceptedAt, stripeLinks (ui), adminNotes`).
  - Types `QuoteRequest`, `Bill` in `payload-types.ts`.

- [ ] **Step 1: Write the failing access tests** (pattern of `tests/int/shop-orders.int.spec.ts`: customers A and B, an admin, `asCustomer`/`asAdmin`, system creates):
  - `a customer reads only their own quote requests` (find as A returns A's only; `findByID` of B's request as A throws).
  - `a customer never sees draft bills` (A's draft: `findByID` as A throws; `find` as A excludes it; A's sent and cancelled bills are returned).
  - `a draft bill does not appear in the request's join for the customer` (A's request with a linked draft and a linked sent bill, `findByID({ collection: 'quote-requests', depth: 1, user: A, overrideAccess: false })` → `bills.docs` has only the sent bill's ID).
  - `customers cannot read bill versions` (`findVersions` as A throws or returns 0 docs).
  - `customers cannot create, update or delete requests or bills` (each operation as A with `overrideAccess: false` rejects).
  - `anonymous reads nothing` (`find` without `user`, `overrideAccess: false` → 0 docs for both).
  - `admin reads everything` (admin `find` sees A's draft bill).
  - `adminNotes is hidden from the customer` (A reads own sent bill → `adminNotes` undefined).
  - `a customer with a sent bill cannot be deleted` (bill created as system with `sentAt` set); `deleting a customer removes their quote requests and draft bills` (system create a request + draft bill for a throwaway customer, delete the customer, both gone).
  - Fixtures: create "sent" and "cancelled" bills as system with one fixed line (`amount: 1000`), `total: 1000` and `sentAt`, so Task 3's send rules still accept them later.
- [ ] **Step 2: Run** `pnpm vitest run tests/int/quote-requests-bills-access.int.spec.ts` — expected: FAIL (unknown collection).
- [ ] **Step 3: Implement** the access helper and both collection configs (admin group `ADMIN_GROUPS.shop`; list columns per spec; `QuoteRequests`: all customer-written fields `admin.readOnly`; `Bills`: `versions: { maxPerDoc: 25 }`, `access.readVersions: isAdmin`, `read: ownCustomerRecords({ status: { in: ['sent', 'cancelled'] } })`, create/update/delete `isAdmin`; the join field `bills` on requests has no field access of its own: Payload adds the bills read access to join queries, which hides drafts, and Step 1 tests that; `payments.status` options as on orders: `open, pending, paid, failed, expired`). `quoteRequest` relationship `filterOptions` → `{ customer: { equals: siblingData.customer } }` when a customer is set. `lines` array: `minRows: 1`, `maxRows: 50`, `admin.components.RowLabel: '/components/admin/bill-line-label'`; `hours`/`hourlyRate` shown when `pricing === 'hourly'`, `amount` when `fixed` (`admin.condition`); `lineTotal`, totals, `vatRate`, payments, billing, dates, `number` read-only. `vatMode` select `shop` · `reverse_charge`, default `shop`. Numbering `afterChange` like orders with `documentNumber('A' | 'Z', …)`. `Customers.beforeDelete`: refuse (APIError 400, "Customers with sent payment requests cannot be deleted. They must be kept for 8 years.") when `bills` with `sentAt` exists; otherwise delete their `quote-requests` and draft `bills` with `req`.
- [ ] **Step 4: Migrate:** `pnpm payload migrate:create quote_requests_and_bills`; review the SQL (new tables `quote_requests`, `quote_requests_answers`, `bills`, `bills_lines`, `bills_payments`, `bills_manual_payments`, `_bills_v*`, enums, indexes on `customer_id`, `quote_request_id`, `checkout_session_id`, `payment_intent_id`, `payload_locked_documents_rels` columns; no drops of existing tables); `pnpm payload migrate`; `pnpm generate:types`; `pnpm generate:importmap`.
- [ ] **Step 5: Run** `pnpm vitest run tests/int/quote-requests-bills-access.int.spec.ts tests/int/access.int.spec.ts` — expected: PASS.
- [ ] **Step 6: Check** `pnpm typecheck && pnpm lint`.

---

### Task 3: Bill lifecycle (compute, send, lock, cancel)

**Files:**
- Create: `src/lib/shop/bill-lifecycle.ts`
- Modify: `src/collections/Bills.ts` (wire hooks; field-level `access.update` on locked fields), `src/lib/shop/stripe.ts` (add `expireCheckoutSession`)
- Test: `tests/int/bill-lifecycle.int.spec.ts`

**Interfaces:**
- Consumes: `billTotals`, `billVatRate`, `lineTotal` (Task 1), `paymentState`, `readShopSettings`, `deferAfterCommit`, `stripeGateway`.
- Produces:
  - `StripeGateway.expireCheckoutSession(sessionId: string): Promise<void>` (Stripe `checkout.sessions.expire`; an already expired/complete session is not an error). Update the fake gateway in `tests/int/shop-checkout.int.spec.ts`.
  - `billBeforeValidate: CollectionBeforeValidateHook` — copies `customer` from the chosen `quoteRequest` when empty; error "The quote request belongs to another customer." when they differ.
  - `billBeforeChange: CollectionBeforeChangeHook` — per spec §4 "Lifecycle": restores system fields (`number, payments, billing, termsAcceptedAt, locale, sentAt, cancelledAt, subtotal, vatRate, vat, total, lines.*.lineTotal`) from `originalDoc` unless `context.shopSystem`; while draft recomputes totals (`vatRate = billVatRate(vatMode, shopSettings.vatRate)`); on `draft → sent` (a create with `status: 'sent'` counts as one; keep an existing `sentAt` from system writes) checks lines and total range, sets `sentAt`; when not draft restores `customer, quoteRequest, title, description, lines, vatMode`; refuses `sent → draft`, `draft → cancelled`, any change away from `cancelled`, cancelling with `amountPaid > 0` or a `pending` payment, and manual payments on a draft (all as `ValidationError`/`APIError` 400 with a plain message); derives `amountPaid, balanceDue, amountRefunded, paymentStatus` with `paymentState`; on `sent → cancelled` sets `cancelledAt` and `req.context.expireBillSessions = true`.
  - `billAfterChange: CollectionAfterChangeHook` — numbering; when `context.expireBillSessions`, after commit (`deferAfterCommit`) expires every `open` payment's session through `stripeGateway()` (log failures).
  - `billBeforeDelete: CollectionBeforeDeleteHook` — refuses when `sentAt` is set.
  - Field `access.update` on `customer, quoteRequest, title, description, lines, vatMode`: `({ doc }) => !doc || doc.status === 'draft'` (the admin then shows them read-only once sent).

- [ ] **Step 1: Write the failing tests** (admin `user` with `overrideAccess: false` unless noted):
  - `computes line totals, VAT and total on a draft` (shop VAT set to 19 in the test; 3.5 h × 8000 + fixed 1001 → `subtotal 29001, vat 5510, total 34511`; restore settings in `afterAll`).
  - `reverse charge bills carry no VAT` (`vatMode: 'reverse_charge'` → `vatRate 0, vat 0`).
  - `sending sets sentAt and freezes VAT` (send at 19 %, switch shop VAT to 0, update `invoiceNumber` → `vatRate` still 19, `total` unchanged).
  - `refuses to send an empty or too small bill` (no lines → rejects; total 49 cents → rejects).
  - `a sent bill keeps its lines and amounts` (update `title`, `lines`, `customer` as admin → unchanged; `invoiceNumber` and `adminNotes` change).
  - `refuses sent → draft, draft → cancelled and leaving cancelled`.
  - `cancels only while unpaid` (sent bill with a paid payment created as system → cancel rejects; unpaid → `cancelledAt` set).
  - `cancelling expires the open Stripe session` (inject a fake gateway via `vi.mock('@/lib/shop/stripe', …)`; open payment `cs_test_x` → `expireCheckoutSession` called with `cs_test_x`).
  - `a manual bank transfer settles the bill` (sent bill total 34511, manual payment 34511 → `paymentStatus 'paid', balanceDue 0`; partial 10000 → `'deposit_paid'`).
  - `the request's customer fills an empty customer` and `refuses a request of another customer`.
  - `a sent bill cannot be deleted; a draft can`.
- [ ] **Step 2: Run** `pnpm vitest run tests/int/bill-lifecycle.int.spec.ts` — expected: FAIL.
- [ ] **Step 3: Implement** `bill-lifecycle.ts`, the gateway method, and wire them in `Bills.ts`.
- [ ] **Step 4: Run** `pnpm vitest run tests/int/bill-lifecycle.int.spec.ts tests/int/quote-requests-bills-access.int.spec.ts tests/int/shop-checkout.int.spec.ts` — expected: PASS.
- [ ] **Step 5: Check** `pnpm typecheck && pnpm lint`. No schema change in this task (if `migrate:create` would produce changes, stop: a field was renamed).

---

### Task 4: Sending a quote request (server)

**Files:**
- Create: `src/lib/shop/quote-request.ts`, `src/lib/shop/quote-actions.ts`, `src/lib/shop/bill-email.ts` (owner email only here)
- Modify: `src/lib/shop/pricing.ts` (export `chooseAnswers`), `src/lib/shop/config.ts` (questions for quote mode), `src/fields/ordering.ts` (questions shown for `order` and `quote`), `src/lib/customer-auth/rate-limit.ts` (mode `'quote-request'`, limit `[5, 3600]`), `src/collections/QuoteRequests.ts` (reply hook)
- Test: `tests/int/quote-request.int.spec.ts`

**Interfaces:**
- Consumes: `orderingConfig`, `unansweredQuestions`, `parseAnswers`, `readShopSettings`, `deferAfterCommit`, `customerRequest`, `getCustomerSession`, `allowAuthRequest`.
- Produces:
  - `chooseAnswers(config: OrderingConfig, answers: Answers): ChosenAnswer[]` (now exported, unchanged).
  - `cleanDescription(value: unknown): string` — string only, `\r\n` → `\n`, removes control characters except `\n` and `\t`, trims.
  - `type QuoteRequestError = 'offerChanged' | 'descriptionLength' | 'unavailable'`
  - `createQuoteRequest(payload: Payload, input: { customer: Customer; locale: 'de' | 'en'; slug: string; answers: Answers; description: string }): Promise<{ id: number } | { error: QuoteRequestError }>` — loads the published service (`overrideAccess: false`, locale, `fallbackLocale: 'de'`), mode must be `order` or `quote` (else `offerChanged`), `chooseAnswers` + `unansweredQuestions` (any problem → `offerChanged`), description 20–5,000 after cleaning (else `descriptionLength`), creates as system with snapshot, then `deferAfterCommit(() => sendQuoteRequestEmail(payload, request))`.
  - `sendQuoteRequestEmail(payload: Payload, request: QuoteRequest): Promise<void>` to `orderNotificationEmail` (skip when unset): number, service, customer name and email, admin link `/admin/collections/quote-requests/<id>`.
  - `type QuoteRequestState = { error?: QuoteRequestError | 'rateLimited' }` and `'use server'` `sendQuoteRequest(locale: Locale, slug: string, state: QuoteRequestState, form: FormData): Promise<QuoteRequestState>` — fields `answers` (same format as the order page) and `description`; signed out → `redirect` to `/login?next=<quote path with answers>`; success → `redirect(localizedPath(locale, '/account/requests/<id>?sent=1'))`.
  - QuoteRequests `beforeChange`: when `reply` changes and is non-empty: set `repliedAt` (first time only) and move `new`/`in_review` to `answered` unless the incoming status is `declined`.

- [ ] **Step 1: Write the failing tests** (service created as system with two questions, published; customer A):
  - `stores a request with the answers and description in the page language` (en: snapshot `question`/`answer` texts in English, `serviceTitle`, `number` matches `/^A-\d{4}-\d{4}$/`, `status 'new'`, `customer` = A).
  - `works for quote-mode services and while online ordering is closed`.
  - `refuses services that are off` → `{ error: 'offerChanged' }`.
  - `refuses a missing, unknown or inactive answer` (three cases → `offerChanged`; nothing stored).
  - `refuses a description shorter than 20 or longer than 5000 characters` → `descriptionLength`.
  - `keeps line breaks and strips other control characters` (`'Line one\r\nLine two\u0007'` padded to 20+ → stored `'Line one\nLine two…'`).
  - `emails the owner` (local outbox as in `shop-webhook.int.spec.ts`; subject contains the number).
  - `a reply marks the request answered once` (admin update `reply` → `status 'answered'`, `repliedAt` set; second reply keeps the first `repliedAt`; reply with `status: 'declined'` stays declined).
- [ ] **Step 2: Run** `pnpm vitest run tests/int/quote-request.int.spec.ts` — expected: FAIL.
- [ ] **Step 3: Implement** the interfaces above. Add `'quote-request': [5, 3600]` to `limits` in `rate-limit.ts`.
- [ ] **Step 4: Run** `pnpm vitest run tests/int/quote-request.int.spec.ts tests/int/shop-config.int.spec.ts tests/int/shop-pricing.int.spec.ts` — expected: PASS (update `shop-config` expectations if they assert quote mode has no questions).
- [ ] **Step 5: Check** `pnpm typecheck && pnpm lint`.

---

### Task 5: Quote page, switch and links (website)

**Files:**
- Create: `src/lib/shop/quote-page.ts`, `src/lib/shop/quote-draft.ts`, `src/components/shop/order-switch.tsx`, `src/components/shop/quote-form.tsx`, `src/app/(frontend)/[locale]/services/[slug]/quote/page.tsx`
- Modify: `src/lib/pages.ts` (`quotePath`, `quoteSelectionPath`), `src/app/(frontend)/[locale]/services/[slug]/order/page.tsx` (redirect), `src/components/shop/order-configurator.tsx` (switch), `src/components/shop/order-questions.tsx` (`showPrices`), `src/components/shop/pricing-table.tsx`, `src/components/site/offer.tsx`, `src/components/site/service-cards.tsx`, `src/lib/website/structured-data.ts`, `messages/de.json`, `messages/en.json`
- Test: `tests/int/quote-draft.int.spec.ts`, `tests/e2e/quote-request.e2e.spec.ts`; update `tests/e2e/shop.e2e.spec.ts`, `content-items.e2e.spec.ts`, `services-overview.e2e.spec.ts` where they expect `/contact?service=` for quote links or a 404 for `/order`

**Interfaces:**
- Consumes: `sendQuoteRequest` (Task 4), `OrderQuestions`, `StepNumber`, `useCustomerStatus`, `answersParam`, `parseAnswers`, `readSavedAnswers`/`saveSelection` (answers survive sign-in like the order page).
- Produces:
  - `quotePath(slug: string): string` → `/services/<slug>/quote`; `quoteSelectionPath(slug: string, answers: Answers): string`.
  - `type QuotePageData = { slug: string; title: string; questions: OrderPageQuestion[]; canOrder: boolean }` and `quotePageData(service: Service, settings: { orderingEnabled: boolean }): QuotePageData | null` (null for mode `off`; question prices zeroed, recurring null).
  - `saveQuoteDraft(slug: string, text: string, now?: number): void`, `readQuoteDraft(slug: string, now?: number): string`, `clearQuoteDraft(slug: string): void` (key `rheino-quote:<slug>`, 7 days, try/catch around storage).
  - `OrderSwitch({ slug, current }: { slug: string; current: 'order' | 'quote' })` — two links, current one `aria-current="page"`; rendered only when `canOrder`.
  - `OrderQuestions` new prop `showPrices?: boolean` (default `true`).
  - `QuoteForm({ data, action }: { data: QuotePageData; action: (state: QuoteRequestState, form: FormData) => Promise<QuoteRequestState> })`.
- Behavior: order page `load()` → when `orderPageData` is null but `quotePageData` is not, `redirect(localizedPath(locale, quotePath(slug)))`. Quote form steps per spec §2 (skip step 1 without questions); "Send request" disabled while pending; on success the draft is cleared by the requests detail page (`?sent=1`) via a small client effect (`clearQuoteDraft(serviceSlug)`). All service-specific quote links → `quotePath(slug)`; structured data offer URL for quote services → `quotePath`.
- Copy (de / en): switch `Paket wählen` / `Choose a package`, `Angebot anfragen` / `Request a quote`; step 2 title `Beschreiben Sie Ihr Projekt` / `Describe your project`; button `Anfrage senden` / `Send request`; note `Keine Zahlung jetzt. Wir prüfen Ihre Anfrage und antworten in Ihrem Konto.` / `No payment now. We check your request and answer in your account.` Other strings in the existing tone.

- [ ] **Step 1: Write the failing unit test** `tests/int/quote-draft.int.spec.ts` (environment as `saved-selection.int.spec.ts`): saves and reads back; expires after 7 days (`now + 7 * 86_400_000 + 1` → `''`); `clearQuoteDraft` removes it; a throwing `localStorage` returns `''` without throwing.
- [ ] **Step 2: Write the failing e2e** `tests/e2e/quote-request.e2e.spec.ts` (use `shopFixture`, `websiteOrdering()`, `projectQuestions()`, a throwaway verified customer like `shop.e2e.spec.ts`):
  - `the order page shows both buttons and the quote form asks the questions without prices` (en): `/en/services/<slug>/order` has links "Choose a package" (`aria-current="page"`) and "Request a quote" → `/en/services/<slug>/quote`; quote page shows the question texts and no `€`.
  - `German quote form` on `/services/<slug>/quote`: heading and "Anfrage senden" visible.
  - `a quote-only service redirects to the quote form without the switch` (mode `quote`, no base package): `/en/services/<slug>/order` ends on `/en/services/<slug>/quote`; no "Choose a package" link; step 1 absent when the service has no questions.
  - `closed ordering redirects to the quote form` (`settings({ orderingEnabled: false })`).
  - `sign-in keeps the answers and the description, then the request is stored` : answer both questions, type 40+ characters, click "Sign in" in `[data-sign-in-step]`, log in, back on the quote page with the radio checked and the text restored, "Send request" → URL `/en/account/requests/<id>?sent=1`, thank-you text visible; Local API finds the request for that customer with both answers.
  - `pricing table and offer link to the quote form` (quote service card href `/en/services/<slug>/quote`).
- [ ] **Step 3: Run** `pnpm vitest run tests/int/quote-draft.int.spec.ts` and `pnpm test:e2e tests/e2e/quote-request.e2e.spec.ts` — expected: FAIL.
- [ ] **Step 4: Implement** the interfaces and pages; add the message keys in both files (new namespace `Quote` for the form; `Shop.choosePackage`).
- [ ] **Step 5: Run** the two commands again, then `pnpm test:e2e tests/e2e/shop.e2e.spec.ts tests/e2e/content-items.e2e.spec.ts tests/e2e/services-overview.e2e.spec.ts tests/e2e/service-page.e2e.spec.ts` after updating their quote-link and 404 expectations — expected: PASS. (The requests detail page arrives in Task 8; until then assert only the URL and the stored record, then extend the assertion in Task 8.)
- [ ] **Step 6: Check** `pnpm typecheck && pnpm lint`.

---

### Task 6: Paying a bill (server)

**Files:**
- Create: `src/lib/shop/bill-checkout.ts`
- Modify: `src/lib/shop/stripe.ts` (reference type), `src/lib/shop/checkout.ts` (pass the order reference), `src/lib/shop/actions.ts` (`payBill`), `src/lib/shop/types.ts`
- Test: `tests/int/bill-checkout.int.spec.ts`; keep `tests/int/shop-checkout.int.spec.ts` green

**Interfaces:**
- Consumes: `billCharge`, `billLabels` (Task 1), `StripeGateway` (+ `expireCheckoutSession`, Task 3), `stripeCustomerFor` (move from `checkout.ts` to an exported helper in the same file or `stripe-customer.ts`).
- Produces:
  - `CheckoutSessionInput.reference: { type: 'order'; id: number } | { type: 'bill'; id: number }` replacing `orderId`; `kind: PaymentKind | 'bill'`. Metadata: order `{ orderId, kind }` (unchanged values), bill `{ billId, kind: 'bill' }`; `client_reference_id`: order `String(id)` (unchanged), bill `bill-<id>`.
  - `createBillCheckout(deps: { payload: Payload; stripe: StripeGateway | null; now?: () => Date }, input: { customer: Customer; billId: number; locale: 'de' | 'en'; origin: string; termsAccepted: boolean }): Promise<CheckoutResult>` — order of checks: terms (`termsRequired`), bill exists and belongs to the customer (`notFound`), `status === 'sent'`, `balanceDue > 0`, no `pending` payment (`nothingDue`), Stripe configured (`unavailable`); reuse an open unexpired session whose `amount === balanceDue`; an open session with another amount is expired first; otherwise create a session (idempotency key `bill-<id>-<payments.length>`, success `/account/payments/<id>?checkout=return`, cancel `/account/payments/<id>`, 1 hour), store the payment entry (`open`), `termsAcceptedAt` and `locale` as system.
  - `'use server'` `payBill(locale: Locale, billId: number, state: CheckoutState, form: FormData): Promise<CheckoutState>` in `actions.ts` through the existing private `checkout()` path (generalize its `Request` union with `{ kind: 'bill'; billId: number; termsAccepted: boolean }`), terms from `form.get('terms') === 'accepted'`, login next `/account/payments/<id>`.

- [ ] **Step 1: Write the failing tests** (fake gateway like `shop-checkout.int.spec.ts`, recording calls):
  - `opens a session with one line per bill line and a VAT line` (sent bill at 19 %: lines' sum === `total`, metadata `{ billId, kind: 'bill' }`, success URL ends `/en/account/payments/<id>?checkout=return`, payment entry `open` stored, `termsAcceptedAt` set).
  - `requires the terms` → `termsRequired`.
  - `refuses another customer's bill` → `notFound`; `refuses draft, cancelled and paid bills` → `notFound` for draft (customer cannot see it) and `nothingDue` for the others.
  - `reuses the open session` (second call returns the same URL, gateway created one session).
  - `expires the open session when the balance changed` (record a manual payment of 10000 between calls → `expireCheckoutSession` called, the new session has one "Remaining amount" line with `balanceDue`).
  - `orders still open sessions with orderId metadata` (existing test file passes unchanged except the fake's input shape).
- [ ] **Step 2: Run** `pnpm vitest run tests/int/bill-checkout.int.spec.ts` — expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm vitest run tests/int/bill-checkout.int.spec.ts tests/int/shop-checkout.int.spec.ts` — expected: PASS.
- [ ] **Step 5: Check** `pnpm typecheck && pnpm lint`.

---

### Task 7: Webhook bill branch and payment emails

**Files:**
- Create: `src/lib/shop/settle-payment.ts`, `src/lib/shop/bill-webhook.ts`
- Modify: `src/lib/shop/webhook.ts`, `src/lib/shop/bill-email.ts`
- Test: `tests/int/bill-webhook.int.spec.ts`; `tests/int/shop-webhook.int.spec.ts` stays green

**Interfaces:**
- Consumes: `paymentState`, `authTransaction`, `deferAfterCommit`, `billingFrom` (export it from `webhook.ts` or move to `settle-payment.ts`).
- Produces:
  - `settlePayment<P extends { checkoutSessionId?: string | null; status: string; amount: number }>(payment: P, event: Stripe.Event, session: Stripe.Checkout.Session, now: string): { payment: P; confirmed: boolean }` — exactly today's `settle` rules from `applySessionEvent` (paid / pending / failed / expired, amount mismatch warning stays in the caller).
  - `applyBillSessionEvent(req: PayloadRequest, event: Stripe.Event): Promise<{ outcome: 'processed' | 'ignored'; confirmedBill: number | null }>` — bill by `metadata.billId`, session must be in `bill.payments`; logs a warning when the bill is `cancelled` or already paid but still records the payment.
  - `applyBillRefund(req, intent: string, refunded: number): Promise<boolean>` — true when a bill matched.
  - `handleStripeEvent` dispatch: `checkout.session.*` with `metadata.billId` → bill branch; `charge.refunded` → orders first, then bills. Confirmed bill → `sendBillPaymentEmails(payload, bill)` after commit.
  - `sendBillPaymentEmails(payload: Payload, bill: Bill): Promise<void>` — customer (in `bill.locale`) "Zahlung erhalten / Payment received" with number, title, lines, total, link `/account/payments/<id>`; owner (`orderNotificationEmail`) with admin link `/admin/collections/bills/<id>`.

- [ ] **Step 1: Write the failing tests** (copy the `deliver`, `sessionEvent`, outbox helpers from `shop-webhook.int.spec.ts` into `tests/helpers/stripe-events.ts` and use them in both files):
  - `marks a bill paid, copies billing details and emails both` (`paymentStatus 'paid'`, `balanceDue 0`, `billing.city` set, two mails).
  - `processes the same event once` (two deliveries → one paid payment, one `stripe-events` row).
  - `ignores a session that is not on the bill` (metadata `billId` of a real bill, unknown session → unchanged, 200).
  - `waits for a pending bank payment, then marks it paid`.
  - `marks an expired session expired and leaves the bill open`.
  - `records a partial refund on a bill` (`charge.refunded` with the bill's intent → `partially_refunded`).
  - `records a payment on a cancelled bill and logs a warning` (spy on `payload.logger.warn`).
  - `the redirect back changes nothing` is covered in Task 9 e2e.
- [ ] **Step 2: Run** `pnpm vitest run tests/int/bill-webhook.int.spec.ts` — expected: FAIL.
- [ ] **Step 3: Implement**; refactor `applySessionEvent` to use `settlePayment`.
- [ ] **Step 4: Run** `pnpm vitest run tests/int/bill-webhook.int.spec.ts tests/int/shop-webhook.int.spec.ts` — expected: PASS.
- [ ] **Step 5: Check** `pnpm typecheck && pnpm lint`.

---

### Task 8: Account: Requests section

**Files:**
- Create: `src/components/account/portal-requests.tsx`, `portal-request.tsx`, `src/app/(frontend)/[locale]/account/requests/page.tsx`, `src/app/(frontend)/[locale]/account/requests/[id]/page.tsx`
- Modify: `src/components/account/portal-shell.tsx` (section union and links: Profile, Orders, Requests, Payments, Security), `portal-icons.tsx` (`requests`, `payments` paths), `messages/*.json` (`CustomerPortal.requests` "Anfragen"/"Requests", `CustomerPortal.payments` "Zahlungen"/"Payments", new namespace `QuoteRequests`)
- Test: extend `tests/e2e/quote-request.e2e.spec.ts`

**Interfaces:**
- Consumes: `getCustomerSession`, `accountLocale`, `accountMetadata`, `clearQuoteDraft` (Task 5), Local API with `user` + `overrideAccess: false`.
- Produces: pages per spec §7. List: number, service, date, status label (`new` "Eingegangen/Received", `in_review` "In Prüfung/In review", `answered` "Beantwortet/Answered", `declined` "Nicht möglich/Not possible"). Detail: answers, description (whitespace preserved), status, reply, linked bills (only those the customer can read; link to `/account/payments/<id>`), `?sent=1` thank-you and `clearQuoteDraft(serviceSlug)`. The Payments link points at `/account/payments` (built in Task 9).

- [ ] **Step 1: Extend the e2e**: after sending, the detail page shows "Received" and the description; `/en/account/requests` lists it; a second customer gets 404 on that ID; an admin reply (Local API update) appears as "Our answer" with status "Answered"; German `/account/requests` shows "Anfragen" in the menu.
- [ ] **Step 2: Run** `pnpm test:e2e tests/e2e/quote-request.e2e.spec.ts` — expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command — expected: PASS; also `pnpm test:e2e tests/e2e/account-orders.e2e.spec.ts tests/e2e/customer-auth.e2e.spec.ts` (menu change).
- [ ] **Step 5: Check** `pnpm typecheck && pnpm lint`.

---

### Task 9: Account: Payments section, admin at phone width, paying end to end

**Files:**
- Create: `src/lib/shop/bill-visibility.ts`, `src/components/account/portal-bills.tsx`, `portal-bill.tsx`, `pay-bill.tsx`, `src/app/(frontend)/[locale]/account/payments/page.tsx`, `src/app/(frontend)/[locale]/account/payments/[id]/page.tsx`
- Modify: `src/components/account/checkout-return.tsx` (accept `paid` for a bill; no `serviceSlug`), `messages/*.json` (namespace `Bills`)
- Test: `tests/int/bill-visibility.int.spec.ts`, `tests/e2e/bills.e2e.spec.ts`

**Interfaces:**
- Consumes: `payBill` (Task 6), `CheckoutReturn`, `formatEuros`, `readShopSettings`/`loadShopSettings` (price note), `billLabels().formatHours/formatRate`.
- Produces:
  - `billDisplayStatus(bill: Bill): 'open' | 'processing' | 'partly_paid' | 'paid' | 'refunded' | 'partially_refunded' | 'cancelled'`
  - `billPayable(bill: Bill): boolean` (sent, `balanceDue > 0`, no pending payment)
  - `billAwaitingStripe(bill: Bill): boolean` (latest payment `open` or `pending`)
  - `PayBill({ amount, action }: { amount: string; action: (state: CheckoutState, form: FormData) => Promise<CheckoutState> })` with the AGB checkbox (`name="terms" value="accepted"`, same wording and `/terms` link as the order page) and the Stripe note.
  - Pages per spec §7 (list: open first, then the rest by `sentAt` desc; detail: lines "3,5 h × 80,00 €" or "Festpreis/Fixed price", work date, totals, price note or reverse-charge note `Steuerschuldnerschaft des Leistungsempfängers` / `No VAT: the recipient owes the tax (reverse charge)`, `invoiceNumber`, linked request, payments, billing details, `PayBill` while `billPayable`, `CheckoutReturn` with `?checkout=return`).

- [ ] **Step 1: Write the failing unit tests** for the three helpers (open, processing with a pending payment, partly paid, paid, cancelled, refunded; payable false for cancelled, paid, pending).
- [ ] **Step 2: Write the failing e2e** `tests/e2e/bills.e2e.spec.ts`:
  - `the admin creates and sends a bill on a phone` (viewport 390 × 844; admin login via `tests/helpers/login.ts`; Bills → Create: customer, title "Wartung November", line 1 hourly "Updates" 3.5 h × 80,00, line 2 fixed "Domain" 12,00; save draft → totals shown; set status "Sent", save; `document.documentElement.scrollWidth <= 390`; line inputs read-only after sending).
  - `the customer sees the bill with all details` (en `/en/account/payments`: "Open", "Z-…", total; detail shows both lines, "3.5 h × €80.00", "Fixed price"; German page uses "Zahlungsanforderung" and never "Rechnung" except an invoice number label when set).
  - `the customer pays through Stripe and the webhook marks it paid` (skip when `STRIPE_SECRET_KEY` is not `sk_test_…` or `STRIPE_WEBHOOK_SECRET` is unset): check AGB, "Pay …" → `waitForURL(/^https:\/\/checkout\.stripe\.com\//)`; open `/en/account/payments/<id>?checkout=return` → "We're confirming your payment with Stripe" (the redirect changed nothing; Local API `paymentStatus` still `unpaid`); POST a signed `checkout.session.completed` (`payment_status: 'paid'`, the stored session ID, `metadata.billId`, `amount_total` = total) to `/api/stripe/webhook` with `Stripe.webhooks.generateTestHeaderString`; page shows "Paid".
  - `another customer gets 404 on the bill` and `a draft bill is not listed`.
- [ ] **Step 3: Run** `pnpm vitest run tests/int/bill-visibility.int.spec.ts` and `pnpm test:e2e tests/e2e/bills.e2e.spec.ts` — expected: FAIL.
- [ ] **Step 4: Implement.** If the admin overflows at 390 px, fix it with admin field `admin.width`/row layout in `Bills.ts`, not with global admin CSS.
- [ ] **Step 5: Run** both commands — expected: PASS (the Stripe test is skipped only without test keys; say so in the report).
- [ ] **Step 6: Check** `pnpm typecheck && pnpm lint`.

---

### Task 10: Documentation and full verification

**Files:**
- Modify: `docs/shop.md`, `PLAN.md`, spec status line (`Status: implemented`)

- [ ] **Step 1: `docs/shop.md`**: new sections "Quote requests" (where they come from, statuses, reply, owner email) and "Bills" (create, lines hourly/fixed, VAT and reverse charge, send = lock, cancel, bank transfers, refunds in Stripe, invoice number, deleting rules); "What customers see" gains `/services/<slug>/quote`, `/account/requests`, `/account/payments`; the order-mode note "(or Request a quote, which shows a link to the contact page)" now says the quote form; webhook section notes bills; Code table gains the new files; Tests row gains the new specs.
- [ ] **Step 2: `PLAN.md`**: §3 shop collections replace the `quotes` row with `quote-requests` and `bills` (fields in one line each) and mark `inquiries` as the visitor contact form only; §4 customer rules ("Read their own quote requests and sent bills; pay their own bills"); §5 step 8 becomes "quote request → owner answers and sends a bill → customer pays it (steps 5–6)"; §6 "Requests" and "Payments" instead of "Quotes with accept and pay"; §9 phase E notes quote requests and bills built.
- [ ] **Step 3: Full checks**, in order, each must pass:
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm test:int`
  - `pnpm test:e2e tests/e2e/quote-request.e2e.spec.ts tests/e2e/bills.e2e.spec.ts tests/e2e/shop.e2e.spec.ts tests/e2e/account-orders.e2e.spec.ts tests/e2e/content-items.e2e.spec.ts tests/e2e/services-overview.e2e.spec.ts tests/e2e/service-page.e2e.spec.ts tests/e2e/customer-auth.e2e.spec.ts tests/e2e/admin.e2e.spec.ts`
  - `pnpm build`
- [ ] **Step 4: Manual Stripe check** (when the owner runs `stripe listen`): pay a bill with test card `4242 4242 4242 4242`; record the result in `docs/shop.md` like the round 1 note in `PLAN.md` §5.
- [ ] **Step 5: Report** to the owner: what changed, test results (including any skipped Stripe test), the follow-up offer to point the How we work (`scripts/seed/how-it-works.ts`) and FAQ (`scripts/seed/faq.ts`) "Custom quote" buttons at the quote form. Nothing committed.
