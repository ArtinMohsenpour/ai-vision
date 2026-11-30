# Quote requests and bills: design

Date: 2026-11-28 · Status: implemented (2026-11-29)

## Why

Not every project fits a fixed package. Some customers need something special. Others already
work with Rheino and need maintenance or extra work billed. Today the only path for those cases
is the contact page, and Rheino cannot ask for money online except through a package order.

This feature adds two things:

- **Quote requests.** On every service's order page a customer can choose **Request a quote**
  instead of a package. They answer the same project questions, describe what they need, and
  send it, with no payment. Rheino checks it and answers.
- **Bills.** The owner creates a bill for any customer, for any reason: a quoted project,
  maintenance, or extra work. Each bill has line items with hours and an hourly rate. The
  customer sees it in their account, pays it through Stripe, and it stays visible as paid.

## Goals

1. Two buttons at the top of the order page of every service that takes orders or quotes:
   **Choose a package** (today's flow) and **Request a quote**.
2. A quote form that asks the service's active order questions, then a free-text description, then
   sends the request (customer must be signed in). Works in German (`/…`) and English (`/en/…`).
3. Quote requests stored in Payload, visible only to the owner (admin) and the customer who sent
   them. The owner sets a status and writes an answer the customer can read in their account.
4. Bills created in the admin, on a phone-width screen too: title, description, line items (title,
   description, date of the work, hours × hourly rate or a fixed amount, line total), VAT and total.
   A bill can be linked to a quote request.
5. A bill is a draft until the owner sends it. Once sent it appears in the customer's account and its
   amounts are locked.
6. A new **Payments** section in the customer account (`/account/payments`): open bills with all
   details and a **Pay** button (Stripe hosted Checkout), paid, refunded and cancelled bills stay
   listed. A **Requests** section (`/account/requests`) shows the customer's quote requests, their
   status and Rheino's answer.
7. Only the signature-checked Stripe webhook marks a bill paid, each event once; the redirect back
   from Stripe changes nothing.

## Non-goals

- **A legal invoice.** A bill is a payment request (decided by the owner). The invoice still comes
  from the invoicing tool (PLAN.md §9 and §10, "no invoice engine"). The bill has an optional field
  for that invoice's number.
- **The "a bill is waiting" email to the customer.** Later, only when the owner asks (see "Prepared
  for later").
- An email to the customer when the owner answers a request (the owner contacts them for now).
- Deposits on bills. A bill is paid in full; for a deposit the owner sends two bills (for example
  "Start: 50 %" and "On delivery: 50 %").
- Editing a sent bill. Cancel it and send a new one.
- Discounts or negative lines, quantities other than hours, currencies other than EUR.
- Turning a quote request into an order. Quoted work is paid through bills.
- File uploads from customers (PLAN.md §10), a message thread, the customer editing or withdrawing
  a request.
- Quote requests from visitors without an account. The public contact form stays a separate task
  (PLAN.md phase E, `inquiries`).
- Recurring bills, reminders, dunning, Stripe subscriptions (round 2).

## Anti-goals (a failure even if it works)

- A customer seeing a draft bill, or anyone else's bill or request, by any route (pages, REST, joins,
  versions).
- A bill's amount or lines changing after the customer has seen it.
- Anything marked paid because the customer came back from Stripe.
- A bill that looks like a legal invoice ("Rechnung") on the website.
- A price taken from the browser.
- An admin screen for bills that is hard to use on a phone.

## Constraints

From CLAUDE.md and PLAN.md: `users` is the only admin login; `customers` never reach `/admin`.
Private collections deny by default; admin-only fields use field-level access; Local API calls made
for a customer pass `user` and `overrideAccess: false`, system writes are explicit
(`overrideAccess: true` with `context.shopSystem`). Money in integer cents. Hosted Stripe Checkout
only; webhooks signature-checked, processed once; Stripe in test mode until the business
registration. Content and UI strings in `de` and `en` (`messages/*.json`), German URLs without
prefix. Dark theme tokens only. Schema push off; reviewed migrations; never edit an applied
migration. No background workers. Orders (and so bills) are kept 8 years.

## Decided by the owner (2026-11-28)

- **Payment request, not an invoice.** German name **Zahlungsanforderung**, account section
  **Zahlungen** (English: *Payment request*, *Payments*). The real invoice comes from the invoicing
  tool. Note for launch: German VAT law treats any document that bills a service as an invoice,
  whatever it is called, so the tax advisor should look at the wording and the VAT line before
  launch (PLAN.md phase H), especially once VAT is 19 %.
- **Quote → bill directly.** The owner answers on the request and creates a bill linked to it. The
  customer agrees by paying it, with the same AGB checkbox as checkout.
- **Paid in full only.** Deposits are two bills.
- **Locked once sent.** Draft: edit freely. Sent: amounts and lines locked; an unpaid bill can be
  cancelled (the customer sees it as cancelled) and a new one sent. Paid: final; refunds in the
  Stripe dashboard, the webhook marks the bill refunded. Bank transfers can be recorded by hand,
  like on orders.
- **Approach A:** two new collections next to Orders (below). Orders and their tested flow stay as
  they are.
- **VAT per bill:** a draft bill can switch from the Shop settings VAT to "No VAT: reverse charge"
  for a business customer in another EU country (the case `docs/shop.md` sends through a quote).
  The bill then shows a reverse-charge note and Stripe gets no VAT line. The tax advisor confirms
  the wording before launch.

## Approaches considered

| Approach | Trade-off | Decision |
| --- | --- | --- |
| **A. Two new collections** (`quote-requests`, `bills`) with their own small checkout; the existing webhook gets a bill branch and keeps the one `stripe-events` table | Some parallel code to Orders, kept small by sharing the money helpers; Orders untouched | **Chosen** |
| B. Bills as a kind of order (free line items inside `orders`) | Reuses pages and webhook, but Orders are built around a service snapshot, deposits, balance requests and work status; touches checkout, emails, admin and every existing test | Rejected |
| C. Stripe Invoicing (Stripe's hosted invoice page) | Stripe could send the email later, but about 0.4 % per paid invoice, and Stripe's invoice PDF would act as a second invoice next to the invoicing tool | Rejected |

## Design

### 1. Order page: two buttons on top

- New route `/services/<slug>/quote` (`/en/services/<slug>/quote`), path helper `quotePath(slug)`
  next to `orderPath` in `src/lib/pages.ts`. Cached like the order page (ISR, `website` tag).
- Both pages show a two-button switch right under the heading: **Paket wählen / Choose a package**
  and **Angebot anfragen / Request a quote**. They are links; the current one is marked
  (`aria-current="page"`). The existing order flow below stays as it is.
- Which services get what:

  | Service ordering mode | Shop setting "Online ordering is open" | `/order` | `/quote` | Switch |
  | --- | --- | --- | --- | --- |
  | `order` | on | today's configurator | quote form | both buttons |
  | `order` | off | redirects to `/quote` | quote form | hidden |
  | `quote` | either | redirects to `/quote` | quote form | hidden |
  | `off` | either | 404 | 404 | – |

  So every service that sells anything gets a quote form, and quote requests keep working while
  online ordering is closed ("Quote links stay", `docs/shop.md`).
- Every service-specific **Request a quote** link points at that service's quote page instead of
  `/contact?service=…`: the pricing table (quote services, and order services while ordering is
  closed), the **Package and price** content item (`offer.tsx`, including "Need something
  custom?"), the service cards, and the offer URL in the structured data for quote services.
  General contact links stay on `/contact`. Trade-off: a visitor without an account has to sign up
  to send a quote request (the visitor contact form is phase E); the contact page stays reachable
  from the navbar and footer.
- Admin: the **Questions** array on the Ordering tab is shown for `order` and `quote` modes (today
  only `order`), and `orderingConfig` reads the questions for quote services too. No schema
  change.

### 2. Quote form (`/services/<slug>/quote`)

Numbered steps, same look as the order page (`StepNumber`, radio cards from `OrderQuestions`):

1. **Your project**: the service's active questions with their answers and answer descriptions,
   **without prices or extra days** (Rheino prices the quote). Every active question needs an
   answer, as on the order page. Skipped when the service has no questions.
2. **Describe your project**: one textarea, "What do you need, and is there anything special?",
   20–5,000 characters, with a counter.
3. **Send**: a short note ("No payment now. We check your request and answer in your account."),
   then **Send request**. Signed-out visitors see the same sign-in step as the order page
   (`[data-sign-in-step]`: Sign in / Create account) instead of the button.

Selection and draft survive sign-in, sign-up and email verification:

- Answers go into the URL (`?answers=q:a,…`) and the saved selection, like the order page.
- The description is **not** put in the URL (it can contain personal data). It is kept as a draft in
  this browser's `localStorage` (key per service, expires after 7 days, removed after sending), and
  restored on return.

Server action `sendQuoteRequest(locale, slug, form)`:

1. Origin check (`customerRequest()`), customer session (else redirect to login with `next`), rate
   limit (new bucket `quote-request`, for example 5 per hour per customer and per IP).
2. Load the **published** service (Local API, `overrideAccess: false`, the page locale, German
   fallback). Mode must be `order` or `quote`.
3. Validate answers against the active questions (unknown, missing or inactive → "the offer
   changed, please check your answers"), and the description length. Trim; strip control
   characters except line breaks.
4. Create the request as the system (`overrideAccess: true`, `context.shopSystem`) with `customer`
   taken from the session, never from the form. Snapshot the service title and slug and each
   answer's question and answer text in the page language.
5. Email the owner (`orderNotificationEmail`) after the commit: number, service, customer, link
   to the request in the admin.
6. Redirect to `/account/requests/<id>?sent=1`, which shows "Thank you, we've received your request."

### 3. Collection `quote-requests` (admin group Shop)

| Field | Notes |
| --- | --- |
| `number` | `A-<year>-<id padded to 4>` (A = Anfrage), set after create like orders |
| `status` | `new` · `in_review` · `answered` · `declined`; default `new`; admin edits |
| `customer` | relationship → `customers`, required, read-only, indexed |
| `service` | relationship → `services`, read-only; plus `serviceTitle`, `serviceSlug` snapshot |
| `locale` | `de` · `en`, read-only (the language the customer wrote in) |
| `answers` | array, read-only: `questionId`, `question`, `answerId`, `answer` |
| `description` | textarea, read-only (the customer's own words) |
| `reply` | textarea, "Our answer (the customer sees this)". Saving a reply moves `new`/`in_review` to `answered` unless the owner chose `declined` |
| `repliedAt` | date, read-only, set when the reply first changes |
| `bills` | join → `bills.quoteRequest`; the admin can create a linked bill from here ("+ New" prefills the request) |
| `adminNotes` | textarea, admin-only field access |

Access: admin all; a customer reads only their own (verified, not suspended, granted session,
same as `readOrders`); create, update and delete only for the admin (customers create through the
server action). `readVersions` admin only if versions are on (not needed: no versions).
Admin list columns: number, customer, service, status, created.

### 4. Collection `bills` (admin label "Bills", website name "Payment request")

| Field | Notes |
| --- | --- |
| `number` | `Z-<year>-<id padded to 4>` (Z = Zahlungsanforderung), set after create |
| `status` | `draft` · `sent` · `cancelled`; default `draft` (see "Lifecycle") |
| `paymentStatus` | same values as orders (`unpaid` · `deposit_paid` · `paid` · `refunded` · `partially_refunded`), derived by the shared `paymentState()`, read-only; `deposit_paid` is labelled "Partly paid" for bills |
| `customer` | relationship → `customers`, required; taken from the quote request when one is chosen and the customer is empty |
| `quoteRequest` | relationship → `quote-requests`, optional; the picker lists only that customer's requests |
| `title` | text, required, max 120 (written in the customer's language; not localized) |
| `description` | textarea, optional, max 2,000 |
| `lines` | array, 1–50 rows, row label "title · line total" |
| `lines.title` | text, required, max 120 |
| `lines.description` | textarea, optional, max 500 |
| `lines.workDate` | date (day only), optional: "Date of the work" |
| `lines.pricing` | select `hourly` · `fixed`, default `hourly` |
| `lines.hours` | number, required when hourly; > 0, ≤ 1,000, at most two decimals (3.5, 0.25) |
| `lines.hourlyRate` | money field (cents, edited as euros), required when hourly |
| `lines.amount` | money field, required when fixed |
| `lines.lineTotal` | cents, read-only: `round(hours × hourlyRate)` (half up) or `amount`; must be > 0 |
| `vatMode` | select `shop` · `reverse_charge`, default `shop`, editable while draft. "No VAT: reverse charge (business customer in another EU country)". Description: only relevant while Shop settings charge 19 % |
| `subtotal`, `vatRate`, `vat`, `total` | read-only, computed on every save of a draft; VAT rounded per line as in orders; `vatRate` is the Shop settings rate (or 0 for reverse charge), frozen when sent |
| `invoiceNumber` | text, optional, editable any time: the number of the real invoice from the invoicing tool, shown to the customer |
| `sentAt`, `cancelledAt` | dates, read-only |
| `locale` | `de` · `en`, read-only: the page language of the last payment (Stripe page and emails) |
| `amountPaid`, `balanceDue`, `amountRefunded` | read-only, from `paymentState()` (shared with orders) |
| `payments` | read-only array, same shape as on orders (`kind` = `bill`) |
| `manualPayments` | like orders: amount (gross), method, date, note (admin-only) |
| `billing` | read-only group copied from the Stripe session (name, company, address, VAT ID) |
| `termsAcceptedAt` | read-only date, set when the customer starts a payment |
| `stripeLinks` | the existing sidebar "Open in Stripe" component |
| `adminNotes` | textarea, admin-only field access |

Versions on (`maxPerDoc: 25`, `readVersions` admin only), like orders.

**Lifecycle** (enforced in a `beforeChange` hook; fields also shown read-only through field access
once sent, so the phone screen shows what can still be changed):

- `draft`: everything editable. Totals recalculate on save. Customers never see it.
- `draft → sent`: needs at least one line and a total between 0,50 € (Stripe's minimum) and
  100.000 €. Sets `sentAt` and freezes `vatRate`.
- `draft → cancelled` is refused: a draft is deleted instead.
- `sent`: `customer`, `quoteRequest`, `title`, `description`, `lines` and the totals keep their
  stored values whatever the request says. Still editable: `status` (to `cancelled`),
  `invoiceNumber`, `manualPayments`, `adminNotes`.
- `sent → cancelled`: only while nothing is paid or pending. Sets `cancelledAt`. After the commit,
  open Stripe sessions of the bill are expired (best effort; failures are logged).
- `cancelled` is final. `sent → draft` is refused.
- Paid, refunded: derived from payments; the lifecycle stays `sent`.

Admin list columns: number, customer, title, total, status, payment status, sent.

Deleting: the admin can delete drafts. A bill that was ever sent (cancelled ones too) cannot be
deleted (kept 8 years, like orders).

### 5. Paying a bill

`/account/payments/<id>` shows a **Pay €X** button while the bill is `sent`, something is due and no
payment is pending. Above it, the AGB checkbox from checkout ("I order as a business and accept
the terms (AGB)"). The button calls server action `payBill(locale, billId, form)`:

1. Origin check, customer session, rate limit (existing `checkout` bucket), terms checkbox.
2. Load the bill as the system and check it belongs to the session's customer (else "not found");
   status `sent`; `balanceDue > 0`; no `pending` payment.
3. Reuse an open, unexpired Stripe session of this bill if its amount still equals the balance due.
   If the amount differs (a bank transfer was recorded meanwhile), expire that session first, so
   nobody overpays.
4. Otherwise create a Checkout Session through the existing `StripeGateway` (generalized to take
   an order or a bill reference): mode `payment`, EUR, the customer's Stripe customer, expires in
   1 hour, idempotency key `bill-<id>-<attempt>`, `metadata` `{ billId, kind: 'bill' }` (also on
   the payment intent), `locale`, success URL `/account/payments/<id>?checkout=return`, cancel URL
   `/account/payments/<id>`.
   - Nothing paid yet: one Stripe line per bill line ("Title · 3.5 h × 80,00 €" for hourly lines)
     plus one VAT line when the bill's VAT is 19 % (none for reverse charge), so Stripe charges
     exactly the bill total.
   - Partly paid by bank transfer: one line "Remaining amount · Z-2026-0007" with the gross
     balance.
5. Store the payment entry (`open`, amount, session ID, URL, expiry), `termsAcceptedAt` and
   `locale` on the bill; redirect to Stripe.

The return page behaves like orders (`CheckoutReturn`): "We're confirming your payment with
Stripe", refreshing for about a minute; it never changes the bill.

### 6. Webhook

`src/lib/shop/webhook.ts` keeps one entry point and the one `stripe-events` table (event row and
change commit together; a repeated event ID is skipped):

- `checkout.session.*`: `metadata.billId` → bill branch; otherwise the existing order branch. The
  session ID must be one stored on that bill (metadata alone never selects a bill).
- Settling a payment (paid / pending / failed / expired) is one shared function used by both
  branches.
- `charge.refunded`: finds the payment intent on orders first, then on bills, and stores the
  refunded amount; `paymentStatus` follows.
- A payment that arrives for a cancelled or already paid bill is recorded (the money is real) and
  logged as a warning; the owner refunds it in Stripe.
- After the commit: emails to the customer ("Payment received", bill number, lines, total, link)
  and to the owner (`orderNotificationEmail`), like orders.

### 7. Customer account

Portal sidebar: Profile, Orders, **Requests**, **Payments**, Security (icons in `PortalIcon`).

- `/account/requests`: the customer's requests (number, service, date, status). Detail page: the
  answers, the description, status, **Rheino's answer** when there is one, and links to the
  payment requests linked to it. `?sent=1` shows the thank-you note.
- `/account/payments`: open payment requests first (title, number, date sent, total, "Open" or
  "Payment processing"), then the rest ("Paid on …", "Cancelled", "Refunded"). Drafts never appear.
- `/account/payments/<id>`: title, number, date sent, description, the lines (title, description,
  date of the work, "3.5 h × 80,00 €" or "fixed price", line total), subtotal, VAT, total, a
  price note that follows the bill's frozen VAT: the Shop settings price note only while Shop
  settings charge the bill's rate, otherwise a fixed text for the bill's own rate (0 %: "No VAT
  charged (small business, § 19 UStG)." / "Kein Umsatzsteuerausweis (Kleinunternehmer, § 19
  UStG)."; 19 %: "All prices net plus 19% VAT." / "Alle Preise netto zzgl. 19 % USt."), and for
  reverse charge "No VAT: the recipient owes the tax (reverse charge)" / "Steuerschuldnerschaft
  des Leistungsempfängers"; the invoice number when set ("Invoice no. …"), the linked request,
  payments made, billing details, and the Pay button with the AGB checkbox while at least 0,50 €
  is due (below that, a note that Rheino gets in touch).
- Wording: "Zahlungsanforderung" / "Payment request", never "Rechnung" / "invoice" for the bill
  itself.
- All reads use the Local API with the customer as `user` and `overrideAccess: false`.

### 8. Access rules

| Who | `quote-requests` | `bills` |
| --- | --- | --- |
| Anonymous | nothing | nothing |
| Customer (verified, not suspended, granted session) | read own | read own where `status` is `sent` or `cancelled` |
| Customer via REST | create, update, delete denied | create, update, delete, versions denied |
| Admin (`users`) | everything | everything |

`adminNotes` and `manualPayments.note` are admin-only fields. Joins (`quote-requests.bills`) must
never return a draft bill to a customer; the integration tests check this through REST and the
Local API.

`customers.beforeDelete` also refuses when the customer has a bill that was ever sent (cancelled
ones too). Their quote requests and draft bills are deleted with them.

### 9. Prepared for later: "a bill is waiting" email

Not built. The place for it is ready: `draft → sent` sets `sentAt` in `beforeChange`; the email
would go in an `afterChange` hook through `deferAfterCommit`, like the balance request email of
orders (`sendBalanceRequestEmail`), with a `sentNotifiedAt` date to send it once.

### 10. Tests

- Integration (access): own request and own sent bill readable; other customer's request and bill,
  a draft bill (also through the request's join), versions, and REST create/update/delete denied;
  anonymous denied; admin allowed.
- Integration (logic): hourly rounding (3.5 × 80,00 € = 280,00 €; 1.25 × 33,33 € = 41,66 €), VAT 0
  and 19 per line, reverse charge at 19 % (no VAT, no Stripe VAT line), VAT frozen after sending; `draft → sent` rules; a sent bill's lines unchanged after an update; cancel only
  while unpaid; `sent → draft` refused; quote request validation (missing, unknown, inactive
  answers; description length; service off); `payBill` (owner only, draft / cancelled / paid
  refused, terms required, open session reused, partly paid → one remaining line); webhook (paid,
  duplicate, mismatched session, pending then succeeded, expired, refund, payment on a cancelled
  bill; order events still work); customer with sent bills cannot be deleted.
- E2E: the switch and quote form in German and English on a service with questions and one
  without; sign-in keeps answers and the description; the request appears in the account; the
  admin creates a bill with two lines and sends it at 390 px width; the customer sees it and pays:
  redirect to `checkout.stripe.com` with a Stripe test key, then a signed
  `checkout.session.completed` event for that session posted to the webhook marks it paid; coming
  back from Stripe alone does not. Existing e2e tests that expect `/order` to return 404 for quote
  services or closed ordering, or quote links to point at `/contact`, are updated.

### 11. Documentation

- `docs/shop.md`: quote requests, bills (create, send, cancel, bank transfers, refunds, invoice
  number), what customers see, webhook events.
- `PLAN.md`: replace the planned `inquiries` (for signed-in customers) and `quotes` with
  `quote-requests` and `bills`; access rules; flow step 8; account pages ("Requests", "Payments"
  instead of "Quotes with accept and pay"); roadmap phase E. `inquiries` (contact form for visitors)
  stays planned.

## Calls I made (tell me if any is wrong)

- Sending a quote request needs an account, so each request has an owner and shows in their
  account.
- The quote form shows answers without prices or days, and every active question must be answered.
- The description draft is kept in this browser for 7 days so sign-up and email verification don't
  lose it; it never goes into the URL.
- `/order` redirects to the quote form when the service can't be ordered online right now; `off`
  services get neither page.
- Every service-specific "Request a quote" link on the site moves from `/contact` to the quote
  page; general contact links stay.
- A bill line is either hours × hourly rate or a fixed amount (for a quoted project price). The date
  of the work is optional (a project bill may be paid before the work).
- Bill title and texts are written once, in the customer's language (not localized fields).
- VAT comes from Shop settings (or 0 for reverse charge) and is frozen when the bill is sent.
- The owner gets an email for every new quote request and every paid bill; the customer gets a
  "Payment received" email, like orders.
- Cancelled bills stay visible to the customer as cancelled.
- Numbers: `A-2026-0001` for requests, `Z-2026-0001` for bills (from the database ID, so numbers
  can skip; they are not invoice numbers).
- An optional invoice number field links a bill to the real invoice.

## Left to the builder

File layout under `src/lib/shop/` and `src/components/`, exact field names, the migration, the
generalization of `StripeGateway` and the shared settle function, translation keys and copy in the
existing tone, rate-limit numbers within the stated intent, icons for the new portal sections, and
exact test cases within the list above.
