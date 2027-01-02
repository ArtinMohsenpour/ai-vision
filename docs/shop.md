# Shop: service ordering and Stripe payments

Customers configure a service (base package plus extras), pay once or a deposit through Stripe's hosted payment page, and follow their orders in their account. Round 1 covers one-off payments and deposits; monthly items come in round 2. Design: `docs/superpowers/specs/2026-11-20-service-ordering-design.md`.

## Set up a service for ordering

1. In the admin, open **Pages → Service pages → (service) → Ordering**.
2. Choose **Order online** (or **Request a quote**, which shows a link to the quote form, see "Quote requests").
3. Fill in the base package: name, description, "Included in every order" points, **base price (net)** and delivery days. Optional: a **deposit %** (empty, 0 or 100 = pay everything at checkout). Optional maintenance plans (net, per month): **Maintenance from** (the basic plan, shown as "Optional maintenance from €50 a month" on the pricing table and the package card), **Maintenance Plus** (one price that covers every extra) and **Free hours a month with Plus**. Each extra can carry a **Maintenance add-on (per month)** that the basic plan adds when that extra is chosen (Websites: +€20 each for the CMS and online payments). Leave a plan empty to not offer it.

**Order questions** (Ordering tab → **Questions**, above Extras) are asked first on the order page as step 1, "Your project". Each question has 2–6 answers; nothing is preselected and every active question must be answered before "Continue to payment" (otherwise the page shows a note and moves focus to the first open question). Each answer can carry:

- a **one-off price (net)** and **extra working days**: added to the order as a line after the base package, part of the subtotal, the deposit and the Stripe payment;
- a **recurring price (net)** billed **per month** or **per year** (for example hosting): shown in the summary's "After launch" box and saved on the order, but **not charged at checkout**, like maintenance.

Hosting monthly and hosting yearly are two answers with their own prices. Answers stay in the URL (`?answers=<question>:<answer>,…`) and the browser's saved selection. Checkout prices them again on the server (`quoteOrder` and `unansweredQuestions` in `src/lib/shop/pricing.ts`); an unanswered question (for example one added after the page loaded) or an answer that no longer exists counts as a changed offer. Every answer is saved on the order (`snapshot.answers`: question, answer, one-off price, days, recurring price and interval) and shown on the customer's order page and in both payment emails. Switch off **Active** to stop asking a question without deleting it.

For hosting and domain charges, open **Service pages → Ordering → Questions**, turn on **Hosting and domain billing** for the relevant question, and set a recurring net price and interval on each paid answer. Websites and Online shops use their existing prices. Publish the service to apply changes to future orders. Monthly hosting goes into one project subscription, combined with Basic or Plus maintenance when selected. The customer can authorize the displayed monthly total at checkout or activate it from the project after delivery and full payment. Existing subscriptions can be changed through a replacement offer in **Orders → Automatic maintenance and hosting billing**.

For yearly hosting, find the agreed annual amount and selected answer on the order in Payload. Each year, create and send a payment request from **Shop → Bills** for that customer. The annual amount is saved for manual billing. Projects ordered before hosting billing was enabled keep their existing agreements and subscription amounts.

On the order page the customer then picks **No maintenance**, **Maintenance** (start price plus the add-ons of the chosen extras) or **Maintenance Plus**. The choice stays in the URL (`?maintenance=basic|plus`) and in the browser's saved selection, so it survives sign-in. At checkout the server prices the plan again from the published service (`quoteMaintenance` in `src/lib/shop/pricing.ts`); a plan that is no longer offered counts as a changed offer. Both monthly offers are recorded with the order’s extras for later use in My Projects. The selected plan is saved on the order (`snapshot.maintenancePlan`, `maintenanceMonthly`, `maintenancePlusHours`) and shown in the order summary, the payment email and the customer's order page, but **it is not charged at checkout**: Stripe takes only the one-off order. When customers authorize automatic maintenance at checkout, Stripe saves their payment method and the plan starts automatically after delivery and full payment. Customers can withdraw this authorization before the plan starts. After delivery, those who skipped maintenance can subscribe from **My account → My Projects** using the price for their project and its extras. Website maintenance starts at €50 net and the €20 CMS add-on makes it €70 net. New project Maintenance Plus offers use €200 net per month.
4. Add extras: title, one-line summary, **price (net)**, extra working days and, under **Preview**, a description, "What you get" points and an image (or an icon when there is no image). Drag to reorder; switch off **Active** to hide an extra without deleting it.
5. Switch the language at the top to add English texts (English falls back to German).
6. **Publish.** Draft changes never reach the website or checkout.

Prices are typed in euros ("350" or "1.200,50") and stored as cents. Existing orders keep the prices they were ordered at.

## Shop settings

**Shop → Shop settings** applies to every service:

| Setting                  | Effect                                                                                                                                                                                                                                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Online ordering is open  | Off hides every order button and blocks checkout. Quote links stay.                                                                                                                                                                                                                                        |
| VAT                      | 0 % (small business, §19 UStG) or 19 %, added on top of net prices. Every customer pays the same, whatever their country. Before launch, confirm with the tax advisor: a business customer in another EU country is normally reverse-charged (§13b UStG), so such an order may have to go through a quote. |
| Price note               | Shown under totals, e.g. "All prices net plus 19% VAT".                                                                                                                                                                                                                                                    |
| Order notification email | Receives an email for every confirmed payment.                                                                                                                                                                                                                                                             |

## Orders

Checkout creates an order with a price snapshot and status **Awaiting payment**. Only Stripe's webhook confirms payments; the redirect back from Stripe changes nothing. Unpaid orders whose Stripe page expired (after 1 hour) are cancelled and hidden from the customer.

In **Shop → Orders** the owner:

- sets the **work status** (New → In progress → Delivered → Completed, or Cancelled);
- turns on **Request remaining balance** when the rest of a deposit order is due. The customer gets one email and a "Pay remaining" button in their account;
- records money received outside Stripe (for example a bank transfer) under **Payments outside Stripe**. Paid, balance and payment status update on save;
- opens a payment in the Stripe dashboard from **Stripe records and billing address**;
- refunds in the Stripe dashboard. The webhook marks the order refunded or partly refunded.

Snapshot, Stripe payments and billing details are read-only. A customer with orders cannot be deleted (orders are kept for 8 years).

## Quote requests

For custom work, a customer asks for a quote instead of ordering a package.

- **Where they come from.** On the order page, the **Choose a package / Request a quote** switch sends the customer to `/services/<slug>/quote`. The form asks the service's questions (without prices), then a description (20–5,000 characters). Signed-out visitors sign in or register first; their answers stay in the URL and the description stays as a draft in this browser (7 days, never in the URL).
- **Owner email.** Every new request emails the **Order notification email** from Shop settings (number, service, customer, link to the request in the admin).
- **Admin.** **Shop → Quote requests** (numbers `A-<year>-0001`). The customer's words, answers and service are read-only. The owner sets the **status** (New → In review → Answered, or Declined), writes the **reply** (the customer sees it) and keeps private **notes**. Saving a reply moves New or In review to Answered. Customers are **not** emailed about a reply: the owner contacts them. From a request the owner can create a linked bill.
- **Customer.** `/account/requests` lists their requests; the detail page shows the answers, the description, the status, Rheino's answer and any linked payment requests.
- **Project tracking.** When a quote goes ahead, open **Project tracking** on the request. Enter an optional project name and choose its work status. Saving adds it below orders in **My Projects**, with a link back to its request and bills. **Quote only** keeps it in Requests. Quote pickers show the request number, project or service name, and customer name.

## Bills

A bill is the website's "Zahlungsanforderung / Payment request": a request to pay a price agreed for custom work. It is not an invoice. The real invoice comes from the invoicing tool; enter its number in **Invoice number** and the customer sees "Invoice no. …".

In **Shop → Bills** (numbers `Z-<year>-0001`) the owner:

1. **Creates** a bill: choose the quote request (the customer is taken from it), enter a custom bill number or leave it blank, write a **title** and an optional description, and add lines.
2. **Lines** are **hourly** (hours, up to two decimals, times an hourly rate) or **fixed** (one amount). Prices are typed in euros. A line total is rounded to whole cents. 1–50 lines.
3. **VAT** defaults to **Shop settings → VAT**. The bill editor also offers 0% and 19% overrides. The totals preview uses the line prices and rounds VAT per line. For a business customer in another EU country choose **No VAT: reverse charge**; the customer then sees the reverse-charge note. Reverse charge can be sent only while Shop settings charge 19 % (at 0 % there is no VAT to reverse). The rate is frozen when the bill is sent.
4. **Sends** it (status **Sent**). The total must be between 0,50 € and 100.000 €. From then on it is **locked**: customer, request, title, description, lines and totals can no longer change. Still editable: status (to Cancelled), invoice number, bank transfers and notes. The customer sees it under **Payments** the moment it is sent. The "a bill is waiting" email is not built yet (planned later; `sentAt` marks the moment), so tell the customer yourself.
5. **Cancels** a sent bill (final) only while nothing is paid or pending. Open Stripe pages are expired. A draft is deleted, not cancelled.
6. **Duplicates** a bill: this makes a fresh draft.
7. Records **bank transfers** under **Payments outside Stripe** (gross amount, method, date). Paid, balance and payment status update on save. Saving a payment that changes the balance also closes any open Stripe payment page for another amount, so nobody pays the old amount (Stripe's `checkout.session.expired` event then updates the bill). A balance below 0,50 € cannot be paid through Stripe (Stripe's minimum): the customer sees "The remaining amount is too small to pay online. We'll get in touch." instead of the Pay button; record the rest by hand.
8. **Refunds** in the Stripe dashboard. The webhook marks the bill refunded or partly refunded.

Use the document menu to delete an unused bill, including an unpaid sent or cancelled bill. Bills with Stripe checkout history or recorded payments are retained. An unpaid bill can be cancelled while no payment is processing. Each sent bill on a quote has its own payment page. Deleting a request only unlinks its draft bills. Quote requests and draft bills go with the customer; so do old versions of a draft that was later moved to another customer.

Paying: `/account/payments/<id>` shows **Pay €X** with the AGB checkbox while the bill is sent and at least 0,50 € is due. It opens Stripe's hosted Checkout (nothing paid yet: one line per bill line plus VAT; after a bank transfer: one "Remaining amount" line). An open Stripe page is reused only when its amount equals the balance due; otherwise it is expired and a new one is created. The redirect back never marks anything paid. If saving a new Stripe payment fails right after Stripe created the session, Stripe refuses the same payment attempt for 24 hours (same idempotency key, other parameters): record a bank transfer or wait a day.

The note under the totals follows the bill's own VAT, which is frozen when it is sent: the **Price note** from Shop settings while the shop still charges that rate, otherwise a fixed text for the bill's rate ("No VAT charged (small business, § 19 UStG)." or "All prices net plus 19% VAT."); reverse charge bills keep the reverse-charge note. A cancelled bill says it is cancelled; if money arrived on it anyway, the page and the "Payment received" email tell the customer it will be refunded.

## Products

Products (`docs/cms.md`) can be ordered online like services: log in, choose a package, pay through Stripe. Open **Pages → Product pages → (product) → Ordering** and choose **Order online**.

- **Packages** (up to six): name, price (net), a short line, included points, and how it is paid. **Every month** starts a subscription; **Once** becomes a normal order with its invoice, work status and discount codes. Prices of running subscriptions never change when you edit a package.
- **Free months** apply to subscriptions, once per customer and product. The customer enters a payment method at the start; Stripe collects after the free time.
- **We set it up first:** for a product that only works once you have done something, like the glasses try-on. The free months start again when you press **Ready** on the subscription. If you have not pressed it three days before they end, they extend themselves by one month and you get an email. So nobody pays before it works. The one exception: a customer who cancelled and comes back has no second free time and pays at once; the email to you says so.
- **What happens after the order** is shown on the order page, in the account and in the confirmation email. Say there what you need from the customer.

**Free-month codes** (**Sales & billing → Free-month codes**) give a new customer more free months, for example three instead of one for a shop you visited. The months are the total, not extra. A code works for **one customer** or for any number until its end date, and for one product or all. Customers type it on the order page, or you send a link: `/produkte/<slug>/order?code=THE-CODE`. Discount codes are separate and never touch subscriptions.

**Product subscriptions** lists who ordered what. The price, package and free months were agreed at checkout and cannot be edited; **Ready** and **Cancel for the customer** are buttons, notes are yours. The same customer can have one running subscription per product. A record that stays **checkout** or **expired** is an unfinished order. Statistics shows ordered products still to set up and the monthly amount.

**What customers see:** packages on the product page, `/produkte/<slug>/order`, and **Mein Konto → Meine Produkte** (`/account/products`) with the state, the next payment, **change package** (at once; Stripe settles the difference with the next payment) and **cancel** (to the end of the paid month or the free time, no notice period). Stripe's invoices appear under Payments. Emails: order confirmed, ready, free time ends in three days.

While online ordering is closed in Shop settings, prices still show and the buttons lead to the contact form.

Code: `src/fields/product-ordering.ts`, `src/collections/ProductSubscriptions.ts`, `src/collections/TrialCodes.ts`, `src/lib/shop/product-*.ts`, `trial.ts`, `trial-codes.ts`; the Stripe part is shared with maintenance (`maintenance*.ts`, kind `product`). Tests: `tests/int/product-orders.int.spec.ts`, `tests/e2e/product-orders.e2e.spec.ts`.

## Discount codes

**Shop → Discount codes** holds percentage discounts for online orders and bills. Maintenance plans, hosting and other recurring prices are never discounted.

| Field | Rule |
| --- | --- |
| Code | 3–24 letters, digits, `-` or `_`; saved in capitals, customers may type any case. Unique. |
| Discount (%) | A whole number from 1 to 50. More is refused by the admin form, by the server on every write (also scripts and the API) and by a database CHECK constraint. |
| Maximum discount (net) | Optional cap in euros, e.g. 50 % but at most 300 €. |
| Usage | **One use in total** or **Unlimited until the end date**. |
| Valid from / until | Required. From the start of the first day to the end of the last day, Berlin time. |
| Active | Switch off to stop a code early. |

The sidebar **Status** shows Off, Scheduled, Running, Ended or Used; **Orders with this code** and **Bills with this code** list where it went. A code linked to an order or bill can't be deleted (switch it off instead).

How a discount is calculated: the percentage of the **net subtotal** (base, one-off answers and extras, or a bill's lines), rounded to whole cents and capped at the maximum. VAT is charged on the discounted amount (rounded per line; the discount counts as one negative line) and a deposit is taken from the discounted amount. Stripe shows the lines at list price, the VAT line, and the discount as a one-time coupon named "Rabattcode CODE" / "Discount code CODE", so it charges exactly our total. Deposit and balance payments already contain the discount and carry no coupon.

- **Order page.** The order summary has a **Discount code** field. **Apply** checks the code on the server (rate-limited) and shows the discount line; the code stays in the URL (`?code=`) through sign-in and Stripe's back button. Checkout checks the code again, prices it on the server and saves it on the order (`discountCode` and `snapshot.discount`: code, percent, limit, amount). The customer's order page and the payment emails list it.
- **Bills.** Choose a code under **Line items and totals → Discount code** on a draft. Saving checks it (a code that starts later may wait on a draft); sending checks it again, and from then on code and amounts are locked with the rest of the bill. The bill totals box previews the discount. Duplicating a bill drops the code.
- **One use in total.** An order holds the code from checkout until its Stripe page expires unpaid (then it is free again); a paid, pending or bank-transfer order keeps it for good, even if refunded. A sent bill holds it, a cancelled unpaid bill frees it. Checkouts and bill sends take a database lock on the code, so two can never both get it. A customer who comes back from Stripe and checks out again with the same code may: their earlier payment page is closed first.

Code: `src/collections/DiscountCodes.ts`, `src/lib/shop/discount.ts` (rules and amounts, shared with the order page), `src/lib/shop/discount-codes.ts` (lookups, use, lock), `checkout.ts`, `bill-lifecycle.ts`, `src/components/shop/order-configurator.tsx`, `src/components/admin/bill-summary-view.tsx`. Tests: `tests/int/discount-codes.int.spec.ts`.

## Invoices

Every payment of an order or a bill gets an official, numbered invoice (PDF), created by the website. Design: `docs/superpowers/specs/2026-12-07-invoices-design.md`. Maintenance plans keep Stripe's own invoices.

**Before the first invoice:** fill in **Shop → Shop settings → Invoice details**: legal name, street, postal code, city, country, email, IBAN, and the tax number (Steuernummer) or VAT ID. Optional: phone, website, bank, BIC, footer note. **Small business under § 19 UStG** (on by default) decides the tax note. The **number prefix** (`RE`) and **first number** (only for the very first real invoice, for example to continue from a previous tool) set the numbering. Without the required details no invoice is created; the payment still goes through and the order or bill shows why. **Invoicing started** is set automatically when the details are first complete.

**When invoices are created**

- A Stripe payment that is confirmed (webhook or the check when a customer opens their account) gets its invoice in the same database transaction.
- A bank transfer under **Payments outside Stripe** gets its invoice only when you tick **Issue invoice** and save. Until then you can correct or remove the row; once it has an invoice the row is locked (also when restoring an older version). The customer's profile needs a full address first (name or company, street, postal code, city).
- Kinds: one payment for everything → **Rechnung / Invoice**; a part (deposit, partial payment) → **Anzahlungsrechnung / Advance invoice**; the payment that completes it → **Schlussrechnung / Final invoice**, listing everything and deducting the earlier invoices by number.
- No invoice (shown in **Invoices for these payments** on the order or bill, and in your payment email): money on a cancelled order or bill or more than owed (refund it), seller details missing, or VAT that does not match the § 19 setting (a 0 % document while not § 19, or 19 % while § 19). After fixing details or the § 19 setting, save Shop settings or press **Create missing invoices**: payments since **Invoicing started** get their invoices; older ones never.
- A reverse-charge bill can only be sent when the customer has a VAT ID.

**Numbers:** `RE-<year>-0001`, gapless and in issue order (a counter row per year, taken inside the invoice's transaction). While Stripe runs with test keys every invoice is a test invoice: range `TEST-RE-<year>-…`, a "TEST" watermark, marked "Test" in the account. Test invoices are removed together with their order or bill; real invoices block deleting it.

**What is printed:** Rheino logo, seller, the customer's address in the window position (DIN 5008), number, invoice date, customer number (`K-0042`), order or payment request number, service date (bills: **Service period** on the bill, else the dates of its lines, else the invoice date; orders: "paid in advance, service expected by …" or, on the final invoice, the invoice date), lines with hours × rate, discount, net, VAT or the § 19 / reverse-charge note, "Paid on … by …", recurring prices billed separately, and the seller's contact, tax and bank details. The language is the one the customer paid in.

**Unchanged for 8 years:** the invoice record keeps a snapshot of everything printed (`data`) and cannot be edited or deleted. The PDF is drawn once from it (`@react-pdf/renderer`, Inter font) and stored in the private folder `INVOICE_DIR` (default `./private/invoices`, never in `media`) as `<year>/<number>.pdf` with its SHA-256. A download checks the checksum; a missing or changed file is an error, never a silently new document. **Back up `INVOICE_DIR` together with the database.**

**Downloads:** customers under **Account → Invoices** (`/account/invoices`, below Payments), next to each paid payment on the order page, and on the bill page; the admin in **Shop → Invoices** and on each order and bill. Route: `GET /api/invoice-pdf/<id>`, only for the owning customer or the admin (404 otherwise).

**Not built yet:** cancellation invoices (Stornorechnung) for refunds (needed before launch), sending the PDF by email, e-invoice formats (XRechnung/ZUGFeRD). Before launch the tax advisor checks a sample: the service-date wording for prepaid orders, the advance/final layout, the § 19 note, English invoices for German customers and the numbering.

Code: `src/lib/invoices/` (`compose.ts` rules, `issue.ts` issuing and status, `number.ts`, `seller.ts`, `storage.ts`, `download.ts`, `pdf/`), `src/collections/Invoices.ts`, `src/globals/ShopSettings.ts`, `src/app/(frontend)/api/invoice-pdf/[id]/route.ts`, `src/components/account/portal-invoices.tsx`, `src/components/admin/invoice-*.tsx`. Tests: `tests/int/invoice*.int.spec.ts`, `tests/e2e/invoices.e2e.spec.ts`.

## What customers see

- `/pricing`: the **Pricing table** content item (`docs/cms.md`): every service with ordering open (and quote services) with its "from" price, delivery time, deposit, included points and extras. A single orderable service is shown as one wide featured card. "Included in every order" starts collapsed on every card and slides open on click (`Collapsible` in `src/components/site/collapsible.tsx`, the same animation as the FAQ). Editor cards (maintenance, custom project) follow, then a row of guarantees. The VAT wording ("no VAT added (§19 UStG)" or "plus 19% VAT") follows **Shop settings → VAT**. If the page has no Pricing table item, the table appears under the heading, so prices are never missing. Code: `src/components/shop/pricing-table.tsx`.
- Any page with a **Package and price** content item (`docs/cms.md`): the live base package, extras and prices of the chosen service, with the order button while ordering is open.
- `/services/<slug>/order`: numbered steps (1 Your project, 2 Extras, 3 Maintenance; steps a service doesn't have are skipped), the configurator with the focused extra's picture or short video on top of the preview (rounded frame; videos play muted in a loop, with controls instead of autoplay for reduced motion), the maintenance choice, live total and delivery estimate. The selection stays in the URL (`?extras=…&maintenance=…&answers=…`), so it survives login and sign-up (including email verification).
- `/services/<slug>/quote`: the quote form (questions without prices, a description, then **Send request**). The order page has a **Choose a package / Request a quote** switch at the top.
- `/account/requests`: their quote requests and Rheino's answers.
- `/account/payments`: their payment requests, requested order balances and maintenance offers. Requested balances appear under **Open payments** and link to checkout on the order page. `/account/payments/<id>` shows bill lines, VAT, total, invoice number, payments made and the **Pay** button.
- `/account/orders`: their orders; `/account/orders/<id>`: details, payments, billing details and the balance button.
- The site says: "Secure payment by Stripe. Your card details go straight to Stripe. We never see or store them." Rheino stores the account and the order, never card or bank details.

## Automatic maintenance billing

Customers can subscribe to standalone maintenance in **My account → Payments → Maintenance plans**. They can also activate maintenance selected with a delivered, fully paid project.

- **Shop → Maintenance plans** controls the available packages and prices. Website Maintenance and Website Maintenance Plus start with the existing €50 and €200 net monthly website prices. Edit either language with the CMS locale selector.
- **Shop → Customers → Maintenance subscriptions → + New** or **Quote requests → Maintenance offers → + New** creates a monthly offer. Pick a package or set a custom price. Save as **Draft** until ready, then choose **Send to customer**. The customer receives an email and sees the recurring offer under **Open payments**. They approve the amount and complete Stripe Checkout before billing starts. The **Bills** list creates one-time charges.
- Open **Automatic maintenance and hosting billing** on an order or maintenance subscription and select **Prepare replacement offer**. The linked draft starts with the current price. Edit the monthly price and the customer-facing description, then select **Send to customer**. The customer can activate it after Stripe confirms the old plan has ended.
- Select **Schedule cancellation** on the same CMS record to review the effective date before confirming. The customer portal shows the scheduled date. The same notice period applies to CMS and customer cancellations.
- Payments shows open invoices, payment history and the current monthly maintenance total. Stripe issues a recurring invoice automatically. The Payments page shows recent Stripe invoices, and **Payment methods and invoices** opens the full history in Stripe.

- The customer accepts recurring billing on the order page and authorizes their selected payment method at Stripe Checkout. Stripe bills the remaining days of the first month and renews on the first of each month. The monthly price uses the order’s agreed maintenance amount and VAT rate. Review the German VAT treatment for cross-border or previously agreed orders before enabling automatic maintenance for them.
- To skip a month, cancel before midnight in Berlin at the start of the day 14 calendar days before that month. For December, the cutoff is the start of November 17. Requests after the cutoff stop billing at the following month boundary. The account shows the effective date before confirmation. The Stripe portal handles invoices and payment methods. Customers schedule cancellation in Rheino so the same notice rule applies.
- Enable cards and eligible SEPA Direct Debit in Stripe's payment method settings. PayPal can appear once Stripe enables recurring PayPal for the account. In Stripe Billing configure payment-failure and authorization emails and recovery, and keep SEPA debit notification emails enabled. The site displays Stripe’s latest invoice status.
- Extend the existing webhook endpoint and local Stripe listener with `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.trial_will_end`, `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`, `invoice.voided`, `invoice.marked_uncollectible`, `charge.dispute.created`, and `radar.early_fraud_warning.created`. Keep the events listed below, including `charge.refunded`. Stripe controls renewal timing. The app does not run a billing job.
- Check **Orders → Automatic maintenance and hosting billing** in the CMS or use Stripe Dashboard for the complete invoice history. For customers already billed manually, coordinate the switch to prevent two invoices for the same month.

## Stripe test setup

Stripe stays in test mode until the business registration. Live keys are refused.

1. In the Stripe dashboard (test mode), copy the secret key into `.env` as `STRIPE_SECRET_KEY=sk_test_…`. No publishable key is needed.
2. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli), run `stripe login`, then keep this running while you test payments (current CLI versions need the events listed):

   ```bash
   stripe listen \
     --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,charge.refunded,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.trial_will_end,invoice.finalized,invoice.paid,invoice.payment_failed,invoice.payment_action_required,invoice.voided,invoice.marked_uncollectible,charge.dispute.created,radar.early_fraud_warning.created \
     --forward-to localhost:3000/api/stripe/webhook
   ```

   Use the same Stripe sandbox as the app and put its signing secret (`stripe listen --print-secret`) into `.env` as `STRIPE_WEBHOOK_SECRET`. Use your dev server's port if it differs from 3000. If the webhook returns 400, check that its signing secret matches. Opening Payments or an order checks recent unsettled Checkout sessions directly with Stripe, including maintenance. Stripe must confirm payment before it appears as paid.

   Events sent while nothing was listening are not delivered later. Re-send a missed one with `stripe events resend evt_…` (find it with `stripe events list --type checkout.session.completed`).

3. Order a service with the test card `4242 4242 4242 4242`, any future date and any CVC. The order turns **Paid** and both emails arrive (Mailpit at http://localhost:8025 when `RHEINO_MAILPIT=1`).

The bill flow was tested end to end on 2026-11-29 with a real Stripe test Checkout plus a signed test webhook (`tests/e2e/bills.e2e.spec.ts`).

Webhook events used: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`. Bills use the same events and the same endpoint: the session metadata `billId` selects the bill branch (the session must also be stored on that bill). Each event is processed once. A payment on a cancelled bill is recorded and the owner is told to refund it in Stripe. In production, create an endpoint for `https://<domain>/api/stripe/webhook` with these events and use its own signing secret.

## Code

| Area                  | Files                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| Prices, VAT, deposits | `src/lib/shop/pricing.ts`, `money.ts`, `payment-state.ts`                                                   |
| Admin fields          | `src/fields/ordering.ts`, `src/fields/money.ts`, `src/globals/ShopSettings.ts`, `src/collections/Orders.ts` |
| Checkout              | `src/lib/shop/checkout.ts`, `actions.ts`, `stripe.ts`                                                       |
| Webhook and emails    | `src/app/(frontend)/api/stripe/webhook/route.ts`, `src/lib/shop/webhook.ts`, `email.ts`                     |
| Pages                 | `src/components/shop/`, `src/components/account/portal-order*.tsx`                                          |
| Quote requests        | `src/collections/QuoteRequests.ts`, `src/lib/shop/quote-actions.ts`, `quote-request.ts`, `quote-page.ts`, `quote-draft.ts`, `quote-description.ts`, `src/components/shop/quote-form.tsx`, `src/components/account/portal-request*.tsx`, `quote-sent.tsx` |
| Bills                 | `src/collections/Bills.ts`, `src/lib/shop/bill-pricing.ts`, `bill-lifecycle.ts`, `bill-visibility.ts`, `bill-checkout.ts`, `bill-webhook.ts`, `bill-email.ts`, `settle-payment.ts`, `src/components/account/pay-bill.tsx`, `portal-bill*.tsx` |
| Tests                 | `tests/int/shop-*.int.spec.ts`, `tests/e2e/shop.e2e.spec.ts`, `tests/e2e/account-orders.e2e.spec.ts`        |
| Tests (quotes, bills) | `tests/int/quote-*.int.spec.ts`, `tests/int/bill-*.int.spec.ts`, `tests/int/quote-requests-bills-access.int.spec.ts`, `tests/e2e/quote-request.e2e.spec.ts`, `tests/e2e/bills.e2e.spec.ts` |
