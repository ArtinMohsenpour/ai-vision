# Statistics (Umami) — proposal

Status: phases 1–3 approved and built (2026-12-22), with Umami Cloud first and self-hosting later; `docs/statistics.md` describes what was built. Phases 4–5 are a proposal, not approved. Research date: 2026-12-22.

## Goal

The owner logs into `/admin` and sees how the business is doing: who visits, where they come from, what they do, and what turns into enquiries, orders and money. No extra running cost if possible, and no consent banner.

## Opinion

Yes to Umami (already chosen in `PLAN.md`). Two changes to the idea:

1. **Not a collection.** A collection stores records. Statistics are read live, so build an admin page, `/admin/statistics` (Payload custom view). Nothing is copied into our database.
2. **Two kinds of numbers.** Business numbers (customers, requests, orders, bills, revenue) come from our own database and are exact. Visitor numbers come from Umami and are estimates. Show both on one page, never link a visitor to a customer.

## Hosting

No second server. On Hetzner, Umami is one more container on the planned CX33 (from about February 2027), with its own database in the same PostgreSQL (also already in `PLAN.md`). The server has 8 GB shared with the app, PostgreSQL and n8n.

Until the Hetzner move (site on Vercel + Neon):

| Option | Cost | Trade-off |
|---|---|---|
| **A. Umami as a second Vercel project + Neon database (recommended)** | €0 | A temporary setup to move later (`pg_dump`/`pg_restore` keeps the history). Not tried yet. |
| B. Rent the Hetzner server now, run only Umami on it | ≈ €11/month | Final setup early; server upkeep and backups start now. |
| C. Umami Cloud free plan | €0 | According to third-party reviews: no API access (so no admin page) and 6 months of history. Data region not confirmed. |

`PLAN.md` notes that Vercel's free Hobby plan is for non-commercial use only.

## Cookie banner

What the sources say:

- Umami sets no cookies.
- Its standard script reads the screen size, the browser language and one `localStorage` key (`umami.disabled`), and sends the first two to the server ([tracker source](https://github.com/umami-software/umami/blob/master/src/tracker/index.ts)).
- § 25 TDDDG covers reading information on the visitor's device, with or without personal data. The German authorities name `localStorage`, and reading device properties by JavaScript to build a fingerprint ([DSK Orientierungshilfe 1.2](https://www.datenschutzkonferenz-online.de/media/oh/OH_Digitale_Dienste.pdf), no. 21–26). They give no general exemption for audience measurement (no. 87–90).
- The EU "Digital Omnibus", which would change these rules, was still in committee ([European Parliament](https://oeil.europarl.europa.eu/oeil/en/procedure-file?reference=2025/0360(COD))). Don't plan on it.

So "no cookies" does not automatically mean "no consent". Many German sites run Umami without a banner; it is a grey area.

**Proposal:** don't load Umami's script. Send our own very small message (page address, referrer, event name) to our own server, which forwards it to Umami. It reads no screen size, language or storage. We lose screen-size statistics; phone/desktop still comes from the browser's request header. This lowers the risk but does not remove it: the EU guidance reads the law widely. Only a lawyer can confirm "no banner".

Always: a section in the privacy policy (Umami, Art. 6(1)(f) GDPR, how to object). Umami handles the IP address briefly to count visitors, so this is still data processing. No session replay, no heatmaps, no `identify()`: those need consent.

## What to measure

Events, each answering a question:

| Question | Events |
|---|---|
| Do visitors contact us? | `contact_sent`, `whatsapp_click`, `email_click`, `phone_click`, `chat_opened` |
| Where does ordering stop? | service page → `order_opened` → `signup` → `checkout_started` → payment (from our database) |
| Do custom requests work? | `quote_opened`, `quote_sent` |
| Does the portfolio help? | `portfolio_video_played`, `portfolio_link_click` |

Also: tag every link we hand out (flyer QR code, Google Business Profile, LinkedIn, email signature) with `utm_source`/`utm_campaign`, so Umami shows which one brings enquiries.

**Google Search Console and Bing Webmaster Tools** matter most for a new site: they show what people search before they arrive. Free, no script on the site. Already planned for launch; needs the real domain.

## Using the numbers

| What you see | What to change |
|---|---|
| Visits but no contact on a service page | The offer, price or button on that page |
| Many search impressions, few clicks | Title and description |
| Searches we have no page for | Write a guide |
| Order page opened, no signup | The signup step is too heavy |
| Mostly phones | Test phone layout first |
| A channel brings visits but no enquiries | Stop spending time on it |

A young B2B site may get only tens or a few hundred visits a month. Then percentages are noise: read counts, monthly, and talk to the people who enquire.

## Not worth it now

Heatmaps, session recordings, A/B tests, live visitor counters, per-customer tracking, charts copied into a collection, AI summaries of the numbers.

## Admin page

- Only `users` can open it; the server checks this, then calls Umami with a key kept in `.env`. The browser never sees the key.
- Top: to do now (new enquiries, open quote requests, unpaid bills).
- Business: new customers, orders, paid revenue by month (database).
- Website: visitors, top pages, sources, event counts for 7 / 30 / 90 days (Umami), with a link to the full Umami dashboard.
- If Umami is down, the business part still works.
- Readable at phone width.

## Phases

1. **Business numbers** on `/admin/statistics`, from the database. Needs no Umami and no domain.
2. **Umami running**, our own tracking message, the events, privacy text.
3. **Website numbers** on the admin page.
4. **With the custom domain:** Search Console, Bing, UTM links.
5. **Monthly:** 15 minutes, pick one thing to change.

## Also found

The online-shop service content promises customers "Statistik ohne Cookie-Banner" (statistics without a cookie banner) with Umami (`scripts/seed/online-shop.ts`); some places say "in der Regel", the headline does not. Given the above, soften it or deliver customer shops with the same lean tracking. Check what the live page says.

## To decide

- Hosting for the temporary phase: A, B or C.
- Own tracking message (recommended) or Umami's standard script.
