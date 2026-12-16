# Search and AI visibility — design

Status: approved by the owner · 2026-12-15 (builder-checked) · built per docs/superpowers/plans/2026-12-15-search-visibility.md

## Intent

After launch, Rheino should win customers from Google and from AI answers (ChatGPT, Perplexity,
Google AI Overviews, Claude) without paying for ads. The aim is a top-3 position for specific
searches that businesses across Germany make, not broad local terms like "Webdesign Köln", where
agencies with years of reviews and links already hold the top spots.

Why: running costs must stay at about €10–15 per month. Organic search and AI recommendations
are the only customer channel that fits that budget.

## Decided by the owner (2026-12-15)

- **Germany-wide niches first**, in this order: n8n automation → e-invoicing (XRechnung/ZUGFeRD
  implementation) → AI phone assistants. Websites and shops stay local (Cologne) and are not
  part of this work.
- **AI drafts, the owner edits.** Claude drafts German guides, and the owner edits and publishes
  them in the admin.
- **No pilot customers for now.** The first proof is 2–3 public n8n workflow templates submitted
  to n8n's official template gallery, each written up as a German guide on the site.
- **The site work comes in three pieces, in this order:** search basics → German URLs → the
  Ratgeber (guides) section. The first template and its guide follow.
- **Guides use the article model** (see Approaches).

## Goals

1. Google, Bing and AI crawlers can crawl and understand every public page: who Rheino is, what
   it sells, at what price, and for whom.
2. German pages have German URLs before launch, while renaming them is still free.
3. A Ratgeber section where guides rank for specific n8n, e-invoicing and AI-phone searches,
   link to the matching service page, and end with that service's live price.
4. A drafting workflow that puts a researched German draft into the admin as an unpublished
   guide, which the owner edits on a phone or desktop and publishes.
5. No new running costs, no background workers, and nothing on the server that needs
   maintenance beyond the app itself.

Success, measured in Search Console and Bing Webmaster Tools after launch: impressions and
clicks for the target searches, guides reaching the top 3 for at least some specific n8n
searches, and n8n approving the templates (three approvals make Rheino a verified creator).
No ranking is promised.

## Non-goals (this step)

- A case-study collection. It gets built once a real customer project exists.
- English versions of guides by default. English is optional per guide (see Piece 3).
- An "AI draft" button in the admin, or any AI call made by the server for content.
- Cologne landing pages and a Google Business Profile. The profile stays a launch task (PLAN.md
  phase H).
- Translated URLs for login, signup, account, order and quote pages. These aren't indexed.
- Page-builder sections inside guides, comments, a newsletter, RSS, `llms-full.txt`.

## Anti-goals (a failure even if it works)

- Any invented number, client, result or quote. A result appears only with its baseline, date
  range and source (`docs/services-overview-seo.md`).
- AI text published without the owner's edit. Drafts never publish themselves.
- Thin pages made only for search, such as one near-identical page per city or industry.
- English URLs that show German text. Under the current German fallback an `/en/guides/...` page
  would do exactly that, which creates duplicate content.
- Launching with indexing still switched off, or switching it on for staging.
- Breaking any existing link, Stripe return URL, email link or the chat assistant's links when
  URLs change.

## Constraints

- All rules in `CLAUDE.md`, in particular:
  - reviewed migrations, no schema push
  - `revalidate` hooks for anything the website reads
  - color tokens only
  - `ResponsiveImage`/`MediaImage` for images
  - next-intl `Link` or `localizedPath()` for links
  - `ClientMessages` namespaces for client components
  - access helpers in `src/access/`, deny by default
- The admin must stay usable at phone width.
- Payload 3.93.0, Next.js 16.4.6 and next-intl 4.15.1 stay as they are. No new packages unless
  the plan names one and the reason.
- Claude never commits in this repo unless the owner asks.
- `PLAN.md` gets updated with every decision here: Payload model tables, pages list, the
  roadmap, and the `site-settings` row, which this design makes unnecessary.

## Approaches

### How guides are built (owner picked A)

- **A. Article model (picked).** A `guides` collection with one rich-text body (headings, lists,
  tables, links) and fixed fields for the summary, FAQ, sources, related service and n8n template
  link. The page always ends with the related service's live price and button.
  - For: easiest to edit on a phone, every guide looks consistent, and drafts map cleanly onto it.
  - Against: less layout freedom.
- **B. Page builder.** Guides reuse the existing section blocks.
  - For: the most freedom, and editing works like the other pages.
  - Against: long articles are clumsy as blocks, especially on a phone, and every draft has to
    be assembled from block JSON.
- **C. Markdown files in the repo.** Ruled out because the owner couldn't edit them in the admin.

### How drafts are made (Claude's call)

- **A. Claude drafts and a script saves the draft (picked).** Claude researches the topic and
  writes German Markdown with front matter. A script converts it and creates an unpublished guide
  through a narrow draft endpoint on the target site (see Drafting workflow).
  - For: best research quality and no running cost.
  - Against: needs a Claude session for each draft.
- **B. An "AI draft" button in the admin.** It would reuse the Gemini setup from the chat
  assistant.
  - For: the owner doesn't need Claude for each draft.
  - Against: costs money per use, takes real work to build, and drafts are weaker without the
    research step.
- **C. Write elsewhere and paste into the admin.** Headings, links and the FAQ fields come across
  badly, and nothing enforces the structure.

### Where business details come from (Claude's call)

The PLAN lists a `site-settings` global that hasn't been built. The Footer global already holds
the contact email, phone, address and social profiles, so the sitewide structured data reads from
the Footer instead. No new global is needed.

### How German URLs are translated (Claude's call)

- **Picked:** extend the existing `/leistungen` mechanism to a table: German route folders that
  re-export the English ones, path translation in `localizedPath` and the `Link` wrapper, reverse
  translation in `usePathname`, and redirects in `src/proxy.ts`.
- **Rejected:** next-intl `pathnames`. It is the more standard tool, but it changes how every
  `Link` and `redirect` in the site is typed and called, which is a much larger change.

## Piece 1 — Search basics

### Indexing switch

- A new environment flag, `SITE_INDEXING`. It is off unless set to `on`, and only production
  sets it.
- When it's off, `robots.txt` disallows everything and IndexNow pings are skipped. Local and
  staging stay off. Staging is also behind basic auth.
- The launch checklist (PLAN.md phase H) gets an item: set `SITE_INDEXING=on` and check
  `robots.txt` on the live domain.

### `robots.txt` (`src/app/robots.ts`)

- When indexing is on: allow everything for every crawler, AI crawlers included (both training
  and search bots). Disallow `/admin` and `/api` only, but allow `/api/media/file/`: every image
  (logo, sharing images, guide covers, author photos) is served from there, and crawlers use the
  longest matching rule, so that allow beats `Disallow: /api`.
- Account and auth pages are not disallowed. They already send `noindex`, and a crawler that is
  blocked by `robots.txt` never sees that `noindex`.
- Link to the sitemap.

### Sitewide structured data

- The root frontend layout outputs one `Organization` node (`/#organization`) and one `WebSite`
  node (`/#website`) on every page.
- The Organization node includes:
  - name, URL and logo
  - email and telephone from the Footer contact
  - `sameAs` from the Footer social profiles
  - `address` with locality Köln and country DE (no street address)
  - `areaServed: DE`
- The FAQ page's graph stops repeating these nodes and references them by `@id`, as the services
  overview already does.

### Service detail pages

Add a graph next to the existing FAQ data:

- `BreadcrumbList` (Home › Services › Service)
- `Service` (`<url>#service`, provider → `/#organization`, `areaServed: DE`)
- `Offer` with the same published price the page shows, using the logic in
  `servicesOverviewJsonLd`/`offerView`. Quote-only services leave out the amount.

### `llms.txt`

- A route at `/llms.txt` that returns German Markdown:
  - one paragraph on who Rheino is and whom it serves
  - each published service with its summary, "from" price and URL
  - the published guides with their summaries and URLs
- It is built from the CMS and cached under the website cache tag.
- It is a cheap bet: no major search engine has said it uses the file.

### IndexNow

- The key comes from the `INDEXNOW_KEY` environment variable. A route at `/indexnow.txt`
  returns the key, and every ping names it as `keyLocation`.
- When indexing is on, publishing or unpublishing a guide, service or page global sends one POST
  to `https://api.indexnow.org/indexnow` with that document's public URLs in both languages that
  exist.
- The ping runs after the change is saved, with a short timeout. A failure is logged and never
  blocks or fails the publish. Draft saves don't ping.
- Bing, Yandex and others use IndexNow. Google doesn't, so Google relies on the sitemap.

### Owner tasks (no code)

- Verify the domain in Search Console with a DNS record.
- Import the site into Bing Webmaster Tools from Search Console.
- Submit the sitemap in both.

## Piece 2 — German URLs

German public paths change. English paths stay as they are.

| Page | German today | German new | English (unchanged) |
| --- | --- | --- | --- |
| About | `/about` | `/ueber-uns` | `/en/about` |
| Pricing | `/pricing` | `/preise` | `/en/pricing` |
| How we work | `/how-it-works` | `/so-arbeiten-wir` | `/en/how-it-works` |
| Contact | `/contact` | `/kontakt` | `/en/contact` |
| Privacy | `/privacy` | `/datenschutz` | `/en/privacy` |
| Terms | `/terms` | `/agb` | `/en/terms` |
| Service detail | `/services/<slug>` | `/leistungen/<slug>` | `/en/services/<slug>` |
| Order and quote | `/services/<slug>/order`, `/quote` | `/leistungen/<slug>/order`, `/quote` | unchanged |
| Guides (new) | – | `/ratgeber`, `/ratgeber/<slug>` | `/en/guides`, `/en/guides/<slug>` |

`/`, `/leistungen`, `/faq`, `/impressum` and all account and auth pages keep their paths.

Rules:

- **Internal keys stay as they are.** The code, the CMS link picker and links stored in rich text
  keep using the internal paths (`/about`, `/services/<slug>`). The table is applied only when a
  public URL is built: in `localizedPath`, in the `Link` wrapper, in sitemap and metadata URLs,
  in structured data, in `llms.txt`, in IndexNow pings, in emails, in Stripe return URLs and in
  the chat assistant's links. `usePathname` maps back to the internal key, so the language
  switcher and active-link states keep working.
- **Redirects with 308.** Old German paths (`/about`, `/services/<slug>`, ...) redirect to the new
  ones, and the wrong-language forms (`/en/ueber-uns`, `/de/...`) redirect to the right one. This
  is how `/leistungen` already works.
- Canonical URLs, hreflang alternates and the sitemap use only the new German URLs.
- Tests: every row in the table resolves in both languages, every old German URL redirects once
  (no chains), and the Stripe success and cancel URLs and the email links still open the right
  page.

## Piece 3 — Ratgeber (guides)

### `guides` collection (admin group: Pages, label "Ratgeber (guides)")

| Field | Notes |
| --- | --- |
| Slug | One slug for both languages, in German words (the same as services). Unique. |
| Title | Localized, required, H1. |
| Summary | Localized, required. Shown under the title, on cards, in `llms.txt`, and as the fallback search description. |
| Body | Localized Lexical rich text: headings (H2–H3), lists, tables, links, inline code, quotes, images via `media`. No blocks. |
| Related service | Relationship to `services`, required. Drives the closing price box and the service page's guide list. |
| Author | Relationship to `authors`, required. |
| n8n template | Optional URL, validated to `https://n8n.io/workflows/...`. Shown as a card ("Template on n8n.io"). |
| FAQ | Localized array of question and answer (rich text: the body's features without headings and tables). Rendered as a section and as `FAQPage` data. |
| Sources | Localized array of title and URL. Rendered as a numbered list at the end. |
| Published at | Date. Set automatically on first publish, editable. |
| Reviewed at | Date. The owner sets it after a substantive update. Shown as "Aktualisiert am" and used as `dateModified`. |
| Cover image | Optional `media` image. Used on cards and for sharing. |
| SEO | The existing `seoFields`. |

- Drafts and versions use the existing CMS limit.
- Access: `read: publishedOrAdmin`; create, update and delete for admins only. The hooks protect
  drafts the same way the page globals do.
- Hooks: `revalidateDocument`, `revalidateDeletedDocument`, and the IndexNow ping.

### `authors` collection (admin group: Site settings)

- Fields: name, slug, role (localized), photo (`media`), short bio (localized), profile links
  (`sameAs`).
- Access: public read, admin write.
- There is no separate author page. Each guide shows an author box (photo, name, role, bio) with a
  link to the About page, and outputs a `Person` node in its structured data.

### Pages

- **Ratgeber index** (`/ratgeber`, `/en/guides`):
  - a new page global `guides`, added to `websitePages`, with the shared page model (heading,
    sections, SEO)
  - below the heading, published guides grouped by related service, newest first
  - because it's in `websitePages`, the navbar link picker offers it automatically
  - until the global is published (an existing install gets it empty from the migration), the
    index renders with a heading from the messages instead of answering 404
- **Guide page** (`/ratgeber/<slug>`, `/en/guides/<slug>`), in this order:
  1. Heading: breadcrumb, title, summary, author, dates
  2. Cover image
  3. Body
  4. n8n template card
  5. FAQ
  6. Closing box: the related service's live package and price, with order or quote buttons,
     reusing the existing offer component
  7. Sources
  8. Author box
- **Service detail pages** get a "Ratgeber" list after the main content: up to three published
  guides for that service, newest first. It is hidden when there are none.

### English versions

- A guide has an English page only when its English title, summary and body exist. Load it with
  the German fallback turned off.
- If they don't exist, `/en/guides/<slug>` answers a 307 redirect to `/en/guides` (decided during the build, instead of 404), the guide is left out of the English
  index, and the sitemap and hreflang list only the German URL.
- The language switcher on a German-only guide links to the English guides index, not to a
  missing page.

### Structured data per guide

One graph:

- `Article`: headline, description, image, `datePublished`, `dateModified`, `inLanguage`,
  author → `Person`, publisher → `/#organization`, `about` → the related service's `#service`
- `BreadcrumbList` (Home › Ratgeber › Guide)
- `FAQPage`, when there are FAQ entries, built from the existing `question()` helper
- `Person`: name, role, image, `sameAs`

### Other wiring

- The sitemap gets the index and every published guide, with `lastModified` from Reviewed at or
  `updatedAt`.
- The chat assistant's knowledge (`src/lib/chat/knowledge.ts`) includes published guides, so the
  assistant can link to them.
- `llms.txt` lists guides (Piece 1).
- A guide with the SEO "Hide from search engines" flag stays out of the sitemap, `llms.txt`,
  IndexNow and the chat knowledge; the website's own lists still show it.
- A guide written only in English has no German page (404) and is left out of the German lists,
  as the English rule above works the other way round.
- UI strings go in `messages/de.json` and `messages/en.json`.

### Drafting workflow

- Claude writes a draft as Markdown with front matter: slug, title, summary, related service slug,
  author slug, template URL, FAQ, sources, and the meta title and description.
- Draft files live in `content/drafts/` (git-ignored) or the scratchpad. After import, the admin
  is the only copy that counts.
- `pnpm guide:draft <file> [--target <origin>]`:
  - converts the Markdown body to Lexical with Payload's Markdown converter
  - validates the front matter
  - sends the guide to the target site's draft endpoint
- **Draft endpoint (Claude's call, after the reviewer check).** This is a custom endpoint on the
  `guides` collection, `POST /api/guides/draft`. It is not a `users` API key, for two reasons:
  - `users` has no roles, so a `users` key would be full admin. It could read customers, orders
    and invoices.
  - Caddy limits only `/admin` and the `users` login API to the owner's network (PLAN.md §2), not
    the rest of `/api`.
- The endpoint:
  - accepts only the draft fields, with the related service and author given as slugs that the
    server resolves
  - creates a German **draft** guide and nothing else
  - refuses an existing slug
  - never publishes, never updates and never reads other data
  - checks a bearer secret from `GUIDE_DRAFT_TOKEN` with a constant-time compare, and is
    switched off when that variable isn't set
  - is rate-limited with the existing `takeRateLimit`
  - is covered by tests: the right secret creates a draft; a missing or wrong secret, an existing
    slug, and any attempt to publish are all rejected
- The secret lives in the production environment and in the owner's local `.env`. A leaked
  secret can create unpublished drafts and nothing more.
- A deploy-side task outside this repo: restrict `/api/guides/draft` in Caddy to the owner's
  network as well, as defence in depth.
- The default target is the local dev server.
- Each draft follows these rules:
  - Facts come from sources listed in the draft.
  - Prices come only from published service prices.
  - No numbers, clients or results that aren't real.
  - At least one link to the related service page.
  - The text is written for the German reader's actual question, not stuffed with keywords.

## First content (after the pieces are built)

1. Template 1: **incoming e-invoices by email → read and check XRechnung/ZUGFeRD → hand to
   accounting** (the n8n + e-invoicing bridge). Build it in n8n locally, submit it to n8n's
   Creator portal, and write the matching German guide.
2. Templates 2–3: **restaurant booking requests → calendar + confirmation**, and **trade-business
   requests → sorted + reply draft for the owner**.
3. Guides from search questions in the n8n niche, for example running n8n in compliance with
   DSGVO, self-hosting n8n, and moving from Zapier to n8n. Each guide is researched against what
   currently ranks before drafting.

## Left to the builder

- Component structure, file names and test layout within the existing patterns.
- Exact Lexical features for the guide body, within the list above.
- Whether the Service/Offer graph reuses `servicesOverviewJsonLd` directly or a shared helper.
- How the redirect table and the path table share one source of truth.
- Caching keys for guide loaders, following `src/lib/website/load.ts`.
