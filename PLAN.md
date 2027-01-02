# Company website — build plan

The public website for a small software and AI studio in Cologne, Germany. It presents services, sells fixed-price packages with optional add-ons, takes custom requests through quotes, and gives customers an account area. Payload CMS controls all content, prices and customer data. Running costs must stay at about €10–15 per month.

## 1. Requirements

- **Content.** Every text, image, page, the navbar, the footer, every package, add-on and price is editable in the Payload admin, in German (default) and English.
- **Admin.** One admin (the owner) logs into the Payload admin at `/admin`. They manage content, customers, orders, quote requests, bills, inquiries and free grants.
- **Customers.** Customers have accounts on the website, never in the admin. They can register, verify their email, log in, reset or change their password, edit their profile and company details, order packages, pay, see orders, request quotes, pay bills, and manage subscriptions through Stripe's customer portal.
- **Customer type.** Business customers only (§14 BGB): freelancers, small companies, shops, restaurants, and mid-sized companies for websites and software (decided 2026-12-19). Registration requires business confirmation. The company or trade name is optional at signup.
- **Pricing model.** Packages have a "from" base price, for example a website from €200. Customers can add add-ons. Custom work goes through a quote request, then a bill, then payment.
- **Constraints.** Low cost: no background workers in the app (the optional n8n enquiry assistant runs as its own container, decided 2026-12-19), no external file storage, no custom checkout UI, no custom billing screens.

## 2. Stack

| Layer            | Choice                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| App              | Next.js (App Router) + Payload 3 in one app, TypeScript strict, Tailwind CSS                                                        |
| Database         | PostgreSQL via `@payloadcms/db-postgres`; reviewed migrations, schema push disabled in production                                   |
| Languages        | Payload localization (`de` default, `en`, German fallback) and next-intl for UI strings; German routes without a prefix (`/...`), English under `/en/...`             |
| Rich text        | Lexical                                                                                                                             |
| Images           | Payload `media` collection on a server volume (local disk) and Sharp; alt text required and localized                               |
| Logins           | Payload auth with **two separate auth collections**: `users` (admin only, `admin.user: 'users'`) and `customers` (website accounts) |
| Payments         | Stripe Checkout (hosted) + Stripe Customer Portal + webhooks; line items sent as `price_data` from Payload prices                   |
| Brand logos      | `simple-icons` (CC0 SVG paths), named imports only, shown single-color in the theme; curated list in `src/fields/brands.ts`             |
| Email            | `@payloadcms/email-nodemailer` with Brevo SMTP (free plan)                                                                          |
| Automation       | n8n (self-hosted container, pinned version, no public port) for the enquiry assistant: AI reply drafts via Gemini, admin-only, never sent automatically |
| Analytics        | Umami, self-hosted, no cookies                                                                                                      |
| Hosting          | One Hetzner CX33 VPS in Germany, Docker Compose: app, PostgreSQL, Caddy (TLS), Umami (see "Production hosting" below)            |
| Deploy           | GitHub Actions builds the image → GHCR → SSH to the server → `docker compose pull && up -d`                                         |
| Admin protection | Two-factor login for every admin, enforced in production ([docs/security.md](docs/security.md)). On Hetzner, Caddy also allows `/admin` and the `users` API only from the owner's IP or Tailscale network |

Rules:

- Keep `payload` and all `@payloadcms/*` packages on exactly the same version, with a Next.js version Payload supports.
- Turn GraphQL off.
- Generate types after every schema change.
- Store money as integer cents.

### Temporary portfolio hosting: Vercel + Neon (decided 2026-12-21)

Until the business registration (about six months), the site runs on Vercel so it is live on a real domain for SEO and performance work. The Hetzner setup above stays the production target; nothing here replaces it.

- **URL.** `https://ai-vision-three.vercel.app` (Vercel project `ai-vision`, production branch `main`). A custom domain replaces it later: then update `NEXT_PUBLIC_SERVER_URL` (read at build time, so redeploy) and only then set `SITE_INDEXING=on`.
- **Functions.** Pinned to `fra1` (`vercel.json`), next to the database. Request bodies are capped at 4.5 MB, so uploads in the admin must be smaller.
- **Database.** Neon project `ai-vision` (`calm-math-27580126`), branch `production`, Frankfurt. Vercel uses the pooled `DATABASE_URL`. Migrations don't run on deploy: run `pnpm payload migrate` with `DATABASE_URL` set to Neon's unpooled URL before deploying a schema change.
- **Media.** Neon Object Storage, private bucket `media`, through `@payloadcms/storage-s3` (`src/lib/media-storage.ts`). It is on only when `S3_BUCKET` is set; locally and on Hetzner media stays on disk. Files are still served by Payload at `/api/media/file/...`, so URLs stay on our domain.
- **Env (Vercel, Production only).** `DATABASE_URL`, `PAYLOAD_SECRET` (at least 32 characters, or the server does not start), `NEXT_PUBLIC_SERVER_URL`, `CUSTOMER_AUTH_IP_HEADER=x-real-ip`, `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`. Preview deployments get none, so they never touch this database.
- **Not available there.** SMTP (customer sign-up stays off without it), Stripe (no key, so checkout is off), Gemini chat, n8n, a self-hosted Umami (Umami Cloud works), the Caddy IP limit on `/admin`, invoice PDFs (`INVOICE_DIR` needs a lasting disk).
- **Move to Hetzner.** `pg_dump` the Neon database and `pg_restore` it into the server's PostgreSQL; download the bucket into the media volume (`neon buckets object get`); deploy without the `S3_*` variables; point DNS at the server. No database rows change.


### Company name and domain (open, 2026-12-22)

The owner decides after the holidays, in the next few weeks, between **Rheino** and **Helmaro** (current favourite). Until then the site keeps the name Rheino. Research: [docs/seo-top-3-report.md](docs/seo-top-3-report.md), sections 11 and 12.

| | Rheino | Helmaro |
| --- | --- | --- |
| Similar trademarks | High risk: live EU marks "RHINO" cover software development and web design | Only distant ones: HELIARO (food, retail), Belmaro (classes 9 and 20) |
| `.de` | Free on 2026-12-21 | Free on 2026-12-22 |
| `.com` | Not checked | Taken since July 2026, parked page |

Order of steps:

1. Owner research: search the company register (Handelsregister), say the name to a few people and have them write it down, get a trademark lawyer's opinion (essential for Rheino, short confirmation for Helmaro).
2. Decide on the name. Then buy the domain, apply for the trademark if wanted (€290), and register the business under it. Decide on the Gründungsstipendium.NRW before the registration.
3. If it's Helmaro: rename across the website (about 146 files mention Rheino), CMS content, logo, emails and the n8n workflow, before launch.

### Production hosting: Hetzner (researched 2026-12-21, start about February 2027)

On hold until about February 2027: nothing is registered or ordered yet. Prices are net and were researched on 2026-12-21; check them again at checkout. Rheino goes to production first; Media Studio (`../media-studio`) moves onto the same server about a year later.

- **Provider.** Everything at Hetzner (server, domain, mailboxes, backups): one account and one invoice, German data centres, a GDPR processing agreement, hourly billing, API, firewall and snapshots. Compared: netcup (cheaper with promotions, less consistent CPU, less flexible contracts), Contabo (cheapest, weaker performance and support), IONOS and Strato (dearer after the first year).
- **Server.** Hetzner Cloud **CX33** (4 vCPU, 8 GB, 80 GB), Nuremberg or Falkenstein: €8.49 + €0.50 IPv4 + ≈ €1.70 backups. Not the CX23 (€5.49 since Hetzner's 2026 price rises): 4 GB is tight for app, PostgreSQL, Umami and n8n, and too small once Media Studio joins. If the CX33 is sold out: CAX21 (Arm, €10.49), with images built for arm64 too.
- **Off-server backups.** Hetzner Storage Box **BX11** (1 TB, €3.20): database dumps, media and `INVOICE_DIR`, with a tested restore (phase G).
- **Domain.** Depends on the open name decision (see "Company name and domain"). `rheino.de` was still free on 2026-12-21. Hetzner: €1.00 a month (€12 a year). Cheaper alternative: INWX, about €4.65–5 a year. Avoid checkdomain (€19 a year after the first) and Strato (€17.88 a year after the first). Register in the owner's name and change the holder to the company after registration; since 2026 DENIC checks holder data, so enter it accurately.
- **Mailboxes** (info@ and the owner's address). Hetzner **Webhosting S**, used only for mail: ≈ €1.60 a month plus a one-off setup fee. Alternative with a better mail, calendar and office suite: mailbox.org (business prices changed on 2026-09-01; check them).
- **Emails sent by the website.** Brevo free plan (300 a day), as in the stack table. Set up SPF, DKIM and DMARC for both Hetzner mail and Brevo.
- **Total.** ≈ €17 a month net (≈ €20 gross) with the domain and mail at Hetzner.
- **Order of work.**
  1. After the name decision, the owner creates the Hetzner account (identity check), orders the domain, server, Storage Box and mail package, and sets up Brevo.
  2. Mailboxes and DNS records (SPF, DKIM, DMARC; Brevo domain authentication).
  3. Server: firewall, Docker Compose (app, PostgreSQL, Caddy, Umami, n8n), Caddy's `/admin` limit, deploy from GitHub Actions, backups with a restore test.
  4. Move off Vercel (see "Move to Hetzner" above), point DNS at the server, then phase H (including `SITE_INDEXING=on`). Do this before Stripe live payments: Vercel's Hobby plan is for non-commercial use only.
  5. About a year later: Media Studio on the same server, with its own domain, its own database in the same PostgreSQL, its own media folder and its own Caddy site.

## 3. Payload model

### Globals

Every fixed website page is its own global, with its own editor in the admin sidebar (the Taxful pattern). All pages, including the service pages collection, sit in one **Pages** sidebar group and share one model: heading (eyebrow, H1, subtitle, up to two buttons; on Home the **Hero** tab also offers a background override for the Rheino service map), page sections and SEO, with drafts and the last 25 versions. Pages are cached and refreshed on publish. See `docs/cms.md`. **Live preview** (Home and service pages only): the admin sees the real page beside the form; the draft autosaves about 2 s after the last change (Payload overwrites the last autosave, so no extra versions) and the preview re-renders from it. Preview routes `/preview/home` and `/preview/services/<id>` (English under `/en`) answer 404 to anyone but a `users` admin, read drafts uncached with `overrideAccess: false`, are `noindex` and blocked in robots.txt, and render the same components as the public pages. Config in `src/lib/preview.ts`; plan `docs/superpowers/plans/2026-12-20-live-preview.md`.

| Global              | Route         | Sidebar group | Fields                                                                                                            |
| ------------------- | ------------- | ------------- | ----------------------------------------------------------------------------------------------------------------- |
| `home`              | `/` · `/en` | Pages         | Page model and an ordered, bilingual portfolio of case studies (screenshot, role, highlights, technology, optional recording)                   |
| `services-overview` | `/leistungen` · `/en/services` | Pages | Page model                                                                                                        |
| `products-overview` | `/produkte` · `/en/products` | Pages | Page model; the published products are listed between heading and sections |
| `pricing`           | `/preise` · `/en/pricing` | Pages         | Page model; the price grid of orderable and quote services is rendered between heading and sections               |
| `about`             | `/ueber-uns` · `/en/about` | Pages         | Page model                                                                                                        |
| `how-it-works`      | `/so-arbeiten-wir` · `/en/how-it-works` | Pages       | Page model                                                                                                        |
| `faq`               | `/faq` · `/en/faq` | Pages         | Page model                                                                                                        |
| `contact`           | `/kontakt` · `/en/contact` | Pages         | Page model (contact form added with `inquiries` in phase E)                                                       |
| `impressum`         | `/impressum` · `/en/impressum` | Pages         | Page model                                                                                                        |
| `privacy`           | `/datenschutz` · `/en/privacy` | Pages         | Page model                                                                                                        |
| `terms`             | `/agb` · `/en/terms` | Pages         | Page model (AGB for business customers)                                                                           |
| `navbar`            | every page    | Site settings | Logo, items (link or dropdown, text or button), internal links (one grouped picker: website pages and service pages) or external URLs; drafts and versions |
| `footer`            | every page    | Site settings | Logo, tagline, contact block, link columns, social profiles, copyright, legal links; drafts and versions          |
| `shop-settings`     | –             | Shop          | Ordering open/closed, VAT (0 % §19 UStG or 19 %, same for every customer), price note, order notification email (admin-only), Invoice details (admin-only: seller, tax number/VAT ID, bank, § 19 status, number prefix, first number, invoicing start) |
| `guides-overview`   | `/ratgeber` · `/en/guides` | Pages | Page model; the list of published guides is rendered below the sections                                      |

### Content collections

| Collection     | Fields                                                                                                                                       |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `services`     | Slug, sort order, title, summary, key points, image, page sections, SEO; drafts and versions. Page at `/services/<slug>`. **Ordering** tab: mode (`off` · `order` · `quote`), base package (name, description, includes, price in cents, delivery days), deposit %, maintenance prices, order questions (question, help, active, 2–6 answers with one-off price, extra days and an optional recurring price per month or year), extras (title, summary, price, extra days, maintenance add-on, active, preview: description, "what you get", image or video, or icon) |
| `products`     | Ready-made software, apart from the services. Slug, state (`available` · `preparing`), sort order, name, audience, main sentence, summary, demo link and note, phone screenshot and note, page sections, SEO, **Ordering** tab (mode, packages with a monthly or one-off price, free months, set up first, next steps); localized; drafts and versions. Page at `/produkte/<slug>` · `/en/products/<slug>` only when available. See `docs/cms.md` and `docs/shop.md` |
| `guides`       | Slug, published at, last reviewed, title, summary, body (Lexical), related service, author, cover, n8n template URL, FAQ, sources, SEO; localized; drafts and versions. Page at `/ratgeber/<slug>` · `/en/guides/<slug>`; English only when title, summary and body are translated. Created as drafts by `POST /api/guides/draft` (`pnpm guide:draft`). See `docs/cms.md` |
| `authors`      | Slug, name, photo, role, bio, profile links (`sameAs`); localized text. Shown on guides and in their structured data |
| `case-studies` | Not built yet: title, client type, problem, solution, results, images, related service                                                       |
| `media`        | File, alt text (localized). Public images only: PNG/JPEG are converted to WebP on upload (only WebP stored), SVG kept; WebP sizes 400/768/1600 px |

Page sections are blocks (full width, two columns, three columns) stored as JSONB (`blocksAsJSON`). Each column holds content items: rich text, image, cards (optionally with icons), timeline, key facts, FAQ, package and price (live from a service's Ordering tab), service cards and buttons. New content items need no migration because sections are JSON. Sections are localized per language; English falls back to German.

### Shop collections

| Collection         | Fields                                                                                                                                                                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `customers` (auth) | Email, password, first name, last name, company or trade name, address, VAT ID (optional), phone, `businessConfirmedAt`, `stripeCustomerId`_, `suspended`_, `adminNotes`*                                                                                                            |
| `orders`           | Number (`R-<year>-<id>`), customer, locale, snapshot (service, base, extras, prices, VAT, total, deposit, delivery days, answers to the order questions with their one-off and recurring prices, chosen maintenance plan and its monthly price; recurring prices are billed after launch), payment status (`unpaid` · `deposit_paid` · `paid` · `refunded` · `partially_refunded`, derived from payments), work status (`awaiting_payment` · `new` · `in_progress` · `delivered` · `completed` · `cancelled`), Stripe payments (session, payment intent, amount, refunds), payments outside Stripe, balance request, billing details from Stripe, terms accepted at, admin notes*; versions on |
| `inquiries`        | Visitor contact form only. Name, email, company, topic, product, budget range, message, customer (optional), status (`new` · `contacted` · `quoted` · `closed`)                                                                                                                                                        |
| `quote-requests`   | Number (`A-<year>-<id>`), customer, service (with title and slug snapshot), locale, answers to the order questions, description, status (`new` · `in_review` · `answered` · `declined`), reply, replied at, linked bills, admin notes*. Customers read their own; created only by the server action |
| `bills`            | Number (`Z-<year>-<id>`), customer, optional quote request, title, description, lines (hourly: hours × rate, or fixed amount), VAT mode (shop or reverse charge), totals in cents, status (`draft` · `sent` locked · `cancelled`), invoice number from the invoicing tool (older bills), service period, payments (Stripe and manual, each with an invoice), payment status, admin notes*. Website name: Zahlungsanforderung / Payment request. Customers read their own once sent; versions on |
| `subscriptions`    | Customer, Stripe subscription ID, items, status, current period end. Updated only by webhooks                                                                                                                                                                                        |
| `product-subscriptions` | Customer, product, package with the agreed net price, VAT rate and free months, free-month code, set up first, ready since, terms accepted, Stripe subscription state, admin notes*. Created by checkout, updated by webhooks. Customers read their own. See `docs/shop.md` |
| `trial-codes`      | Code (unique, capitals), free months (1–12), optional product, usage (one customer · unlimited), valid from/until, active. Admin only. Never for one-off prices |
| `grants`           | Customer, granted package or add-on or credit, reason, valid until, created by                                                                                                                                                                                                       |
| `invoices`         | Official invoice per payment of an order or bill: number (`RE-<year>-0001`, gapless; `TEST-…` while Stripe is in test mode), kind (invoice · advance · final), customer, order or bill, payment key (unique), invoice date, paid date, method, language, `data` snapshot of everything printed, amount, PDF file name + SHA-256. Created only by the system; never edited or deleted (8 years). PDFs in the private folder `INVOICE_DIR`. Customers read their own. See `docs/shop.md` |
| `discount-codes`   | Code (unique, capitals), percent (1–50, enforced by field validation, a server hook and a database CHECK), optional maximum discount (net cents), usage (`single`: one order or bill in total · `unlimited`), valid from/until (Berlin days), active. Admin only. Applied to orders (customer enters it on the order page) and bills (admin chooses it on a draft); never to maintenance or recurring prices. See `docs/shop.md` |
| `customer-messages` | One-way updates to one customer (for example about a project): customer, optional project (order or quote request of that customer), language, subject, plain-text body, optional https link, status (`draft` · `sent`, locked once sent), sent at, emailed at, read at. Sending emails the full message (replies go to the contact address) and shows it under Messages in the account. Customers read their own sent messages; only the admin writes. No replies in the portal. Spec: `docs/superpowers/specs/2026-12-20-portal-messages-design.md` |
| `stripe-events`    | Event ID (unique), type, processed at. Hidden from the admin menu                                                                                                                                                                                                                    |
| `users` (auth)     | Email, password, first name, last name. Admin only                                                                                                                                                                                                                                                    |

\* Admin-only fields: customers can't read or write them.

## 4. Access rules

- **Public:** read published pages, globals, services (including their ordering prices), case studies, shop settings (except the notification email), and media. Never read drafts or version history, and never open a live preview route (404, no tokens or shareable links). Create inquiries (rate-limited).
- **Customer:**
  - Read and update their own `customers` record, except admin-only fields.
  - Read their own orders, quote requests, sent bills, sent messages and subscriptions.
  - Pay their own bills.
  - Start checkout through the server route.
  - Never create or edit orders directly. Never access `/admin`.
- **Admin:** everything.
- **Orders** are created only by the server checkout route, after it reloads every price from Payload.
- **Tests:** write integration tests for every rule, covering both allowed and denied cases.

## 5. Order and payment flow

Round 1 (built, see `docs/shop.md`; tested against Stripe test mode on 2026-11-20: full payment, deposit plus balance and expired session; refunds only with simulated events because the sandbox account cannot refund yet): one-off payments and deposits. Round 2: monthly items.

1. **Order page** (`/leistungen/<slug>/order`, English `/en/services/<slug>/order`). Shows the base package and the active extras with a preview. The running total in the browser is for display only. The selection lives in the URL.
2. **Order.** The customer must be logged in with a verified email (business confirmation happens at signup) and accept the AGB. Logged-out customers return to the same selection after login, signup and email verification. Billing name, address and VAT ID are collected on Stripe's page.
3. **Server.** Receives only the service, extra IDs and the terms checkbox, reloads the published prices from Payload (never the website cache), then calculates the totals in cents. VAT is rounded per line and sent to Stripe as its own line, so Stripe charges exactly our total.
4. **Order record.** Created with a full price snapshot and work status `awaiting_payment`.
5. **Stripe Checkout session** in `payment` mode, expiring after 1 hour. Deposit: only the deposit (plus its VAT). The rest is requested by the admin later ("Request remaining balance") and paid from the customer account, or recorded as a bank transfer.
6. **Webhooks** (`checkout.session.completed` · `async_payment_succeeded` · `async_payment_failed` · `expired`, `charge.refunded`).
   - Verify the signature on the raw body; reject live events before launch.
   - Record the event in `stripe-events` and update the order in one transaction; a repeated event ID is skipped.
   - The session must belong to the order; metadata alone never selects an order.
   - Email the customer and the admin after the commit.
7. **Round 2: subscription webhooks** keep `subscriptions` in sync. Customers manage cards and cancellations in the Stripe Customer Portal.
8. **Custom work:** quote request → the owner answers and sends a bill → the customer pays it (steps 5–6; bills use the same webhook, `billId` in the metadata). Built, see `docs/shop.md`.

Rules:

- The redirect back from Stripe never marks anything paid.
- Price changes never alter existing orders.
- Every payment of an order or bill gets an official invoice (built 2026-12-07, replaces the external invoicing tool for website payments). Refunds need cancellation invoices: next step, required before live payments.
- Discount codes come off the net subtotal before VAT and the deposit, are checked and priced only on the server, and reach Stripe as a one-time coupon. Orders and bills keep a snapshot of the code's terms.
- Stripe stays in test mode until launch.

## 6. Customer account pages (website)

The website uses Payload customer authentication for registration, email verification,
sign-in, sign-out, and password recovery. The protected portal has Profile and Security pages.
Customers can update contact and business details, change their password, and set up
two-step verification with an authenticator app and single-use recovery codes.
Authenticator secrets and recovery codes depend on `PAYLOAD_SECRET`: changing or losing it breaks
every customer's two-step verification, so back it up together with the database.
Admin login remains on the separate `users` collection and always needs a second factor in production.

- Registration with email verification
- Login, logout, forgot password, reset password
- Profile and company details. The profile shows the verified sign-in email.
- Password changes require the current password and, when enabled, a second factor. Password changes end all existing sessions.
- A future email-change flow will require the current password and verification of the new address.
- Orders list and detail
- Requests (quote requests and the owner's answers) and Payments (bills with a Pay button)
- Messages: updates from Rheino, also sent by email, with an unread count in the menu and a dot on the navbar's account link. Opening a message marks it read. Customers reach Rheino by the contact form, email or WhatsApp, not by replying in the portal.
- Subscriptions with a button to the Stripe Customer Portal
- Request account deletion. The admin completes it, keeping invoices for the 8-year retention period.

## 7. Admin tools (Payload)

- **Design language:** one look for every admin screen: five color-coded sidebar groups (Website, Guides & media, Customers, Sales & billing, Settings), six colors, shared styles for lists, tables and fields. CSS only, in `src/app/(payload)/admin-design.scss`; rules in `docs/admin-design.md`. Collections get their content fixes one by one on top of it (Customers: tabs Profile, Business & tax, Projects with orders and quote requests, Billing with maintenance, bills and invoices, Messages; the related lists load only for the admin).
- **Customer list:** columns for sign-up date, verified, company, active plan, payment status, suspended.
- **Password management:** admins can change a customer's password from their record in Payload. A password change ends customer sessions and invalidates outstanding reset links. A separate email-reset button is planned.
- **Suspend:** blocks login and ends active sessions.
- **Grant:** a free plan or bonus until a date. The website gives access if there's a paid subscription **or** an active grant.
- **"Open in Stripe" links** on customers and orders.
- **Statistics** (`/admin/statistics`, sidebar link above the groups): open work with links to the filtered lists, this month next to last month, payments received and counts for the last 12 months. Read live from our own database (`src/lib/statistics/`), nothing is stored. Payments are gross, minus refunds, without maintenance subscriptions (Stripe only); test payments count only until a live Stripe key is set. Payload does not protect custom views, so the page checks for a `users` account itself. Visitor numbers come from Umami Cloud (own Umami on Hetzner later) through our own `/api/visit` message instead of Umami's script; off until `UMAMI_WEBSITE_ID` is set. Umami Cloud's free plan has no API key, so for now the page links to Umami's dashboard; the numbers show in the admin once a key is set. See `docs/statistics.md`.

## 8. Pages

- Home
- Services overview (`/leistungen`): bilingual landing page, with live package facts and actions on selected Service cards.
- Service detail pages (`/leistungen/<slug>`): one page per service (AI chat assistants, AI starter package, AI automation with n8n, websites, online shops, SEO and AI search, custom software and apps). Online shops replaced "Web3 on request" in November 2026 (starter content: `scripts/seed/online-shop.ts`, temporary prices). No phone or voice assistants: the owner dropped that offer on 2026-12-22, and the old address redirects to `/leistungen/ki-chat-assistenten`. The AI starter package (`ki-einstieg`, workshop and team training from €1,490) is taught live in English with documents in German and English, because the owner teaches in English; German live sessions need a freelance trainer first.
- Products (`/produkte`, `/produkte/<slug>`): ready-made software, first the glasses try-on for opticians; Taxful is listed as in preparation
- Packages and prices (`/preise`)
- Case studies
- About (`/ueber-uns`) and How we work (`/so-arbeiten-wir`)
- Contact (`/kontakt`)
- Guides (`/ratgeber`): German guides for specific searches; English pages only for translated guides
- Legal: Impressum, privacy policy (`/datenschutz`), AGB (`/agb`) for business customers
- Login and registration
- Account area

Each service page includes the problem, the solution, packages with prices, the process, an FAQ and a call to action.

## 9. Roadmap

| Phase                        | Tasks                                                                                                                                                                                               | Done when                                                                        | Hours |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----- |
| A. Foundations               | Repo, Next.js + Payload + PostgreSQL, Docker Compose, Caddy with admin IP restriction, CI deploy, migration workflow, localization, Brevo SMTP (SPF/DKIM/DMARC), staging behind basic auth          | Staging is deployed via CI; the admin is reachable only from the allowed network | ~20   |
| B. Content and page builder  | Globals, `pages` blocks, `services`, `case-studies`, `media`, SEO fields, sitemap and hreflang, design system, frontend rendering for every block                                                   | Every public page is fully editable in both languages                            | ~40   |
| C. Packages and configurator | Built (round 1): Ordering tab on services, shop settings, price grid, order page with preview, server-side price calculation, tests                                                                 | Totals are calculated only on the server; tests pass                             | ~25   |
| D. Customer accounts         | `customers` auth collection, registration, verification, login, reset, profile, business confirmation, account pages, access tests                                                                  | A customer can't reach `/admin` or other customers' data; tests pass             | ~25   |
| E. Orders and payments       | Round 1 built and tested in Stripe test mode: `orders` with snapshots, one-off and deposit Checkout, balance requests, idempotent webhooks, emails, account orders. Quote requests and bills built (2026-11-29). Round 2: subscriptions, Customer Portal, grants | A full purchase works in Stripe test mode, including subscription and deposit    | ~35   |
| F. Admin tools               | Customer list columns, reset-email button, suspend, Stripe links, dashboard                                                                                                                         | The admin can do every task in section 7                                         | ~12   |
| G. Hardening                 | Security headers, rate limits on login and forms, backups of the database and media with a tested restore, uptime monitoring, accessibility (WCAG 2.2 AA) and performance checks, draft legal texts. Built 2026-12-31 (`docs/security.md`): security headers, rate limits, admin two-factor login, API isolation tests, locks around balance checkouts and Stripe events. Also built: security log with emails, off switches, encrypted backup with a tested restore, data export and deletion, permission matrix, restricted database user. Open items: the owner's private list (see `docs/security.md`), monitoring, legal texts. | Restore test passed; Lighthouse ≥ 90                                             | ~20   |
| H. Launch                    | After the business registration: Stripe live keys, final legal texts, real customer testimonials on Home (or remove the placeholders), confirm the §19 UStG small-business status (the Pricing page advertises "no VAT"; if it changes, switch Shop settings → VAT and update the Pricing texts), remove basic auth, set `SITE_INDEXING=on` and `INDEXNOW_KEY` (read per request, no rebuild) and check `/robots.txt` on the live domain, Search Console with DNS verification, import it into Bing Webmaster Tools from Search Console, submit the sitemap in both, restrict `/api/guides/draft` in Caddy to the owner's network (deploy repo), set `GUIDE_DRAFT_TOKEN` (32+ characters) only where drafts are imported, on an install that existed before the guides migration run `pnpm content:seed` (fills only empty pages) or publish Pages → Guides overview before the first guide, fill the author profile (name, photo, German and English role and bio), Google Business Profile | The site is public and taking payments                                           | ~8    |
| Search and AI visibility     | Built: robots.txt behind `SITE_INDEXING`, Organization/WebSite/Service JSON-LD, `llms.txt`, IndexNow, German public URLs, Ratgeber (`guides`, `authors`, draft endpoint). Plan: `docs/superpowers/plans/2026-12-15-search-visibility.md`; spec: `docs/superpowers/specs/2026-12-15-search-visibility-design.md` | Owner and deploy tasks open: see phase H. Goal since 2026-12-22: all of Germany from the start, specific services first, plus pages for software, websites and shops; steps and timeline in `docs/seo-top-3-report.md` | –     |
| Portal messages              | Built on `feature/portal-messages`: `customer-messages`, send hook with email after commit, portal list and detail, unread badge and navbar dot. Spec: `docs/superpowers/specs/2026-12-20-portal-messages-design.md` | – | – |
| Enquiry assistant (n8n)      | Built on `feature/enquiry-assistant`: `enquiry-drafts` (admin-only), trigger after enquiry save, secret-checked callback, admin draft box, local n8n service, workflow `n8n/workflows/enquiry-assistant.json`. Spec: `docs/superpowers/specs/2026-12-19-enquiry-assistant-design.md` | Deploy repo: n8n container, Caddy block for the callback, backups; privacy policy sentence | – |
| Live preview (CMS)           | Built on `feature/live-preview`: Payload live preview for `home` and `services` (both languages; Phone, Tablet, Desktop), autosave every 2 s, admin-only uncached preview routes with `RefreshRouteOnSave`, shared render components, toolbar in the admin design. Plan: `docs/superpowers/plans/2026-12-20-live-preview.md` | Other pages can follow with two config lines each | – |
| Statistics                   | Phases 1–3 built on `feature/statistics`: business numbers, own visit message and events, Umami numbers on `/admin/statistics`. Spec: `docs/superpowers/specs/2026-12-22-statistics-design.md` | Before turning Umami on: privacy policy text, processing agreement. Numbers in the admin: with our own Umami. Phases 4–5 open | – |

Later, optional: live preview for more pages (Pricing, Footer, guides), an AI chat assistant on the site (EU-hosted model with a daily cost cap, disclosed as AI), emailing invoice PDFs, and e-invoices (ZUGFeRD/XRechnung) for Rheino's own invoices.

## 10. Do not build

- A custom checkout or billing management UI
- External object storage (exception: the temporary Vercel deployment, section 2)
- A second auth library
- Two-factor methods beyond the authenticator app and recovery codes (optional for customers, required for admins; no SMS, email codes or passkeys)
- Background workers or queues inside the app (n8n is a separate, optional container)
- File uploads from customers
- Crypto payments

## 11. Running costs (net, per month)

| Item                                                         | Cost                                                                             |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Hetzner CX33 + IPv4 + backups                                | ≈ €10.70                                                                         |
| Off-site backup storage (database, media and `INVOICE_DIR`)  | ≈ €3.20 (Hetzner Storage Box BX11)                                               |
| Domain + mailbox                                             | ≈ €2.60 (Hetzner domain €1 + Webhosting S ≈ €1.60)                               |
| Brevo, Payload, PostgreSQL, Umami, GitHub Actions, Tailscale | €0                                                                               |
| n8n (self-hosted) + Gemini for enquiry drafts                | €0 for n8n; Gemini a few cents (daily cap `ENQUIRY_DRAFT_DAILY_LIMIT`, default 50). Fits the CX33's 8 GB, which also leaves room for Media Studio later |
| Stripe                                                       | Per payment only: about 1.5% + €0.25 per standard EEA card; €0.35 per SEPA debit |
