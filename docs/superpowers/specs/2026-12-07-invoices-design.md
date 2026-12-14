# Invoices — design

Status: approved by the owner · 2026-12-07 (builder-checked); built per docs/superpowers/plans/2026-12-07-invoices.md

## Intent

Every payment a customer makes on the website (an online order paid in full, its deposit, its
remaining balance, or a payment request / bill) produces an **official invoice**: a PDF in
Rheino's own modern design with the logo, kept unchanged and downloadable by the customer. The
customer finds all invoices on a new **Invoices** page in the account (sidebar, below Payments)
and next to each paid payment on the order's detail page.

Why: business customers need a proper invoice for every payment for their own bookkeeping, and
the owner wants it to happen automatically, in Rheino's look, without a separate invoicing tool.

## Decided by the owner (2026-12-07)

- **The website's invoices are the official invoices.** This replaces PLAN.md §10 "no invoice
  engine (use an invoicing tool)" for website payments. The bill stays a payment request
  ("Zahlungsanforderung"); the invoice is the new document created when money arrives.
- **Approach A: create each PDF once at payment and store it** (see Approaches).
- One invoice per payment; this step covers orders and bills only.
- **Bank transfers get their invoice when the admin ticks "Issue invoice"** on that payment row and
  saves. Until then the row can be corrected or removed; once invoiced it is locked. Stripe payments
  are invoiced automatically.

## Goals

1. An invoice for every confirmed payment of an order or bill, from Stripe or recorded by the admin
   as a bank transfer, created automatically, exactly once per payment.
2. German invoice rules (§14 UStG, GoBD): every mandatory detail, gapless sequential numbers, never
   changed after issue, kept for 8 years.
3. A modern A4 PDF in Rheino's brand with the logo, in the language of the payment (de/en).
4. Customers download their own invoices only: `/account/invoices` (new sidebar item below
   Payments) and the order detail page (and, cheaply, the bill detail page).
5. The admin sees all invoices (read-only) and downloads them.

## Non-goals (this step)

- **Refunds and cancellation invoices (Stornorechnung).** Required before launch; next step. Until
  then a refund leaves the original invoice as it is.
- Maintenance plan invoices: Stripe Billing already issues those (shown on Payments).
- E-invoice formats (XRechnung / ZUGFeRD XML). Not required while Rheino is a §19 small business;
  a natural later step since Rheino sells e-invoicing.
- Emailing the PDF (the payment email may link to it later).
- Backfilling invoices for payments made before this ships (all are Stripe test payments).
- Editing or deleting invoices in the admin.

## Anti-goals (a failure even if it works)

- Two invoices for one payment, a gap or a duplicate in the numbering, or a number reused after a
  failed write.
- An issued invoice that changes: different numbers, texts or look when downloaded later.
- Invoice PDFs in the public `media` collection or reachable without the owner's or customer's login.
- A customer downloading another customer's invoice.
- Test-mode invoices using the real number range.

## Constraints

From CLAUDE.md and PLAN.md: one Hetzner VPS, no background workers, no external storage, money in
integer cents, Local API with `overrideAccess: false` when acting for a user, private files never in
`media`, reviewed migrations, generated types, access tests with allowed and denied cases, customers
log in on the website only, localized UI strings in `messages/*.json`.

## Approaches considered

| Approach | Trade-off | Decision |
| --- | --- | --- |
| **A. Render once with `@react-pdf/renderer`, store the PDF in a private folder** | Pure JavaScript (no browser), small. Adds one dependency and a private folder to back up with the database | **Chosen by the owner** |
| B. Store only the data, render on every download | No files, but a template or code change alters old invoices | Rejected (breaks "never changed") |
| C. Headless Chrome prints an HTML template | Easiest styling, but ~400 MB and much RAM on the small VPS | Rejected (running cost) |
| D. Stripe Invoicing | ~0.4 % per invoice, Stripe's template, no bank-transfer invoices | Rejected (already in the bills design) |
| E. External invoicing tool's API | Tool not chosen; its template, not Rheino's | Rejected for now |

## Design

### 1. Seller details (Shop settings → Invoice details)

A new admin-only group on the `shop-settings` global. Invoices cannot be issued until the required
ones are filled in; a payment then still succeeds, the invoice is created later (see §4).

| Field | Notes |
| --- | --- |
| `legalName` | e.g. "Rheino – Inhaber Max Mustermann" (required) |
| `street`, `postalCode`, `city`, `country` | required |
| `email`, `phone`, `website` | email required |
| `taxNumber` | Steuernummer (required unless `vatId`) |
| `vatId` | USt-IdNr. (optional) |
| `bankName`, `iban`, `bic` | shown in the footer; IBAN required |
| `numberPrefix` | default `RE` |
| `firstNumber` | default 1; the first number used in a new year's range, e.g. to continue from a previous tool |
| `smallBusiness` | checkbox "Small business under § 19 UStG", default on (Rheino today). Decides the tax note, not the 0 % rate |
| `footerNote` | optional, e.g. a thank-you line |

These fields are never readable by customers or visitors (field access admin-only; the existing
public read of shop settings stays as it is for its other fields).

### 2. `invoices` collection (Shop group, admin read-only)

| Field | Notes |
| --- | --- |
| `number` | unique, e.g. `RE-2026-0001` (test: `TEST-RE-2026-0001`) |
| `kind` | `invoice` · `deposit` (Anzahlungsrechnung) · `final` (Schlussrechnung) |
| `testMode` | true while Stripe runs with test keys (see §5) |
| `customer` | relationship, indexed |
| `order` / `bill` | exactly one is set, indexed |
| `paymentKey` | unique: `stripe:<checkoutSessionId>` or `manual:<order|bill>:<id>:<arrayRowId>` — one invoice per payment |
| `issuedAt` | the invoice date = the moment the invoice is created (Ausstellungsdatum) |
| `paidAt` | the payment's date (Stripe `paidAt`, or the date the admin entered for a transfer); printed as "Bezahlt am …" |
| `paymentMethod` | `stripe` or the manual method (`bank_transfer`, `other`) |
| `locale` | `de` or `en`: the payment's language (order/bill `locale`) |
| `data` | JSON snapshot of everything printed: seller, buyer, references, lines, discount, totals, deductions, notes, service date text |
| `amount` | gross cents of this payment (list column) |
| `pdf` | group: `fileName`, `sha256`, `size`, `renderedAt`; empty until the PDF exists |

- Access: admin reads all; a customer reads their own (same rule as orders, including the granted
  session check); nobody creates, updates or deletes through the API. Only the system writes
  (`context.shopSystem`), and the only update allowed after creation is filling `pdf` once.
- Orders and bills get a read-only join "Invoices" so the admin sees them on each record.

### 3. What an invoice contains

Header: logo (the `BrandLogo` SVG paths, drawn with react-pdf's `Svg`), seller block; buyer address
in the DIN 5008 window position; meta: invoice number, invoice date, customer number (`K-<id>`),
order number or bill number, payment method and date, service date (below).

Title by kind: **Rechnung / Invoice**, **Anzahlungsrechnung / Advance invoice**,
**Schlussrechnung / Final invoice**.

Buyer: billing details from Stripe (`billing`: name, company, address, VAT ID) when present,
otherwise the customer's profile (company, name, address, VAT ID).

Lines:
- Order: base package, one-off answers, extras (net), then the discount line if any. Recurring
  prices (maintenance, hosting) are listed under "After launch, billed separately" without amounts
  in the totals.
- Bill: its lines (hours × rate or fixed), then the discount line.

Totals by kind:
- `invoice` (the payment covers everything at once): net, VAT (or tax note), gross = paid.
- `deposit` (a payment that leaves an open balance): the full order/bill for reference, then
  "Advance payment N % / partial payment": net, VAT, gross = this payment.
- `final` (the payment that brings the balance to zero after earlier payments): all lines and
  totals, then each earlier invoice by number and date with its net, VAT and gross deducted, then
  the remaining amount = this payment.

The net and VAT of a deposit come from the order snapshot (`depositNet`, VAT on it); for a manual
partial payment the net is derived from the gross at the document's VAT rate (rounded half up) and
the final invoice absorbs any cent difference.

Tax notes follow the `smallBusiness` setting and the document's VAT:
- small business and 0 % → "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet." (English equivalent);
- not a small business and 19 % → rate and VAT amount;
- reverse charge (only while not a small business) → "Steuerschuldnerschaft des
  Leistungsempfängers" with the buyer's VAT ID;
- any other combination (0 % without § 19, 19 % while a small business) is a mismatch: no invoice
  is created and the admin is warned (§4), so no invoice carries a wrong tax statement.

Buyer details the law requires: Stripe always collects the billing address. A bank transfer can
only be invoiced when the customer's profile has name or company and a full address (the "Issue
invoice" save is refused with a message otherwise). A reverse-charge bill can only be sent when
the customer has a VAT ID.

Service date (§14 (4) Nr. 6):
- Bills: a new optional **Service period** (from / until, day picker) under "Bill details", locked
  once sent like the other content fields; when empty, it is taken from the lines' work dates
  (earliest–latest). Printed "Leistungszeitraum <from>–<until>" (or one date). With neither:
  "Leistungsdatum entspricht dem Rechnungsdatum".
- Orders: `invoice`/`deposit` paid before delivery → "Vorauszahlung; die Leistung wird
  voraussichtlich bis <order date + delivery days, working days> erbracht"; `final` →
  "Leistungsdatum entspricht dem Rechnungsdatum".
- Marked for the tax advisor's check.

Footer: seller name, address, tax number / VAT ID, bank (IBAN, BIC), email, website, page
"1 / 2". Paid stamp: "Bezahlt am <date> per <method>" — no payment request on the invoice.

Look: white A4 paper, dark-olive text, sage accents from the brand colours, generous whitespace,
one embedded open-licence font (Inter, OFL) with umlauts and €. The owner approves a rendered
sample PDF before the rest is wired up.

### 4. When invoices are created

One place handles every path by which a payment becomes paid (webhook, the reconcile check on
opening Payments or an order, a bank transfer in the admin): an `afterChange` hook on `orders` and
`bills` compares `payments` and `manualPayments` with the previous document and, for each Stripe
payment that is newly `paid` and each bank transfer whose **Issue invoice** box is newly ticked,
creates its invoice **in the same transaction** (passing `req`):

1. Skip if an invoice with that `paymentKey` exists (unique index as the last guard).
2. Take the next number from the counter (§5) — rolled back with the transaction, so no gaps.
3. Build the `data` snapshot from the stored order/bill, the seller settings and earlier invoices
   of the same order/bill.
4. Save the invoice record.

After the commit (`deferAfterCommit`), render the PDF from `data` and write it (§6). If seller
details are missing, step 2–4 are skipped, the admin sees a warning on the order/bill and the
owner's notification email says so; saving Invoice details then creates the missing invoices
(admin action "Create missing invoices" in Shop settings, also run on save).

If rendering fails, the record stays without `pdf`; the first download renders from `data` and
stores the file. A stored file is never rewritten.

Bank-transfer rows (`manualPayments` on orders and bills) get two fields: `issueInvoice`
(checkbox "Issue invoice") and a read-only `invoice` link. A row with an invoice is locked: its
amount, method and date keep their stored values, it cannot be removed, and restoring an older
version keeps it (orders get the same protection bills already have).

Payments that are not invoiced automatically, but flagged on the order/bill and in the owner's
email ("Not invoiced: refund or check"): money on a cancelled bill or cancelled order, and a payment
after the balance was already zero (overpayment, double payment). The cancellation step handles
them. Orders and bills with invoices cannot be deleted.

"Create missing invoices" (after seller details are filled in or a tax mismatch is fixed) only
covers payments from the day invoicing went live (a cutoff date stored when the feature is first
enabled), never older test payments.

### 5. Numbers

A small table `invoice_counters (range text primary key, last integer)`, written with
`INSERT … ON CONFLICT DO UPDATE … RETURNING` inside the invoice's transaction. Range =
`<prefix>-<year>` (year of `issuedAt` in Berlin), e.g. `RE-2026`. The first real range ever
created starts at `firstNumber`; later years start at 1. Format `<prefix>-<year>-<4+ digits>`. Test
mode uses the range `TEST-<prefix>-<year>` and prints a "TEST — not a valid invoice" watermark.
Test mode is decided per payment and stored on it when it is recorded (a Stripe test key, which
all keys are until launch, or a transfer recorded while Stripe runs in test mode), so a test
payment can never get a real number later.

### 6. Storage and download

- Folder from `INVOICE_DIR` (default `./private/invoices`, git-ignored; in production a Docker volume
  next to the media volume, included in backups). File `<year>/<number>.pdf`, written once
  (`wx`), SHA-256 stored on the record.
- Route `GET /api/invoices/<id>/pdf` (website app): allowed for the admin (Payload `users` session)
  or the owning customer (website session, same checks as the order pages). Streams the stored file
  with `Content-Disposition: attachment; filename="<number>.pdf"`, `Cache-Control: private,
  no-store`. Verifies the SHA-256; a mismatch is an error, not a re-render.

### 7. Customer account

- Sidebar: new item **Rechnungen / Invoices** right below Payments (`/account/invoices`).
- Page: a list, newest first: number, date, kind, for (order number + service / bill number +
  title), amount, a **Download PDF** button. Empty state text. Phone-width friendly.
- Order detail: each paid payment row gets "Rechnung RE-… herunterladen / Download invoice".
- Bill detail: the same for its payments (replaces the "Invoice no." text from the invoicing tool
  for new invoices; the old field stays for existing bills).

### 8. Admin

- **Shop → Invoices**: read-only list (number, kind, customer, order/bill, amount, date, test),
  a download button on each record.
- Orders and bills: an "Invoices" join with the same download.
- Shop settings: Invoice details group and "Create missing invoices".

### 9. Docs and plan

PLAN.md: remove "an invoice engine" from "Do not build", add the `invoices` collection, the private
folder to running costs/backups, and the next step (cancellation invoices). `docs/shop.md`: an
Invoices section (settings, numbering, test mode, storage, download, tax-advisor points).

## Calls made by Claude (for the owner to check)

- Invoice date = creation date; payment date printed separately.
- Bank transfers need the customer's full address before "Issue invoice"; reverse-charge bills need
  the customer's VAT ID before sending.
- Bills get an optional Service period; otherwise line work dates, otherwise "entspricht dem
  Rechnungsdatum".
- Refund-bound money (cancelled documents, overpayments, double payments) is flagged, not invoiced.
- Explicit `smallBusiness` setting; a tax mismatch blocks the invoice instead of printing a wrong note.
- Test mode stored per payment; "Create missing invoices" never backfills older payments.
- `firstNumber` only for the very first real range; orders and bills with invoices can't be deleted.
- The bill detail page gets download links too.

## Points for the tax advisor before launch

Wording of the service date for prepaid orders, deposit/final invoice layout, the §19 note,
invoice language (English invoices for German customers), and the numbering format.

## Left to the builder

Exact component structure of the PDF template, the font files' source, icon choice, file and
function names, test layout, migration names, and the admin UI component for downloads.
