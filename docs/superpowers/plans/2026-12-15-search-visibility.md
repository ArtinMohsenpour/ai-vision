# Search and AI Visibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Rheino crawlable and understandable for Google, Bing and AI search, give German
pages German URLs before launch, and add a Ratgeber (guides) section with a draft-only import
path for AI-drafted guides.

**Architecture:** There are three parts, and each one ships on its own:

1. **Search basics.** `robots.txt`, sitewide and per-service structured data, `llms.txt` and
   IndexNow, all switched by one indexing flag.
2. **German URLs.** One path table that `localizedPath`, the `Link` wrapper and the proxy all use.
   Internal paths stay English, and German public paths are translated at the edge.
3. **Ratgeber.** `guides` and `authors` collections, a `guides-overview` page global, guide pages
   built from existing components, and a narrow `POST /api/guides/draft` endpoint fed by a
   Markdown import script.

**Tech Stack:** Next.js 16.4.6 (App Router), Payload 3.93.0 with Postgres, next-intl 4.15.1,
Lexical rich text, Vitest (int), Playwright (e2e).

**Spec:** `docs/superpowers/specs/2026-12-15-search-visibility-design.md`. Read it first. This plan
argues from it.

## Global Constraints

- Follow `CLAUDE.md`:
  - schema changes go through `pnpm payload migrate:create <name>` → review → `pnpm payload
    migrate` → `pnpm generate:types`, with no schema push
  - never hand-edit `src/payload-types.ts` or `importMap.js`
  - use color tokens only, `MediaImage`/`ResponsiveImage` for images, and next-intl `Link` or
    `localizedPath()` for links
  - put UI strings in `messages/de.json` and `messages/en.json`
  - add `revalidate` hooks to anything the website reads
  - access helpers live in `src/access/`, and private things deny by default
- No new npm packages. Payload 3.93.0, Next.js 16.4.6 and next-intl 4.15.1 stay unchanged.
- No new running costs and no background workers. IndexNow is one fire-and-forget request per
  publish.
- The admin stays usable at phone width.
- **No git commits unless the owner asks.** Each task ends with a checkpoint (tests green, diff
  ready for review) instead of a commit.
- Never invent numbers, clients or results in seed or fixture content that ships. Test fixtures
  use obviously fake data.
- Internal paths stay `/about`, `/pricing`, `/how-it-works`, `/contact`, `/privacy`, `/terms`,
  `/services/...` and `/guides/...`. German public paths are `/ueber-uns`, `/preise`,
  `/so-arbeiten-wir`, `/kontakt`, `/datenschutz`, `/agb`, `/leistungen/...` and `/ratgeber/...`.
  English public paths equal the internal paths with an `/en` prefix.
- `SITE_INDEXING` is off unless it equals `on`. Only production sets it.
- Run `pnpm db:up` before int tests. Int tests share one database and run one file at a time.

## Review Focus

These are inputs the spec implies but no feature test would naturally hit. Each one is pinned by
a test in the task named.

1. **Old German URLs with a query string or hash** (for example
   `/services/websites/order?extras=a,b&code=X#summary`) must redirect once, with 308, to the new
   path with the query unchanged. Saved selections, Stripe cancel links and emails depend on this.
   *Task 7.*
2. **Rich-text links stored as internal paths** (`/about`, `/services/x`) in existing CMS content
   must render as the German public path on German pages. *Task 6.*
3. **A guide that exists only in German:** its English URL redirects to `/en/guides`, and the
   sitemap, hreflang and `llms.txt` never list an English URL for it. *Tasks 10 and 11.*
4. **A draft request that tries to publish or set extra fields** (`_status: 'published'`,
   `publishedAt`, `id`, an unknown author slug) is rejected, and no row is created. *Task 12.*
5. **IndexNow failing** (network error, non-2xx response or timeout) never fails or slows the
   publish beyond the timeout. *Task 5.*

---

## Part 1 — Search basics

### Task 1: Indexing switch and `robots.txt`

**Files:**
- Create: `src/lib/website/indexing.ts`, `src/app/robots.ts`, `tests/int/robots.int.spec.ts`
- Modify: `.env.example` (add `SITE_INDEXING=` and `INDEXNOW_KEY=` with one-line comments),
  `PLAN.md` (phase H: "Set `SITE_INDEXING=on` and check `/robots.txt` on the live domain")

**Interfaces:**
- Produces:
  - `isIndexingOn(env?: NodeJS.ProcessEnv): boolean`, which is true only when `SITE_INDEXING`
    equals `on`
  - `robotsFor(indexing: boolean, origin: string): MetadataRoute.Robots`
  - `src/app/robots.ts` returns `robotsFor(isIndexingOn(), siteOrigin())`

- [ ] **Step 1: Write the failing tests** in `tests/int/robots.int.spec.ts`:
  - `isIndexingOn({ SITE_INDEXING: 'on' })` is `true`. It is `false` for `'ON'`, `'1'`,
    `'true'` and a missing value.
  - `robotsFor(false, 'https://rheino.de')` deep-equals
    `{ rules: [{ userAgent: '*', disallow: '/' }] }`, with no sitemap.
  - `robotsFor(true, 'https://rheino.de')` deep-equals
    `{ rules: [{ userAgent: '*', allow: ['/', '/api/media/file/'], disallow: ['/admin', '/api'] }], sitemap: 'https://rheino.de/sitemap.xml' }`.
    (Images are served from `/api/media/file/`; the longer allow wins over `Disallow: /api`.)
- [ ] **Step 2: Run** `pnpm test:int tests/int/robots.int.spec.ts`. Expected: FAIL (module not
  found).
- [ ] **Step 3: Implement** `isIndexingOn` and `robotsFor` in `src/lib/website/indexing.ts`, and
  `src/app/robots.ts` as a one-line default export.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then `pnpm dev`, and `curl -s
  localhost:3000/robots.txt` shows `Disallow: /`.
- [ ] **Step 5: Checkpoint.**

### Task 2: Sitewide Organization and WebSite structured data

**Files:**
- Modify: `src/lib/website/structured-data.ts`, `src/app/(frontend)/[locale]/layout.tsx`
- Create: `tests/int/structured-data.int.spec.ts`

**Interfaces:**
- Consumes: `loadFooter(locale)` → `{ footer, logo }` from `src/lib/website/load.ts`;
  `contactEmail` and `telephoneHref` from `src/lib/website/contact.ts`; `mediaPath` from
  `src/lib/media-url.ts`
- Produces:
  - `organizationId()` returns `` `${siteOrigin()}/#organization` ``
  - `websiteId()` returns `` `${siteOrigin()}/#website` ``
  - `siteJsonLd(locale: WebsiteLocale, footer: Footer | null, logo: Media | null): object`
    returns `{ '@context', '@graph': [Organization, WebSite] }`

- [ ] **Step 1: Write the failing tests:**
  - **`siteJsonLd` with a footer** that has the email `hallo@example.test`, the phone
    `+49 221 1234567` and the social profiles LinkedIn and GitHub:
    - The Organization node has `@id` equal to `organizationId()`, `name: 'Rheino'`, `email`,
      `telephone` (the same value `telephoneHref` uses, without `tel:`), `sameAs` equal to the
      two URLs, `address` deep-equal to
      `{ '@type': 'PostalAddress', addressLocality: 'Köln', addressCountry: 'DE' }`, and
      `areaServed: { '@type': 'Country', name: 'DE' }`.
    - The WebSite node has `publisher: { '@id': organizationId() }` and
      `inLanguage: ['de', 'en']`.
  - **`siteJsonLd(locale, null, null)`** still returns both nodes, without email, telephone,
    sameAs or logo.
  - **`faqPageJsonLd(...)`** has `@graph` types exactly `['FAQPage', 'BreadcrumbList']`, and the
    FAQPage `about` equals `{ '@id': organizationId() }`.
- [ ] **Step 2: Run** `pnpm test:int tests/int/structured-data.int.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `siteJsonLd`, `organizationId` and `websiteId`. Remove the WebSite and
  Organization nodes from `faqPageJsonLd`, keeping its `@id` references. In `layout.tsx`, load
  the footer and render `<JsonLd data={siteJsonLd(locale, footer, logo)} />` inside `<body>`.
- [ ] **Step 4: Run** the tests. Expected: PASS. Open `/` and `/faq` in `pnpm dev`: each page has
  exactly one Organization node in total.
- [ ] **Step 5: Checkpoint.**

### Task 3: Service detail structured data

**Files:**
- Modify: `src/lib/website/structured-data.ts`,
  `src/app/(frontend)/[locale]/services/[slug]/page.tsx`
- Test: `tests/int/structured-data.int.spec.ts`

**Interfaces:**
- Consumes: `offerView(service, settings)` from `src/lib/shop/offer.ts`; `servicePath`,
  `orderPath` and `quotePath` from `src/lib/pages.ts`
- Produces:
  - `serviceOfferNode(locale: WebsiteLocale, service: Service, settings: ShopSettingsView | null, showPrice: boolean): object`,
    the `Offer` → `itemOffered: Service` node that `servicesOverviewJsonLd` builds today. In both
    signatures, `ShopSettingsView` means `Parameters<typeof offerView>[1]`, the type
    `servicesOverviewJsonLd` already takes.
  - `serviceJsonLd(locale: WebsiteLocale, service: Service, settings: ShopSettingsView | null): object`
    returns a graph of `[BreadcrumbList, Service, Offer]`.

- [ ] **Step 1: Write the failing tests:**
  - **An orderable service** with a base price of 20000 cents and `vatRate` 0:
    - The breadcrumb names are `['Startseite', 'Leistungen', service.title]` in German and
      `['Home', 'Services', title]` in English.
    - The Service node has `@id` `<serviceUrl>#service`, `provider: { '@id': organizationId() }`
      and `areaServed: { '@type': 'Country', name: 'DE' }`.
    - The Offer has `priceSpecification.price` `200`, `priceCurrency: 'EUR'` and a `url` ending in
      `/order` (in German, `/leistungen/<slug>/order` once Task 6 lands; assert through
      `localizedPath` rather than a literal).
  - **A quote-only service:** the Offer has no `priceSpecification`, and its `url` is the quote
    path.
  - **`servicesOverviewJsonLd`** output for the same inputs is unchanged. Snapshot it before
    refactoring.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Extract `serviceOfferNode` from `servicesOverviewJsonLd` and build
  `serviceJsonLd` on top of it. In the service page, render
  `<JsonLd data={serviceJsonLd(locale, service, settings)} />` next to the existing
  `faqJsonLd`.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Checkpoint.**

### Task 4: `llms.txt`

**Files:**
- Create: `src/lib/website/llms.ts`, `src/app/llms.txt/route.ts`, `tests/int/llms.int.spec.ts`

**Interfaces:**
- Consumes: `loadServices('de')` and `loadShopSettings('de')`; `offerView`; `formatEuros` from
  `src/lib/shop/money.ts`
- Produces:
  - `llmsText(input: { origin: string; services: Service[]; settings: Parameters<typeof offerView>[1]; guides: { title: string; summary: string; path: string }[] }): string`.
    Task 11 passes real guides. Until then the route passes `[]`.
  - The route uses `GET` and returns `text/markdown; charset=utf-8`, with `dynamic = 'force-dynamic'`
    like `src/app/sitemap.ts`, since the loaders are already cached.

- [ ] **Step 1: Write the failing tests:**
  - The output starts with `# Rheino\n\n> `, followed by one German summary line saying that
    Rheino is a software and AI studio from Köln serving businesses (§14 BGB) across Germany.
  - It has a `## Leistungen` heading with one bullet per published service in the form
    `- [<title>](<absolute German URL>): <summary> Ab <formatEuros(base)>.`. A quote-only service
    has no "Ab" part.
  - A `## Ratgeber` heading appears only when `guides` is non-empty, with bullets in the form
    `- [<title>](<absolute URL>): <summary>`.
  - No line contains `/en/`.
- [ ] **Step 2: Run** `pnpm test:int tests/int/llms.int.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `llmsText` and the route.
- [ ] **Step 4: Run** the tests. Expected: PASS. `curl localhost:3000/llms.txt` shows the
  services.
- [ ] **Step 5: Checkpoint.**

### Task 5: IndexNow

**Files:**
- Create: `src/lib/website/indexnow.ts`, `src/hooks/indexnow.ts`, `src/app/indexnow.txt/route.ts`,
  `tests/int/indexnow.int.spec.ts`
- Modify: `src/collections/Services.ts` and `src/globals/pages.ts` (append the hooks after the
  `revalidate*` hooks)

**Interfaces:**
- Consumes: `isIndexingOn()` (Task 1); `localizedPath`; `websitePage`; `servicePath`; `siteOrigin`
- Produces:
  - `INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow'`
  - `indexNowPayload(urls: string[], key: string, origin: string): { host: string; key: string; keyLocation: string; urlList: string[] }`,
    where `keyLocation` is `` `${origin}/indexnow.txt` `` and `urlList` is de-duplicated
  - `pingIndexNow(urls: string[], opts?: { fetch?: typeof fetch; timeoutMs?: number; env?: NodeJS.ProcessEnv }): Promise<'skipped' | 'sent' | 'failed'>`.
    It never throws. The default timeout is 3000 ms. It returns `'skipped'` when indexing is off,
    when `INDEXNOW_KEY` is empty, or when `urls` is empty.
  - `publicUrls(paths: string[], locales: WebsiteLocale[]): string[]` builds absolute URLs
    through `localizedPath`.
  - Hooks:
    - `indexNowDocument: CollectionAfterChangeHook` and `indexNowGlobal: GlobalAfterChangeHook`.
      They use the same rule as `src/hooks/revalidate.ts`: export its existing
      `affectsPublicContent(doc, previousDoc)` and reuse it instead of copying it.
    - They call `void pingIndexNow(...)` and return the doc right away, without awaiting.
    - They skip when `req.context?.skipRevalidate` is set.
  - `/indexnow.txt` returns the key as `text/plain`, or 404 when `INDEXNOW_KEY` is unset.

- [ ] **Step 1: Write the failing tests:**
  - **`indexNowPayload`:** `indexNowPayload(['https://x.de/a', 'https://x.de/a'], 'k', 'https://x.de')`
    deep-equals `{ host: 'x.de', key: 'k', keyLocation: 'https://x.de/indexnow.txt', urlList: ['https://x.de/a'] }`.
  - **`pingIndexNow` with a stub `fetch`:**
    - It returns `'skipped'` with `env: {}` and never calls `fetch`.
    - With `env: { SITE_INDEXING: 'on', INDEXNOW_KEY: 'k' }`, it POSTs JSON to
      `INDEXNOW_ENDPOINT` and returns `'sent'`.
    - It returns `'failed'` when `fetch` rejects, when it resolves with status 500, and when it
      never resolves (with `timeoutMs: 50`, the test finishes in under 500 ms).
  - **`publicUrls(['/services/websites'], ['de', 'en'])`** contains both language URLs. Assert
    through `localizedPath`, so Task 6 doesn't break this test.
- [ ] **Step 2: Run** `pnpm test:int tests/int/indexnow.int.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the functions, the hooks and the route. Wire the hooks:
  - **Services:** the URLs are the service path, in de and en.
  - **Page globals:** the URLs are `websitePage(slug).path`, in de and en.
  - Guides are wired in Task 9.
- [ ] **Step 4: Run** the tests, then `pnpm test:int tests/int/content.int.spec.ts`. Expected:
  both PASS. Indexing is off in tests, so no network call happens.
- [ ] **Step 5: Checkpoint.**

## Part 2 — German URLs

### Task 6: Path table and link translation

**Files:**
- Create: `src/i18n/paths.ts`, `tests/int/paths.int.spec.ts`
- Modify:
  - `src/i18n/routing.ts`: `localizedPath` uses `publicPath`. Delete `servicesOverviewPath` and
    add `alternateLinks: false` to `defineRouting`, because canonical and hreflang come from page
    metadata and next-intl's `Link` header would list untranslated paths.
  - `src/i18n/navigation.tsx`: `Link` maps through `publicPath`, and `usePathname` returns
    `internalPath(...)`.
  - `src/proxy.ts`: delete the ad-hoc `/leistungen` branches. Task 7 replaces them.
  - `tests/int/links.int.spec.ts`: update the German expectations.

**Interfaces:**
- Produces:
  - `GERMAN_SEGMENTS: Readonly<Record<string, string>>`, which equals
    `{ about: 'ueber-uns', pricing: 'preise', 'how-it-works': 'so-arbeiten-wir', contact: 'kontakt', privacy: 'datenschutz', terms: 'agb', services: 'leistungen', guides: 'ratgeber' }`.
    Only the first path segment is translated. Deeper segments (`<slug>`, `order`, `quote`) stay
    as they are.
  - `publicPath(locale: string, internal: string): string` translates the first segment for
    `de` and returns `internal` unchanged for `en`. It keeps the query string and hash.
  - `internalPath(publicPathWithoutLocale: string): string` is the reverse for German segments.
    Unknown segments pass through unchanged.
  - `localizedPath(locale, path)` keeps its signature and behavior apart from the table.

- [ ] **Step 1: Write the failing tests** (table-driven over every `GERMAN_SEGMENTS` entry):
  - `publicPath('de', '/about')` is `'/ueber-uns'`.
  - `publicPath('de', '/services/websites/order?extras=a,b#x')` is
    `'/leistungen/websites/order?extras=a,b#x'`.
  - `publicPath('en', '/about')` is `'/about'`.
  - `publicPath('de', '/faq')` is `'/faq'`, and the same holds for `/impressum`, `/` and
    `/account/orders`.
  - `localizedPath('en', '/guides/x')` is `'/en/guides/x'`, and `localizedPath('de', '/guides')`
    is `'/ratgeber'`.
  - `internalPath(publicPath('de', p))` equals `p` for every table entry, with and without a
    trailing `/<slug>`.
  - `internalPath('/aboutness')` is `'/aboutness'`. Only whole segments are translated.
  - **Review Focus 2:** `richTextHref('/about', 'de')` is `'/ueber-uns'`,
    `richTextHref('/services/x', 'de')` is `'/leistungen/x'`, and
    `richTextHref('/about', 'en')` is `'/en/about'`.
  - `resolveLink({ type: 'internal', page: 'about' })?.href` stays `'/about'`. Links stay
    internal until `Link` or `localizedPath` renders them.
- [ ] **Step 2: Run** `pnpm test:int tests/int/paths.int.spec.ts tests/int/links.int.spec.ts`.
  Expected: FAIL.
- [ ] **Step 3: Implement** `src/i18n/paths.ts` and the changes to `routing.ts` and
  `navigation.tsx`.
- [ ] **Step 4: Run** the tests, then `pnpm test:int` in full. Expected: PASS. Fix any int test
  that asserted a German literal such as `/services/...` or `/leistungen` by asserting through
  `localizedPath` instead.
- [ ] **Step 5: Checkpoint.** German links now point to paths that don't render yet. Task 7 adds
  them, so do Tasks 6 and 7 back to back.

### Task 7: German routes and redirects

**Files:**
- Create: re-export route files under `src/app/(frontend)/[locale]/`. Each one is a one-liner
  like the existing `leistungen/page.tsx`: `export { default, generateMetadata } from '<english route>'`,
  plus every other named export the source route has (`generateStaticParams`, `dynamic`, ...).
  - `ueber-uns/page.tsx`
  - `preise/page.tsx`
  - `so-arbeiten-wir/page.tsx`
  - `kontakt/page.tsx`
  - `datenschutz/page.tsx`
  - `agb/page.tsx`
  - `leistungen/[slug]/page.tsx`
  - `leistungen/[slug]/order/page.tsx`
  - `leistungen/[slug]/quote/page.tsx`
- Create: `tests/e2e/german-urls.e2e.spec.ts`
- Modify: `src/i18n/paths.ts` (add `redirectTarget`), `src/proxy.ts`, and every e2e spec that
  asserts a German URL. That's `frontend`, `services-overview`, `service-page`, `shop`,
  `quote-request`, `contact`, `content-items`, `service-hero`, `project-maintenance` and `chat`,
  plus `tests/helpers/shop.ts`.

**Interfaces:**
- Consumes: `GERMAN_SEGMENTS`, `publicPath` and `internalPath` (Task 6)
- Produces:
  - `redirectTarget(pathname: string): string | null` returns the canonical pathname for a
    request pathname, or `null` when no redirect is needed:
    - **German with an English segment:** `/about` → `/ueber-uns`, and `/services/x/order` →
      `/leistungen/x/order`
    - **English with a German segment:** `/en/ueber-uns` → `/en/about`, and `/en/leistungen` →
      `/en/services`
    - **`/de/...`** → the German canonical path. Today next-intl handles the prefix and this
      table handles the segment. Return the final path directly so there is never a chain.
  - `proxy()` calls `redirectTarget(request.nextUrl.pathname)`. On a hit it clones the URL, sets
    the pathname, and returns `NextResponse.redirect(url, 308)`, which keeps the query. Otherwise
    it hands over to next-intl.

- [ ] **Step 1: Write the failing tests:**
  - **Int, `paths.int.spec.ts`:**
    - `redirectTarget('/about')` is `'/ueber-uns'`.
    - `redirectTarget('/de/about')` is `'/ueber-uns'`.
    - `redirectTarget('/de/services/x/quote')` is `'/leistungen/x/quote'`.
    - `redirectTarget('/en/leistungen/x')` is `'/en/services/x'`.
    - `redirectTarget('/ueber-uns')`, `redirectTarget('/en/about')` and `redirectTarget('/faq')`
      are all `null`.
    - `redirectTarget(redirectTarget(p)!)` is `null` for every table entry, so there are no
      chains.
  - **E2e, `german-urls.e2e.spec.ts`:**
    - Each German page in the spec's table renders with status 200 and its `<h1>`.
    - Each English page still renders.
    - **Review Focus 1:** a request to
      `/services/<seeded orderable slug>/order?extras=a,b&code=X` returns 308 with a `location`
      of `/leistungen/<slug>/order?extras=a,b&code=X`. Use `request.get(..., { maxRedirects: 0 })`.
    - The canonical `<link>` on `/ueber-uns` is `<origin>/ueber-uns`, and the hreflang `en`
      alternate is `<origin>/en/about`.
    - The language switcher on `/ueber-uns` links to `/en/about`, and on `/en/about` it links to
      `/ueber-uns`.
    - The sitemap contains `/ueber-uns` and does not contain `<origin>/about`.
  - **Int, `shop-checkout.int.spec.ts`:** the German checkout `cancelUrl` ends with
    `localizedPath('de', orderPath(slug))`.
- [ ] **Step 2: Run** `pnpm test:int tests/int/paths.int.spec.ts` and
  `pnpm test:e2e tests/e2e/german-urls.e2e.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `redirectTarget`, the proxy change and the re-export routes.
- [ ] **Step 4: Run** the new tests, then `pnpm test:int` and `pnpm test:e2e` in full. Update the
  listed specs' German URL assertions to the new paths. Expected: all PASS.
- [ ] **Step 5: Checkpoint.**

## Part 3 — Ratgeber

### Task 8: Schema for `authors`, `guides` and the `guides-overview` page

**Files:**
- Create: `src/collections/Authors.ts`, `src/collections/Guides.ts`,
  `src/fields/n8n-template.ts`, `tests/int/guides-access.int.spec.ts`, and the migration
  `src/migrations/<timestamp>_guides.ts` (generated)
- Modify:
  - `src/payload.config.ts`: add `Guides` after `Services` and `Authors` before `Media`
  - `src/lib/pages.ts`: add `{ slug: 'guides-overview', path: '/guides', de: 'Ratgeber', en: 'Guides' }`
    after `faq`
  - `src/globals/pages.ts`: admin label `'Guides overview (Ratgeber)'`; add `'guides-overview'`
    to `BAND_PAGES` in `website-page.tsx`
  - `scripts/seed/content.ts` (`pageData` for `guides-overview`: German and English heading only,
    no sections)
  - `src/payload-types.ts` (generated)

**Interfaces:**
- **`authors`** (group `ADMIN_GROUPS.settings`, `useAsTitle: 'name'`):
  - Fields:
    - `name` (text, required)
    - `slug` (`slugField(...)`)
    - `role` (text, localized, required)
    - `photo` (upload `media`, `filterOptions: imagesOnly`)
    - `bio` (textarea, localized, required, `maxLength: 600`)
    - `profiles` (array of `{ url }` validated with `validateExternalURL(true)`)
  - Access: `read: anyone`; `create`, `update` and `delete: isAdmin`.
  - Hooks: `afterChange: [revalidateDocument]` and `afterDelete: [revalidateDeletedDocument]`.
    The website shows authors, and the collection has no drafts, so every change refreshes the
    cache.
- **`guides`** (group `ADMIN_GROUPS.pages`, labels `Guide` / `Ratgeber (guides)`,
  `useAsTitle: 'title'`, `defaultColumns: ['title', 'service', '_status', 'publishedAt']`):
  - Fields, as in the spec's table:
    - `slug`
    - `title` (localized, required, `maxLength: 120`)
    - `summary` (textarea, localized, required, `maxLength: 320`)
    - `body` (richText, localized, required). Use `lexicalEditor` with the default features plus
      `EXPERIMENTAL_TableFeature()`, with headings limited to h2 and h3.
    - `service` (relationship `services`, required)
    - `author` (relationship `authors`, required)
    - `templateUrl` (text, `validateN8nTemplateUrl`)
    - `faq` (array, localized: `question` text required, `answer` richText required)
    - `sources` (array, localized: `title` and `url`, both required, `url` via
      `validateExternalURL(true)`)
    - `publishedAt` (date, sidebar)
    - `reviewedAt` (date, sidebar)
    - `cover` (upload `media`, images only)
    - the `seoFields` tab
  - `versions: { drafts: true, maxPerDoc: CMS_VERSION_LIMIT }`
  - Access: `read: publishedOrAdmin`; `create`, `update`, `delete` and `readVersions: isAdmin`.
  - Hooks:
    - `beforeOperation: [protectCollectionDrafts]`
    - `beforeChange: [setPublishedAt]`, which sets `publishedAt` to now when `_status` becomes
      `published` and `publishedAt` is empty
    - `afterChange` and `afterDelete` are wired in Task 9
- `validateN8nTemplateUrl(value: unknown): true | string` accepts empty values and URLs that
  start with `https://n8n.io/workflows/` followed by a numeric id. Everything else gets a message.

- [ ] **Step 1: Write the failing tests** in `tests/int/guides-access.int.spec.ts`. Follow the
  setup pattern in `tests/int/content.int.spec.ts`: create an admin and a customer, and clean up
  by slug stamp.
  - An anonymous `find` (`overrideAccess: false`) returns a published guide and not a draft one.
  - An anonymous `find` with `draft: true` throws Forbidden.
  - A customer cannot `create`, `update` or `delete` a guide or an author. An admin can.
  - An anonymous `find` on `authors` returns the author.
  - Publishing a guide without `publishedAt` sets it. Republishing doesn't change it.
  - `validateN8nTemplateUrl`:
    - accepts `''` and `'https://n8n.io/workflows/1234'`
    - accepts `'https://n8n.io/workflows/1234-some-name'`
    - rejects `'http://n8n.io/workflows/1'`, `'https://evil.example/workflows/1'` and
      `'https://n8n.io/blog/x'`
- [ ] **Step 2: Run** `pnpm test:int tests/int/guides-access.int.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the collections, the page entry and the field. Then run
  `pnpm payload migrate:create guides`. **Review the migration:**
  - It creates `authors`, `guides`, their `_locales`, `_v` and array tables, and the
    `guides_overview` global tables.
  - It contains no drops.

  Then run `pnpm payload migrate`, `pnpm generate:types` and `pnpm generate:importmap`.
- [ ] **Step 4: Run** the tests, `pnpm typecheck` and `pnpm content:seed`. Expected: PASS, and
  the "Guides overview (Ratgeber)" page exists in the admin with a published heading. Check the
  guide edit screen at 390 px width: the fields stack and the body editor is usable.
- [ ] **Step 5: Checkpoint.**

### Task 9: Guide loaders and hooks

**Files:**
- Modify: `src/lib/website/load.ts`, `src/collections/Guides.ts` (hooks)
- Create: `src/lib/website/guides.ts`, `tests/int/guides-load.int.spec.ts`

**Interfaces:**
- Produces:
  - In `guides.ts`:
    - `guidePath(slug: string): string` returns `` `/guides/${slug}` ``
    - `hasLanguage(guide: Pick<Guide, 'title' | 'summary' | 'body'>): boolean`, which is true
      when all three are non-empty
  - In `load.ts`, cached like the others:
    - `loadGuides(locale: WebsiteLocale): Promise<Guide[]>` returns published guides, newest
      `publishedAt` first, `depth: 1`. For `en` it loads with `fallbackLocale: false` and keeps
      only `hasLanguage`.
    - `loadGuide(slug: string, locale: WebsiteLocale): Promise<Guide | null>` follows the same
      fallback rule and returns `null` when the language is missing.
    - `loadGuideLanguages(slug: string): Promise<WebsiteLocale[]>` returns the published
      languages of one guide. It reads with `locale: 'all'` and is used by metadata, the sitemap
      and IndexNow.
  - Guides hooks: `afterChange: [revalidateDocument, indexNowDocument]` and
    `afterDelete: [revalidateDeletedDocument]`. IndexNow sends `guidePath(slug)` for the
    languages from `loadGuideLanguages`. The hook reads uncached through `req.payload`, not the
    `unstable_cache` loader.

- [ ] **Step 1: Write the failing tests:**
  - A guide published with German only:
    - `loadGuides('de')` includes it, and `loadGuides('en')` does not.
    - `loadGuide(slug, 'en')` is `null`.
    - `loadGuideLanguages(slug)` deep-equals `['de']`.
  - After adding the English title, summary and body and publishing, `loadGuideLanguages` is
    `['de', 'en']`.
  - A draft guide is in neither list.
  - The order is by `publishedAt`, newest first.
  - Loaders use `unstable_cache`, which doesn't work in Vitest. At the top of the file, add
    `vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag: () => {} }))`.
- [ ] **Step 2: Run** `pnpm test:int tests/int/guides-load.int.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Checkpoint.**

### Task 10: Guide pages, index and structured data

**Files:**
- Create:
  - `src/app/(frontend)/[locale]/guides/page.tsx`
  - `src/app/(frontend)/[locale]/guides/[slug]/page.tsx`
  - the re-exports `src/app/(frontend)/[locale]/ratgeber/page.tsx` and
    `src/app/(frontend)/[locale]/ratgeber/[slug]/page.tsx`
  - `src/components/site/guide-article.tsx` (heading, body, template card, FAQ, closing offer,
    sources, author box)
  - `src/components/site/guide-list.tsx` (cards grouped by service, reused in Task 11)
  - `tests/e2e/guides.e2e.spec.ts`
- Modify:
  - `src/lib/website/structured-data.ts` (`guideJsonLd`)
  - `src/lib/website/metadata.ts`: add `languages?: WebsiteLocale[]` to `seoMetadata`. It
    defaults to `['de', 'en']`. Alternates list only those languages, and `x-default` appears only
    when `de` is in the list.
  - `src/components/site/rich-text.tsx`, if it doesn't render table nodes yet
  - `messages/de.json` and `messages/en.json`, with a new `Guides` namespace. The server renders
    it, so no `ClientMessages` change is needed.
  - `tests/int/structured-data.int.spec.ts`

**Interfaces:**
- Consumes:
  - the loaders from Task 9
  - `WebsitePageView` with its `afterHeading` slot, for the index
  - `Offer` from `src/components/site/offer.tsx` with `layout="compact"` for the closing box,
    using the guide's `service`
  - `RichText`, `MediaImage` and `faqEntries`-style FAQ rendering. Reuse the FAQ item's
    component if it takes plain props. Otherwise render `<details>` the same way.
- Produces:
  - `guideJsonLd(locale: WebsiteLocale, guide: Guide, author: Author, service: Service): object`
    returns a graph of `[Article, BreadcrumbList, Person]`, plus `FAQPage` when `guide.faq` is
    non-empty:
    - **`Article`:** `headline`, `description` (the summary), `image` (the cover's wide size),
      `datePublished` (`publishedAt`), `dateModified` (`reviewedAt` ?? `updatedAt`),
      `inLanguage`, `author: { '@id': '<origin>/#person-<author.slug>' }`,
      `publisher: { '@id': organizationId() }`,
      `about: { '@id': '<service URL>#service' }` and `mainEntityOfPage` (the guide URL)
    - **`Person`:** `name`, `jobTitle` (role), `image` and `sameAs` (the profiles)
  - Guide page behavior:
    - It returns 404 when the slug is invalid or the guide doesn't exist in German.
    - For `en` without English, it **redirects with 307 to `/en/guides`**. This makes the
      language switcher's link to `/en/guides/<slug>` land on the English index without any
      client logic, which meets the spec's rule that the switcher leads to the English guides
      index. It replaces the spec's 404 for this one case.
    - Metadata uses `seoMetadata({ path: guidePath(slug), languages: await loadGuideLanguages(slug), ... })`,
      with the cover's wide size as `fallbackImage` when there is no SEO image.
  - Section order on the page, as in the spec: heading (breadcrumb, H1, summary, author name,
    "Veröffentlicht am" / "Aktualisiert am"), cover, body, template card ("Vorlage auf n8n.io"
    linking to `templateUrl` with `rel="noopener"`), FAQ, the closing `Offer` (left out when the
    service isn't published or active), numbered sources, and the author box (photo, name, role,
    bio, link to `/about`).
  - The index page renders the `guides-overview` page through `WebsitePageView` with
    `afterHeading={<GuideList guides={await loadGuides(locale)} />}`. It shows an empty-state line
    from `Guides.empty` when there are no guides.

- [ ] **Step 1: Write the failing tests:**
  - **Int, `guideJsonLd`:**
    - The graph types are `['Article', 'BreadcrumbList', 'Person', 'FAQPage']` when the guide has
      FAQ entries, and the same without `FAQPage` when it has none.
    - The breadcrumb names are `['Startseite', 'Ratgeber', title]`.
    - The Article `author['@id']` equals the Person's `@id`.
    - `dateModified` equals `reviewedAt` when it is set, and `updatedAt` otherwise.
  - **Int, `seoMetadata`:** with `languages: ['de']` the alternates are
    `{ de: <url>, 'x-default': <url> }` with no `en`.
  - **E2e, `guides.e2e.spec.ts`**, seeding through the Local API in `beforeAll`: a German-only
    guide with a FAQ, a source, a template URL and a published service, plus one guide in both
    languages.
    - `/ratgeber` lists both guides under their service. `/en/guides` lists only the bilingual
      one.
    - `/ratgeber/<de-only>` shows the H1, the template card link, the FAQ, the closing offer with
      the service's price text, the sources and the author name.
    - The JSON-LD script parses and contains `"@type":"Article"`.
    - **Review Focus 3:**
      - `/en/guides/<de-only>` answers 307 with a `location` ending in `/en/guides`.
      - The hreflang alternates on `/ratgeber/<de-only>` have no `en` entry.
      - The language switcher on it links to `/en/guides/<de-only>`, which redirects.
    - A guide whose service is unpublished still renders without the closing offer.
    - At 390 × 844 the guide page has no horizontal scroll (`scrollWidth <= clientWidth`),
      including a guide with a table.
- [ ] **Step 2: Run** `pnpm test:int tests/int/structured-data.int.spec.ts` and
  `pnpm test:e2e tests/e2e/guides.e2e.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the pages, components, messages and metadata option. Tables in the
  body scroll horizontally inside their own wrapper, never the page. Use tokens only.
- [ ] **Step 4: Run** the tests, `pnpm typecheck` and `pnpm lint`. Expected: PASS.
- [ ] **Step 5: Checkpoint.**

### Task 11: Wiring guides into the sitemap, service pages, chat and `llms.txt`

**Files:**
- Modify:
  - `src/app/sitemap.ts`
  - `src/app/(frontend)/[locale]/services/[slug]/page.tsx`
  - `src/lib/chat/knowledge.ts`
  - `src/app/llms.txt/route.ts`
  - `src/lib/website/load.ts` (`loadGuidesForService`)
- Test: `tests/e2e/guides.e2e.spec.ts`, `tests/int/chat-knowledge.int.spec.ts` (new),
  `tests/int/llms.int.spec.ts`

**Interfaces:**
- Produces:
  - `loadGuidesForService(serviceId: number, locale: WebsiteLocale, limit = 3): Promise<Guide[]>`
  - The sitemap adds:
    - the `guides-overview` page through the existing `websitePages` loop, which already happens
      once Task 8 lands
    - one entry per published guide for each language in `loadGuideLanguages`
    - `lastModified` set to `reviewedAt ?? updatedAt`
    - alternates only for existing languages, with `x-default` only when German exists
  - The service page renders `<GuideList>` (heading `Guides.relatedTitle`) after `Sections`
    when `loadGuidesForService` returns any guides.
  - Chat knowledge gets an exported pure function
    `guidePassages(guides: Guide[], locale: WebsiteLocale): Passage[]` (export the `Passage` type).
    Each guide becomes one passage: the title, the href to the guide, and a body made of the
    summary, the plain text of the body and the FAQ question and answer text, using the existing
    `plain()` helper. The passage builder calls it with `await loadGuides(locale)`.
  - The `llms.txt` route passes German guides as `{ title, summary, path: localizedPath('de', guidePath(slug)) }`.

- [ ] **Step 1: Write the failing tests:**
  - **E2e:**
    - The sitemap XML contains `/ratgeber/<de-only>` and no `/en/guides/<de-only>`, and contains
      both URLs for the bilingual guide.
    - The service page for the seeded service shows a link to each of its guides.
  - **Int, new `tests/int/chat-knowledge.int.spec.ts`.** The existing `chat.int.spec.ts` mocks
    the whole knowledge module, so it can't test this. `guidePassages([guide], 'de')` returns one
    passage:
    - its `href` is `localizedPath('de', guidePath(slug))`
    - its `body` contains the summary, a sentence from the body and the FAQ answer text

    Build the guide as a plain object with a minimal Lexical body.
  - **Int, `llms.int.spec.ts`:** a guide with a German title only appears in the German output.
    This is already covered by the `llmsText` input shape. Add a route-level assertion only if
    cheap.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Checkpoint.**

### Task 12: Draft endpoint and `guide:draft` script

**Files:**
- Create:
  - `src/endpoints/guide-draft.ts`
  - `scripts/guide-draft.ts`
  - `scripts/guide-draft/parse.ts` (front matter and validation, a pure function)
  - `tests/int/guide-draft.int.spec.ts`
  - `content/drafts/.gitkeep`
- Modify:
  - `src/collections/Guides.ts` (`endpoints: [guideDraftEndpoint]`)
  - `package.json`: add `"guide:draft": "cross-env NODE_OPTIONS=--no-deprecation tsx scripts/guide-draft.ts"`.
    `tsx` is already installed, because `test:e2e` uses it. The script only makes HTTP calls, so it
    doesn't need `payload run`.
  - `.gitignore`: `content/drafts/*` and `!content/drafts/.gitkeep`
  - `.env.example`: `GUIDE_DRAFT_TOKEN=` (production and the owner's local machine only) and
    `RHEINO_DRAFT_TARGET=` (the default target origin, `http://localhost:3000`)

**Interfaces:**
- **`GuideDraftInput`**, validated with `zod` (already a dependency) and `.strict()`, so unknown
  keys are rejected:
  - `slug` (`isSlug`)
  - `title` (1–120)
  - `summary` (1–320)
  - `bodyMarkdown` (1–60000)
  - `serviceSlug` (`isSlug`)
  - `authorSlug` (`isSlug`)
  - `templateUrl?` (`validateN8nTemplateUrl`)
  - `faq?` (`{ question, answerMarkdown }[]`, up to 12)
  - `sources?` (`{ title, url }[]`, up to 20, https only)
  - `seo?` (`{ title? ≤70, description? ≤320 }`)
- **`guideDraftEndpoint: Endpoint`**: `{ path: '/draft', method: 'post', handler }`, served at
  `POST /api/guides/draft`.
  - It answers 404 when `GUIDE_DRAFT_TOKEN` is unset.
  - It answers 401 unless `Authorization: Bearer <token>` matches. Compare with
    `crypto.timingSafeEqual` on equal-length buffers, and treat a length mismatch as unequal.
  - It answers 429 when `takeRateLimit(payload, 'guide-draft', 20, 3600)` refuses.
  - It answers 400 for an invalid body.
  - It answers 422 when the service or author slug doesn't exist, or when the guide slug already
    exists in any status. Include drafts in that check by using `draft: true` with
    `overrideAccess: true`.
  - Otherwise it creates the guide with `locale: 'de'`, `draft: true`, `overrideAccess: true`
    and `data: { ...mapped, _status: 'draft' }`, and answers 201 with `{ id, adminUrl }`.
  - It converts `bodyMarkdown` and each `answerMarkdown` to Lexical with
    `convertMarkdownToLexical({ editorConfig, markdown })`, where `editorConfig` comes from
    `editorConfigFactory.fromField` for the guides `body` field. Unsupported Markdown, such as raw
    HTML, answers 400 and never stores partial content.
- **`parseDraftFile(text: string): GuideDraftInput`** reads YAML-style front matter between
  `---` lines and uses the rest as `bodyMarkdown`. Keep the parser minimal, and fail with a clear
  message naming the bad key.
- **`scripts/guide-draft.ts <file> [--target <origin>]`:**
  - It reads the file, calls `parseDraftFile`, and POSTs JSON to `<target>/api/guides/draft`
    with `Authorization: Bearer ${GUIDE_DRAFT_TOKEN}` from `.env`.
  - It prints the admin URL on 201, and the status with the error on anything else.
  - It never prints the token.

- [ ] **Step 1: Write the failing tests** in `tests/int/guide-draft.int.spec.ts`. Call the
  handler directly with a constructed `PayloadRequest`, or through the REST handler the way
  other int tests do. Set `process.env.GUIDE_DRAFT_TOKEN` in `beforeAll` and restore it in
  `afterAll`.
  - A valid body with the right token answers 201. The created guide has `_status: 'draft'`,
    German title and body, the resolved service and author ids, and no `publishedAt`.
  - Each of these answers 401: a missing header, the wrong token, and a token with a different
    length.
  - An unset `GUIDE_DRAFT_TOKEN` answers 404.
  - **Review Focus 4:** a body with `_status: 'published'`, `publishedAt`, `id` or `seo.noIndex`
    answers 400 (strict schema). An unknown `authorSlug` answers 422. In every case the guide
    count is unchanged.
  - Posting the same slug twice answers 422 the second time.
  - Markdown with `## Heading`, a list, a link, a table and inline code converts to Lexical. The
    saved body contains a heading node with tag `h2` and a table node.
  - `parseDraftFile`:
    - parses a fixture with every key
    - rejects an unknown front-matter key with a message that names it
    - rejects a missing `title`
- [ ] **Step 2: Run** `pnpm test:int tests/int/guide-draft.int.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the endpoint, the parser, the script and the config changes.
- [ ] **Step 4: Run** the tests. Expected: PASS. Then do an end-to-end check against `pnpm dev`:
  - With a local `GUIDE_DRAFT_TOKEN`, put a sample draft in `content/drafts/sample.md` and run
    `pnpm guide:draft content/drafts/sample.md`.
  - It prints an admin URL, the draft opens in the admin, and nothing is published.
  - Delete the sample guide afterwards.
- [ ] **Step 5: Checkpoint.**

### Task 13: Docs and full verification

**Files:**
- Modify:
  - `PLAN.md`:
    - the Payload model gets `guides`, `authors` and `guides-overview`
    - the `site-settings` row is removed, with a note that business details come from the Footer
    - the German paths go in §8 Pages and in the Globals table routes
    - the roadmap row "Search and AI visibility" points to this plan
    - phase H gets `SITE_INDEXING=on`, Search Console with DNS verification, the Bing import from
      Search Console, the sitemap submitted in both, and the Caddy restriction on
      `/api/guides/draft` to the owner's network (deploy repo)
  - `docs/cms.md`: a "Ratgeber (guides)" section covering the fields, English-only-when-translated,
    the draft workflow with the `guide:draft` usage, and the spec's drafting rules (facts from listed
    sources, prices only from published services, no invented numbers or clients, at least one link
    to the related service, written for the reader's actual question)
  - `docs/services-overview-seo.md`: the URL now reads `/leistungen` everywhere, and the
    structured data notes mention the sitewide Organization
  - `CLAUDE.md`: the Architecture rules get one line: "German public paths are translated from
    internal paths by `src/i18n/paths.ts`. Add new German segments there, not in the proxy."
  - `docs/superpowers/specs/2026-12-15-search-visibility-design.md`: the status line says "built
    per docs/superpowers/plans/2026-12-15-search-visibility.md". Note the 307 redirect for
    untranslated English guides.

- [ ] **Step 1: Run** `pnpm typecheck`. Expected: no errors.
- [ ] **Step 2: Run** `pnpm lint`. Expected: no errors.
- [ ] **Step 3: Run** `pnpm test:int`. Expected: all PASS.
- [ ] **Step 4: Run** `pnpm test:e2e`. Expected: all PASS.
- [ ] **Step 5: Run** `pnpm build`. Expected: the build succeeds.
- [ ] **Step 6: Check by hand** in `pnpm dev`:
  - `/robots.txt` shows `Disallow: /`.
  - `/llms.txt` lists the services.
  - The JSON-LD on `/`, `/leistungen/<slug>` and `/ratgeber/<slug>` passes a structured-data
    validator. Paste the rendered script into a local JSON check: it parses and has unique
    `@id`s.
  - The admin guide editor is usable at 390 px.
- [ ] **Step 7: Checkpoint.** Report to the owner what changed and what's left for them:
  - author profile content (name, photo, bio)
  - Search Console and Bing
  - the Caddy rule
  - `SITE_INDEXING` and `INDEXNOW_KEY` in production
