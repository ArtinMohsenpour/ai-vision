# Statistics

The page `/admin/statistics` shows business numbers from our own database and visitor numbers from Umami. Background and decisions: `docs/superpowers/specs/2026-12-22-statistics-design.md`.

## How a visit is counted

1. `VisitTracker` (`src/components/site/visit-tracker.tsx`) sends a small message to our own `/api/visit`. Umami's script is not loaded, and the browser never contacts Umami.
2. `/api/visit` reduces the message (`src/lib/statistics/visit.ts`) and passes it on to Umami after answering.
3. The admin page has an "Open Umami" button. With an API key it also reads the totals on the server (`src/lib/statistics/website.ts`) and shows them. Umami Cloud sells API keys only with its Pro plan, so for now (2026-12-22) there is no key and the numbers are in Umami's own dashboard.

Sent to Umami: page path, `utm_*` campaign tags, the referring site (domain only), event name, the browser's user agent, and the IP address with its last part removed. Umami uses the last two to tell visitors apart and to find the country.

Not sent or read: cookies, browser storage, screen size, language, other address parameters, form contents, names, email addresses, record numbers.

Never recorded: visitors who send Do Not Track or Global Privacy Control, page views in the customer portal, on email-link pages and in the admin's live preview.

Events: `src/lib/statistics/visit-events.ts`. `checkout_started` counts attempts; paid orders are in the business numbers. Shortened addresses mean two people with the same network and browser can count as one.

## Settings

| Variable              | Purpose                                                                         |
| --------------------- | ------------------------------------------------------------------------------- |
| `UMAMI_WEBSITE_ID`    | Turns tracking on. Empty: nothing is sent. Production only                      |
| `UMAMI_API_KEY`       | Optional. Shows the numbers in the admin. Secret; Umami Cloud: Pro plan only    |
| `UMAMI_COLLECT_URL`   | Self-hosted only, e.g. `https://<host>/api/send`. Default: Umami Cloud          |
| `UMAMI_API_URL`       | Self-hosted only, e.g. `https://<host>/api`. Default: `https://api.umami.is/v1` |
| `UMAMI_DASHBOARD_URL` | Self-hosted only, e.g. `https://<host>`. Default: `https://cloud.umami.is`      |

The website ID is `d6797cdd-47c1-401c-bd6a-7f0294842076` (not a secret). Public pages are cached, so redeploy after changing it. Set it for Vercel's Production environment only, so previews are not counted.

## Before turning it on

- The privacy policy is published in full (on 2026-12-22 the local page was still a placeholder) and describes the statistics in German and English. Draft of that section: `docs/privacy-statistics-draft.md`. Contents: purpose, data listed above, Umami as provider, legal basis, how to object.
- Umami's data processing agreement (https://umami.is/dpa, applies automatically with the account) is saved as a dated copy, and the account's data region is confirmed (Umami's dashboard address for this website says `eu`).

## Moving to our own server

Set the three address variables, the new website ID and a new API key, then redeploy. Self-hosted Umami signs in differently from Umami Cloud: check there whether `Authorization: Bearer <API key>` works or a login token is needed before switching.
