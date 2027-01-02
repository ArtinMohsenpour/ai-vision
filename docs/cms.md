# Website CMS

Every public page, the navigation and the footer are edited in Payload at `/admin`. The structure follows the Taxful project: one editor per fixed page, shared section layouts, and Navbar and Footer globals under **Site settings**.

## Admin sidebar

| Group         | Contents                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| Pages         | Service pages and Product pages (collections), Home, Services overview, Products overview, Packages & pricing, About us, How we work, FAQ, Contact, Legal notice (Impressum), Privacy policy, Terms and conditions (AGB), Guides overview, Guides |
| Media         | Media library                                                                                                   |
| Shop, Admin   | Customers, orders, shop settings (see `docs/shop.md`), admins                                                   |
| Site settings | Navigation, Footer, Authors                                                                                              |

Groups are defined in `ADMIN_GROUPS` (`src/lib/cms.ts`). Payload lists groups that contain collections first, so the order of `collections` in `src/payload.config.ts` sets the order. Every page, including service pages, has the same tabs: **Heading** (Home: **Hero**), **Content** and **SEO**. Service pages also have an **Ordering** tab for prices, order questions (for example design or hosting, asked first on the order page) and extras (`docs/shop.md`).

### Live preview (Home, service pages and product pages)

Click the eye button beside **Save Draft** to see the page beside the form (on a phone it replaces the form; click again to go back). Changes save as a draft by themselves about 2 seconds after you stop typing, and the preview shows them a moment later. Choose **Phone**, **Tablet** or **Desktop** in the bar above the preview; the language follows the language selector. Nothing is live until you publish. Only admins can open a preview, and autosaves add no extra versions (Save Draft and Publish still do). Other pages may get a preview later: two lines in their config (`src/lib/preview.ts`).

### Homepage portfolio

Open **Pages → Home → Portfolio** to add a project. Each project becomes a case study above the footer: the **Screenshot** in a browser frame (shown from the top at 16:10; visitors can open it in full) beside its **Category**, **Status badge** ("Live", "New version in progress"), **Our role**, **Explanation**, up to six **Highlights**, **Technology** tags (comma-separated) and an optional **Project website** link that opens in a new tab. Rows alternate sides on wide screens and stack on phones. A screenshot about 1600 px wide works best; crop away test or placeholder content first.

Only show work you may show, and say honestly what your part was. Leave out work done for an employer unless the employer has agreed to it. The starter list is `src/migrations/data/home-portfolio.ts`.

Under **Project video**, an MP4 or WebM screen recording can replace the still: it plays muted inside the frame while visible, with a pause button, and never for visitors who prefer reduced motion (they see the screenshot). Opening the project shows the recording with controls.

All published projects appear in the order shown in the CMS. Drag rows to change that order and publish Home. Both languages share the media, website address, technology and order. Translate the texts (including highlights) with the locale selector. Removing all rows hides the section.

## Ratgeber (guides)

Guides are German-first articles for specific searches, at `/ratgeber/<slug>` (English `/en/guides/<slug>`). The list is the **Guides overview** page (`/ratgeber`), an ordinary page global with the guides listed below its sections. Edit guides under **Pages → Guides** and authors under **Site settings → Authors**.

**Upgrading an existing install.** The migration creates the Guides overview page empty. Before publishing the first guide, run `pnpm content:seed` (it fills only empty pages) or publish **Pages → Guides overview**. Until then the index shows a plain heading from the messages ("Ratgeber"/"Guides") with no sections, and it is not in the sitemap.

**Guide fields**

- **Guide tab:** title (H1), summary, body, related service, author, optional cover image. The body editor offers H2 and H3 headings, bold, italic, lists, quotes, inline code, links to web addresses (no internal document links), images from Media and tables: only what the guide page renders.
- **Extras tab:** optional n8n template URL, questions and answers (also published as `FAQPage` data; answers use the body's editor without headings and tables), sources (title and URL), and the SEO tab for meta title and description.
- **Hide from search engines** (SEO tab) also keeps the guide out of the sitemap, `/llms.txt`, IndexNow pings and the chat assistant's knowledge. The guide page and the website's guide lists still show it.
- **Sidebar:** slug (shared by both languages), published date (set on first publish), last reviewed date.
- Guides use drafts and versions. Publishing or unpublishing refreshes the website cache and pings IndexNow; saving a draft does neither.
- **Authors** hold a name, photo, role, bio and profile links. Role and bio are localized. The author is shown on the guide and in its structured data. Fill in the English role and bio; until then English guide pages show the German text.

**Dates.** "Aktualisiert am" shows only when the last-reviewed date is later than the published date (`guideDates` in `src/lib/website/guides.ts`). The structured data `dateModified` and the sitemap use the same rule.

**English only when translated.** A guide has an English page only when its English title, summary and body all exist (the same rule applies to German: a guide written only in English has no German page and is not in the German lists or `/llms.txt`). Otherwise `/en/guides/<slug>` answers a 307 redirect to `/en/guides`, and the guide is left out of the English index, the sitemap, hreflang and `llms.txt`. (On the first uncached production response Next's `redirect()` may send the `Location` header twice; browsers handle that.) English guide pages show the service name with German fallback if the service is not translated. Guides also appear on their related service page, in the chat assistant's knowledge and in `/llms.txt`.

**Draft workflow**

1. Write the guide as Markdown with front matter (`slug`, `title`, `summary`, `serviceSlug`, `authorSlug`, optional `templateUrl`, `faq`, `sources`, `seo`) in `content/drafts/` (git-ignored). The body goes below the front matter.
2. Send it: `pnpm guide:draft content/drafts/<file>.md [--target <origin>]`. The target defaults to `RHEINO_DRAFT_TARGET`, otherwise `http://localhost:3000`. The script refuses plain `http` except to localhost and never prints the token.
3. The endpoint `POST /api/guides/draft` creates an unpublished German draft and nothing else. It never publishes or updates, refuses an existing slug, and rejects unknown or extra fields (`_status`, `publishedAt`, `id`) and unknown author or service slugs.
4. Open the draft in the admin, edit, add the English version if wanted, and publish. After the import, the admin is the only copy that counts.

Endpoint rules:

- Off unless `GUIDE_DRAFT_TOKEN` is set to at least 32 printable characters (bearer token, constant-time compare). Set it in the local `.env` and on the server that receives drafts.
- The related service must be published.
- The body may use `##` and `###` headings, lists, links, tables, inline code and quotes. Fenced code blocks, images, autolinks, horizontal rules, other heading levels and lines over 5,000 characters are refused, because the body editor has no nodes for them.
- FAQ answers may use the same, except headings and tables, which are refused.
- Body size is capped at 200 KB, and at most 20 drafts per hour are accepted.
- In production, Caddy should also restrict `/api/guides/draft` to the owner's network (deploy repo, not this one).

**Drafting rules**

- Facts come only from the sources listed in the draft.
- Prices come only from published service prices.
- No numbers, clients or results that aren't real.
- At least one link to the related service page.
- Write for the reader's actual question, not for keywords.

Code: `src/collections/Guides.ts`, `src/collections/Authors.ts`, `src/lib/website/guides.ts`, `src/endpoints/`, `scripts/guide-draft.ts`.

## Search settings

- `SITE_INDEXING` must equal `on` for `/robots.txt` to allow crawling (everything except `/admin` and `/api`; images under `/api/media/file/` stay allowed); otherwise it disallows everything. `INDEXNOW_KEY` enables IndexNow and serves the key at `/indexnow.txt`. Both are read per request, so changing them needs no rebuild.
- Sitewide Organization and WebSite structured data come from the Footer (business details). Service pages add Service and Offer data. `/llms.txt` gives a short summary of Rheino, the published services with their summaries and starting prices, the available products, and the published guides with their summaries (German URLs; guides hidden from search engines are left out).
- German public paths come from `src/i18n/paths.ts`; old German paths redirect with 308.

## Editing on a phone

The admin works at phone width. Dashboard cards are compact, inputs use 16 px text so iOS does not zoom in, row buttons have larger touch targets (`src/app/(payload)/custom.scss`), and sections and content items are labelled by their title or type so collapsed lists stay readable.

## Pages and routes

Each page has its own route folder under `src/app/(frontend)/[locale]/` and its own global with the same model. German pages have no language prefix (`/ueber-uns`); English pages start with `/en` (`/en/about`). Internal paths stay English; `src/i18n/paths.ts` translates them to German public paths. The language is never guessed from the browser: `/` is always German. Old `/de/...` URLs redirect to the unprefixed path. Old German paths (`/about`, `/services/<slug>`, ...) redirect permanently (308).

| Page                 | Global              | Path            |
| -------------------- | ------------------- | --------------- |
| Home                 | `home`              | `/`             |
| Services overview    | `services-overview` | `/leistungen` · `/en/services` |
| Service pages        | `services` (collection) | `/leistungen/<slug>` · `/en/services/<slug>` |
| Products overview    | `products-overview` | `/produkte` · `/en/products` |
| Product pages        | `products` (collection) | `/produkte/<slug>` · `/en/products/<slug>` |
| Packages & pricing   | `pricing`           | `/preise` · `/en/pricing` |
| About us             | `about`             | `/ueber-uns` · `/en/about` |
| How we work          | `how-it-works`      | `/so-arbeiten-wir` · `/en/how-it-works` |
| FAQ                  | `faq`               | `/faq` · `/en/faq` |
| Contact              | `contact`           | `/kontakt` · `/en/contact` |
| Legal notice         | `impressum`         | `/impressum` · `/en/impressum` |
| Privacy policy       | `privacy`           | `/datenschutz` · `/en/privacy` |
| Terms and conditions | `terms`             | `/agb` · `/en/terms` |
| Guides overview      | `guides-overview`   | `/ratgeber` · `/en/guides` |
| Guides               | `guides` (collection) | `/ratgeber/<slug>` · `/en/guides/<slug>` |

To add a fixed page: add it to `websitePages` in `src/lib/pages.ts`, add a route folder with a `page.tsx` like `about/page.tsx`, then create and apply a migration (see `CLAUDE.md`). The page then appears in the admin, in the link picker and on the website.

An unpublished page returns 404, except Home, which shows a short placeholder from `messages/*.json` until it is published.

In **Pages → Service pages**, change **Active on website** and publish to show or hide a service in both languages. Inactive services stay editable in the CMS. Their public pages, listings, and links are hidden, and the site pauses new orders and quote requests for them. Existing orders and requests remain available in customer accounts.

**Products.** A product is ready-made software, the same for every customer; a service is made for one customer. Products live in **Pages → Product pages** and are listed on `/produkte` between the heading and the sections of the **Products overview** page, in their **Sort order**.

- **State** in the sidebar: _Available_ gives the product its own page. _In preparation_ lists it on the overview only, with "Interesse melden"; its address answers 404, and links to it lead to the overview.
- **Heading** tab: name, who it is for, one main sentence, summary, a **demo link** ("Live ausprobieren", one address per language), a note that says honestly what the demo is, and an upright phone screenshot with its own note. Say so when a person in a picture was made with AI.
- "Anfragen" opens the contact form with the product already chosen (`/kontakt?product=<slug>`). The enquiry keeps the product's name under **Product**. The closing call to action and the buttons are texts in `messages/*.json` (`Products`).
- **Ordering** tab: packages with prices, free months and what happens after the order (`docs/shop.md`, "Products"). With packages, the page shows them before the questions and answers, and **Online bestellen** becomes the main button. Without them it says "Price on request".
- Starter content: `scripts/seed/products.ts` (glasses try-on, Taxful). Its first lines hold the wording rules for the try-on: it shows how a frame looks, never whether the size is right.

**AI starter package.** The service `ki-einstieg` (starter content: `scripts/seed/ai-start.ts`) is taught live **in English**, and every document comes in German and English. The page, the package description and the FAQ say so; keep them in step. The extra "Workshop und Schulung live auf Deutsch" is prepared but not **Active**. Turn it on only when a German-speaking trainer has agreed, check its price against the trainer's fee, and then update the FAQ answers about the language in both languages.

**Working languages.** The site says that calls and meetings are in English and that customers can also write in German: on the FAQ page, on "How we work" and in the contact details (`Contact.languages` in `messages/*.json`). Change all three together.

**Services in the home page hero.** The hero has six places. **Show in home page hero** in a service's sidebar decides which services take part; the six with the lowest **Sort order** are shown. The others stay in the menu, the footer and on the services page.

## Editing a page

1. Choose the language with the locale selector. German is the default; English falls back to German.
2. **Heading**: eyebrow, page title (H1), subtitle and up to two buttons. On Home, published service links surround the Rheino wordmark over the Rhine. The eyebrow appears under the name, and the title and subtitle provide additional screen-reader context. Buttons sit in the fade below the service map. **Hero artwork** optionally replaces the landscape in each language. The links follow the titles and sort order of published service pages. Visitors can pause the moving light trails, and reduced-motion preferences show a static map.
3. **Content**: add sections and choose **100%**, **50% / 50%** or **33% / 33% / 33%**. **Title position** puts the section title above the content, or beside it on wide screens (1280 px and up; Home uses this for "Why Rheino"). Each column holds content items:
   - **Rich text**: headings H2–H4, lists, quotes, bold, italic, links. Local links like `/about` are shown as the German public path (`/ueber-uns`) on German pages and get `/en` on English pages.
   - **Image** from the media library, with original, 4:3 or square crop and a caption.
   - **Cards**: short highlights, optionally numbered for process steps, or each with an icon (feature grid). Wrap key words in the card text in `**double asterisks**` to show them **bold** (also in pricing extra cards). An optional **tag** adds a short proof line at the bottom of a card ("Servers in Germany"). Optional **logos** add a small row of brand logos. Four or eight cards sit in rows of four on large screens. **Card style → Open** drops the boxes: icon, title and one short line in columns divided by thin lines (rows on phones), without tags or logos; the services overview uses it for "What you'll know before we start", and every service page for "who it is for" and the advantages; there the card's **tag** shows as a small sage proof label above the title ("24/7", "Fixed price"). **Card style → Highlight** is for a page's key selling points (Home uses it for "Why Rheino"): larger cards with a filled icon, a bigger title, the tag as a badge at the top and a soft glow, two per row (three for 3, 6 or 9 cards). Use it once per page so it stands out, and keep every claim provable – no "faster or cheaper than anyone" wording.
   - **Timeline (steps)**: 2–8 process steps with an optional short note ("online"), icon (shown in the circle, the number moves to a badge) and logos, joined by a line. Vertical on phones and in narrow columns, horizontal on large screens in a full-width section (up to six steps).
    **Show steps as → Detailed steps** turns each step into a card with "Step 2 of 7", its note, text and up to three boxes: **Your part** (what the customer does), **Our part** (what we do) and **Result** (shown as "You get", highlighted). The three fields appear in the admin only for this layout; `**bold**` works in them. Wide screens get a numbered overview of all steps that links to each card (`#section-3-step-2`). Used on the How we work page (`src/components/site/process-steps.tsx`). **Show steps as → Numbered flow** shows 3–5 steps side by side (stacked on phones) on a faint dot grid, without cards: each step is a large outlined number, its title, one short line and the optional **note**, centered in its column. Side by side, one line runs across the section's full width through every step; stacked, it runs down beside them. With motion allowed the line draws as visitors scroll, and each step lights up and its number fills in as the line reaches it. Keep each step to one sentence; the flow shows no logos. Home uses this for "Four steps to your solution" (`src/components/site/process-flow.tsx`).
   - **Key facts**: 2–4 short values with a label ("1 year · Domain and hosting included"), shown without boxes as large sage values between thin lines. Use real facts only.
   - **FAQ**: expandable questions that slide open, also published as schema.org `FAQPage` data. Each question gets a link made from its text (`/faq#wie-lange-dauert-es`), so renaming a question changes its link. On the FAQ page, titled sections with questions also appear as topic links under the heading (named by their eyebrow), and its search data adds the breadcrumb, website and organization.
   - **Media library** accepts images (PNG, JPEG, WebP, SVG) and videos (MP4, WebM). Videos are stored as uploaded and can be selected in **Home → Portfolio → Project video** or **Ordering → Extra → Image or video**.
   - **Logos** (on cards, steps and use cases): pick from a curated list of single-color brand logos (`src/fields/brands.ts`, SVGs from Simple Icons). Use only tools and services Rheino really uses or connects to; a logo is a factual reference, not a partnership or endorsement. Wordmark-only logos are left out because they are unreadable at this size. To add one, add it to `src/fields/brands.ts` and `src/components/site/brand-marks.tsx`.
   - **Testimonials**: customer quotes with name, role or business and an optional photo (initials otherwise). Real, approved feedback only: invented or paid reviews are not allowed. The starter quotes on Home are marked placeholders and must be replaced or removed before launch. Code: `src/components/site/testimonials.tsx`.
   - **Who we help (use cases)**: one card per kind of business with its typical problem, what we build and an optional matching service, linked by the service's title. Optional logos show the apps a solution connects to. The link disappears while that service is unpublished. **Show use cases as → Highlighted list** drops the cards: each business is a large row between hairlines with its icon, one line of what we build and an arrow, and the whole row links to its service (no problem text, no logos). Home uses it for "Who we build for". Code: `src/components/site/use-cases.tsx`, `src/components/site/use-case-list.tsx`.
   - **Package and price**: pick a service; shows the live base package, "from" price, delivery days, included points and (optionally) the extras with prices, all read from that service's Ordering tab, so prices are never typed into the page. "Show": package with extras, package only, or price and button only (for a closing call to action). The button is "Configure and order" while online ordering is open, otherwise a contact button with a "closed" note; quote services show "Price on request". Code: `src/components/site/offer.tsx`, `src/lib/shop/offer.ts`.
   - **Service cards**: chosen service pages, or all published ones when left empty. Enable **Show live package prices and actions** to show the price, VAT wording, estimated delivery and the appropriate order or inquiry link from Ordering and Shop settings.
   - **Pricing table**: live packages from the services' Ordering tabs (all orderable and quote services, or the ones you choose), plus up to three **Extra cards** for offers without an online price, such as "Maintenance & care" or "Custom project" (title, price text, text, points, button). See `docs/shop.md`.
   - **Comparison table**: up to four columns (one can be marked **recommended**) and up to 15 rows, each cell a text, a check mark or a dash. Rows become small blocks on phones. Code: `src/components/site/comparison-table.tsx`.
   - **Buttons**: up to three links styled as primary or secondary buttons.
4. **SEO**: optional title, description, sharing image and "hide from search engines". Canonical and `de`/`en` alternate URLs are generated.
5. **Save draft** while editing, then **Publish**. The last 25 versions are kept. Published changes show on the next page load.

Sections belong to one language: English sections are separate from German ones. Until English sections exist, English pages show the German sections.

On a service page, open **Heading → Highlights** to edit, reorder, add or remove up to eight highlights. Each card has a label and an optional landscape illustration from the **Media library**. The grid fits two cards per row on phones and three or four on large screens. Use the locale selector to translate each label. Both languages share the images and row order. Leave the list empty for a heading without highlights. The animated service map is only on Home.

Under the summary, the heading shows the package's **price facts** live from the Ordering tab ("from €200 · one-off · no VAT added (§19 UStG) · Ready in about 3 working days · 20% deposit to start"), or "Price on request" for quote services; nothing is typed for them. **Key points** only show (as "At a glance") when a service has no highlights, so the two never repeat each other. On phones and tablets an order bar with the price and the main button slides in once the heading's buttons scroll out of view (`src/components/site/sticky-cta.tsx`). Advantage cards should say what the customer gains ("Visitors stay"), not repeat the highlight labels ("Fast to load"). `**Bold**` works in card texts, timeline steps, "Who we help" texts and key points.

## Links

Every link (navbar, footer, buttons) is one of two kinds:

- **Page on this website**: one picker lists every page, grouped and color-coded: **Website pages** (green, the fixed pages) and **Service pages** (violet, from the collection; unpublished ones are marked "draft"). Service links follow slug changes. The language prefix is added automatically.
- **External URL**: `https://` or `http://` only.

Only the destination of the chosen kind is saved. Unsafe or incomplete links are rejected on save and never rendered (`src/lib/links.ts`). The picker: `src/components/admin/link-target-field.tsx` (server, loads the service pages) and `link-target-picker.tsx` (client); colors in `src/app/(payload)/custom.scss`.

## Navigation and footer

- **Navigation**: optional logo (otherwise the built-in Rheino logo, `src/components/site/brand-logo.tsx`), up to eight items. Text links and dropdowns (up to twelve links with short descriptions) sit next to the logo. Items with the **button** appearance appear on the right as call-to-action buttons. The bar always adds, on the right, the DE/EN switch and the **Log in** button (`/login`, the entry point to the customer account). On phones and tablets the links and buttons open in a menu over the page.
- **Footer**: logo (falls back to the navigation logo, then the built-in Rheino logo), tagline, contact details, up to four link columns, social profiles, copyright (`{year}` becomes the current year) and legal links. Empty parts are hidden.

## Theme

The website has one dark theme: dark olive background, cream text and sage accents (palette from Taxful), chosen to sit with the home page's Rhine video. There is no theme switch. Colors are tokens in `src/app/(frontend)/globals.css`; components use only the tokens (`bg-background`, `bg-tint`, `bg-surface`, `bg-chip`, `text-muted`, `bg-primary`, `shadow-card`, ...).

Surfaces step up one level at a time so cards stand out: page (`background`) → section panel (`tint`) → card (`surface`, with `shadow-card`). Section **Background** options: **Page background** (no panel), **Tinted panel** (with a faint dot grid), **Soft accent**, and **Deep olive (call to action)**. Inside Soft accent and Deep olive panels the tokens are re-mapped locally (`.tone-accent`, `.tone-strong`), so cards, text and buttons adapt without extra classes.

## Speed

- Pages are rendered once on their first visit and then served as cached HTML (ISR), without database queries. Nothing is prerendered at build time, so `pnpm build` needs no database.
- All CMS reads use one cache tag (`src/lib/website/load.ts`, `src/lib/website/cache.ts`). Cache keys include a value that changes with every build, so a deploy never serves data cached by an older build (for example before a migration). Publishing or unpublishing a page, service, navbar, footer or image expires it (`src/hooks/revalidate.ts`), so the next visitor gets fresh content. Draft saves do not. Pages also refresh at least once a day.
- In `pnpm dev`, pages always render fresh.

## Images

- Upload PNG, JPEG, WebP or SVG. Other files, and SVGs with scripts or embedded content, are rejected.
- PNG and JPEG are converted to **WebP** on upload and only the WebP is stored (quality 82, transparency kept). Photos larger than 2560 px are scaled down; metadata such as GPS location is removed.
- Every raster image also gets WebP sizes of 400, 768 and 1600 px. The website uses them in `srcset`, so the browser downloads the smallest size that fits and the server never resizes images per request.
- SVG is stored unchanged and used for logos and icons.
- Files are served with `nosniff`, a sandboxing `Content-Security-Policy` and a one-day browser cache (`src/lib/media.ts`).
- Settings: `src/lib/media.ts`. Tests: `tests/int/media.int.spec.ts`.

## Access

- Visitors read published content only. Drafts (`?draft=true`) and version history are refused.
- Only admin `users` can create, edit, publish or delete. Customers have no write access. Admins have a required first and last name.
- Rules: `publishedOrAdmin` and `isAdmin` in `src/access/`, draft guard in `src/hooks/protect-drafts.ts`. Tests: `tests/int/content.int.spec.ts`, `tests/int/links.int.spec.ts`, `tests/int/media.int.spec.ts`.

## Starter content

```bash
pnpm content:seed
```

Publishes bilingual starter content for the service pages, website pages, navigation and footer. Each area is seeded only while it has no content. The legal pages contain marked placeholders and are hidden from search engines.

The contact page uses the published email, phone and address from **Site settings → Footer → Brand & contact**. Missing details display labelled examples. Set `CONTACT_WHATSAPP_NUMBER` with the country code to enable the WhatsApp link, and `CONTACT_TELEGRAM_USERNAME` for the Telegram link.

**No phone calls for now.** While **Phone** in the footer settings is empty, the contact page says that calls are not taken, and the site chat says the same. Once you enter a number, the note goes away and the number appears on the contact page, in the footer and in the data for search engines.

Open **Forms → Submissions** to reply. Choose a From address and write a formatted message, or insert **Quick acknowledgement**, **Personal reply**, or **Quote / pricing**. The template follows the enquiry’s language. Edit the subject, fill in any placeholders, save, and choose **Send reply**. The configured SMTP account needs permission to send as `info@rheino.de`, `sale@rheino.de`, and `no-reply@rheino.de`. To send externally, open the plain-text draft in your email app, choose the sender there, and mark it as answered externally. **Reply history** shows each recorded reply and leaves the editor ready for a follow-up.

The online shop service replaced "Web3 on request". Fresh installs get it from the seed. On an existing install, run `pnpm payload run scripts/seed-online-shop.ts` before starting the new deployment. It turns the Web3 service into the online shop (same id, new slug `online-shop`, page, package, extras and SEO texts in both languages), renames its navbar and footer links and moves them next to Websites, and links the shop from the Websites FAQ. The navbar, footer and Websites page are skipped when they have a pending draft or were edited. Its prices are temporary starting values; change them later in the admin. While the starter copy is still being shaped, `ONLINE_SHOP_OVERWRITE=1 pnpm payload run scripts/seed-online-shop.ts` applies it again to the existing online shop page (this replaces the page's content and prices). Writes from a script cannot expire the website cache of a running server, so restart it or publish any change in the admin afterwards.

The revised About page (`scripts/seed/about.ts`), the full FAQ page (`scripts/seed/faq.ts`, 57 questions in eight topics) and the revised How we work page (`scripts/seed/how-it-works.ts`: two ways to start, seven detailed steps, what you get, order status, what to prepare, what if plans change, and eight process questions taken from the FAQ seed) are part of the starter seed. On an existing install that still has the original pages, run `pnpm payload run scripts/seed-about.ts`, `pnpm payload run scripts/seed-faq.ts` and `pnpm payload run scripts/seed-how-it-works.ts` before starting the new deployment. Like the overview upgrade below, each replaces both locales together and skips a page that was customized or has a pending draft. The About page names no people, clients or numbers; add real team facts in the admin. FAQ answers leave package prices to the live packages; if you change published rates or promises, update the FAQ too. The How we work page also states the deposit (20–30%), two feedback rounds, about 3 working days for a starter website, maintenance from €50 a month and €80 instead of €120 per hour; update it with them.

The revised bilingual Services overview is part of the starter seed. On an existing install that still has the original overview, run `pnpm payload run scripts/seed-services-overview.ts` before starting the new deployment. This upgrades the two locales together and skips content that was customized or has a pending draft.

## Code

| Area             | Location                                                       |
| ---------------- | -------------------------------------------------------------- |
| Page list        | `src/lib/pages.ts`                                             |
| Globals          | `src/globals/pages.ts`, `Navbar.ts`, `Footer.ts`               |
| Service pages    | `src/collections/Services.ts`                                  |
| Fields           | `src/fields/` (link, heading, SEO, content items, slug)        |
| Section layouts  | `src/blocks/layouts.ts`                                        |
| Data loading     | `src/lib/website/load.ts` (published only, cached)             |
| Cache refresh    | `src/hooks/revalidate.ts`                                      |
| Media            | `src/collections/Media.ts`, `src/lib/media.ts`                 |
| Components       | `src/components/site/` (navbar: `navbar.tsx`, `navbar-view.tsx`, `language-switcher.tsx`) |
| Seed             | `scripts/seed-content.ts`, `scripts/seed/`                     |
