# Top 3 in Google and AI answers: research report

2026-12-22 · Research only, no code changed · Builds on the [search visibility spec](superpowers/specs/2026-12-15-search-visibility-design.md)

## 1. Short answer

**Can Rheino reach the top 3?** Yes for specific and local searches, within about 3–12 months. For the big city searches ("Webdesign Köln"), expect two years or more. For the widest searches ("Softwarefirma Deutschland"), it is not a realistic goal.

**Is there a fast and reliable way?** Fast is possible in small niches. Reliable is not: nobody can guarantee a position, and new sites move up and down a lot.

**What about AI assistants?** They have no fixed top 3. Asked the same question twice, ChatGPT or Google's AI gives the same list of companies less than 1 time in 100 ([SparkToro, 2,961 runs](https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/)). The useful goal is "named in X% of answers".

**The three things that matter most now:**

1. **The start date.** The clock most likely starts when Google first indexes the real domain, so every month of waiting is a month lost. The business registration decides that date, not the domain purchase (section 4).
2. **Proof.** The site shows no named person, no real testimonial and no project page. That is the biggest gap, for Google and for AI.
3. **Pages for the searches you want.** None of the main German pages contains "Website erstellen lassen" or "Software entwickeln lassen".

The technical base (sitemap, language tags, structured data, AI crawler access, speed) is already good. More technical work will not move you into the top 3.

## 2. How long it takes

Counted from the day the real domain is indexed. These are estimates from the evidence below, not promises.

| Goal | Examples | Time to top 3 | Confidence |
| --- | --- | --- | --- |
| Your own name | "Rheino" | Weeks | High |
| Narrow service or smaller town | "n8n Automatisierung Agentur Köln", "XRechnung Schnittstelle entwickeln", "Softwareentwicklung Festpreis kleine Unternehmen", software + Bergisch Gladbach, Neuss or Mönchengladbach | 3–9 months | Medium |
| Map results near your address | Software and AI firms in Köln | 3–12 months, with real reviews | Medium-low |
| Contested niche or region | "KI Agentur Köln", "n8n Agentur", "Softwareentwicklung NRW", "Website zum Festpreis", Leverkusen | 6–12 months | Medium |
| Big city and buying searches | "Softwareentwicklung Köln", "Webdesign Köln", "Webagentur Köln", "Onlineshop erstellen lassen", "App entwickeln lassen" | 24+ months, not guaranteed | Low |
| Widest national searches | "Softwarefirma Deutschland", "Softwareentwicklung Unternehmen", probably "Website erstellen lassen" | Not realistic | Medium |
| Named by AI for a niche in Köln/NRW | "Who builds n8n automations in Köln?" | Now and then after 3–6 months, regularly after 6–12 | Low-medium |
| Named by AI for all of Germany | Niche question / general question | 12–24 months / may never be stable | Low |

### Why not faster

- Only 1.74% of new pages reach the top 10 within a year, or 6.11% in a stricter sample ([Ahrefs](https://ahrefs.com/blog/how-long-does-it-take-to-rank/)).
- Domains under two years old make up 1.42% of top-3 domains ([SE Ranking](https://seranking.com/blog/domain-age-ranking-factor/)).
- Both studies are mostly English-language. I found no German one.

### Why it is still possible

Small new firms from NRW already rank. These positions were checked twice on google.de on 2026-12-22, from Köln:

| Firm | Size and age | Position |
| --- | --- | --- |
| n8n-agentur.de, Moers | 3 people named, domain first seen May 2025, 1 Google review | #1 for "n8n Agentur", both times |
| Core Industry, Bottrop | Sole trader, site first archived May 2026, 1 review | #1 for "Softwareentwicklung Festpreis kleine Unternehmen", both times. For "Softwareentwicklung NRW": #3, then #8 later the same day |
| Hypex Media, Solingen | Says founded January 2026, 72 reviews | #2, then #3 for "Softwareentwicklung Bergisch Gladbach" |

They share one pattern: a focused page for each service and place. Some also show public "from" prices, stick to one narrow specialty, or have many reviews and local press. We only looked at winners, so this shows what is possible, not what is likely.

### "Germany" is not one race

Google adapts results to the searcher's location. "Webagentur" without a city returned mostly Köln agencies. So a new firm wins Germany through specific services, where fewer firms compete, and not through one general word like "Webagentur".

## 3. How AI assistants choose

| Assistant | Where it looks | What you need |
| --- | --- | --- |
| Google AI answers | Google's index | Normal SEO. Google says it does not use `llms.txt` and needs no special markup ([Google](https://developers.google.com/search/docs/appearance/ai-features)) |
| ChatGPT | Its own search crawler, plus Microsoft data | Allow `OAI-SearchBot` ([OpenAI](https://developers.openai.com/api/docs/bots)), be in Bing |
| Copilot | Microsoft/Bing | Bing Webmaster Tools, Bing Places |
| Perplexity, Claude | Their own crawlers | Allow them (already done once indexing is on) |

- **Mentions on other websites matter most.** They go together with AI visibility (0.66–0.71) far more than link authority does (0.27 for ChatGPT). YouTube mentions are strongest at 0.74 ([Ahrefs](https://ahrefs.com/blog/ai-brand-visibility-correlations/), a correlation study of large brands).
- **Google first, ChatGPT second.** In November 2026, organic search in the German-speaking countries brought 19 times as many visits as all AI assistants together. In January it was 88 times. ChatGPT is 94% of AI traffic ([SE Ranking](https://seranking.com/de/blog/ai-traffic-dach-studie/)).
- **Google's AI answer now sits above the results.** It appeared for all 27 searches we tried. For "Softwareentwicklung Köln" it named three firms and cited koeln.de and Sortlist, so being listed there helps twice.

## 4. The order of steps matters

"Buy the domain in a couple of months, then start" is the slow version. But going live early has legal limits:

- The first advertising to customers can already count as starting a business, which requires registration ([IHK Berlin](https://www.ihk.de/berlin/service-und-beratung/recht-und-steuern/gewerberecht/gewerbeanzeige-klapp-4321502)).
- Even an "under construction" page can need a legal notice (Impressum) ([IHK Karlsruhe](https://www.ihk.de/karlsruhe/fachthemen/recht/internetrecht/impressumspflichten-6266634)).
- Vercel's free plan is for non-commercial use only, so the real launch needs the planned Hetzner server first (`PLAN.md`, section 2).
- The Gründungsstipendium.NRW grant must be applied for **before** registration ([guideline](https://recht.nrw.de/lrmb/verwaltungsvorschrift/01102026-richtlinie-ueber-die-gewaehrung-von-stipendien-zur-foerderung/)). It pays €1,200 a month for up to 12 months, but asks for an innovative idea and must be your main occupation. A normal web agency will probably not qualify.

**Recommended order:** check the name → buy the domain → decide on the grant → register the business → fix the legal texts → move to Hetzner → switch indexing on.

`PLAN.md` puts the registration about six months away. In Köln it costs €26 ([Stadt Köln](https://www.stadt-koeln.de/service/produkte/00554/index.html)). Moving it forward is the biggest lever on the whole timeline. It also affects tax, health insurance and possibly your job contract, so check those first.

This section is information, not legal advice. IHK Köln advises founders for free.

## 5. What to do

### Now, before the domain and registration

1. **Close or fix the temporary site.** It is public with placeholder legal texts and a contact form. A password solves the legal problem and keeps it out of Google.
2. **Settle the name first (section 11).** There is a serious conflict risk with "RHINO". Buy the domain only after that. `rheino.de` was free on 2026-12-21, about €5–12 a year. A trademark is optional: €290.
3. **Prepare the proof.** A real person with name, photo and background. One page per real project: the problem, what was built, the result. Only true facts.
4. **Write the main pages** (section 6) and 5–8 guides as drafts, so launch day starts with content.
5. **Publish three n8n templates.** This works without a domain. Three approvals give a verified creator badge ([n8n](https://docs.n8n.io/contribute/create-templates)), and it is already in your plan.

### Launch day

1. Put the finished site on the final domain, without a parking page first. Redirect the old Vercel address, or delete it.
2. Switch indexing on. Set up Search Console and Bing Webmaster Tools, and submit the sitemap.
3. Create a Google Business Profile. From home, hide the address and set a service area. The area reaches about two hours' drive at most ([Google](https://support.google.com/business/answer/9157481?hl=en)), and virtual offices are not allowed. You must meet customers in person to qualify.
4. Create the listings: koeln.de, Sortlist, Bing Places, Apple Business, LinkedIn, Gelbe Seiten, Das Örtliche, ProvenExpert, Clutch. Use the same name, address and phone number everywhere.

### Months 1–6

1. **Win 3–5 real customers and ask each for a Google review,** with no reward. Köln software firms in the map results have only 11–20 reviews and AI firms 2–13, so this is reachable. Web designers have 45–129.
2. Publish 2–4 good guides a month in one niche.
3. Get mentioned elsewhere: local press, a founder network, a guest article, a short YouTube video for each guide.
4. Build one small free tool, for example one that explains e-invoice error codes in plain German. Simple validators already exist.

### Months 6–24

1. Strengthen what already ranks between #4 and #15. That is faster than new pages.
2. Add an industry or place page only when a real project backs it.
3. Then go for the harder Germany-wide searches (section 8).

## 6. What the website needs

Checked on the live site on 2026-12-22.

| Gap | Evidence | Effort |
| --- | --- | --- |
| Placeholder legal texts and sample contact details | `/impressum`, `/datenschutz`, `/agb`, `/kontakt` | Medium, needs legal texts |
| Three placeholder testimonials | Home page | Small |
| Claims that may not be true yet: "Alle Preise stehen online", customer sites on Hetzner servers, n8n assistant "im Einsatz" | `scripts/seed/about.ts:40`, `scripts/seed/faq.ts:398`, `src/migrations/data/home-portfolio.ts:18` | Small |
| No named person, no project pages | Whole site | Medium |
| Website page: about 120 words, no price, no FAQ | `/leistungen/websites` | Medium |
| Software page: no price | `/leistungen/software-und-apps` | Medium |
| No guides published | `/ratgeber` is empty | Ongoing |
| Home page title was only "Rheino" (fixed 2026-12-31) | `messages/de.json`, `Meta.title` | Done |
| Old address would stay online as a copy | No redirect exists | Small |

**First pages to write:** software development with a "from" price, website creation with a "from" price, n8n agency, e-invoice interfaces, and one page per project, all written for customers in all of Germany (section 8). The online shop page is already strong.

## 7. What to avoid

- **Dozens of near-identical city pages, mass AI texts or bought links.** All break Google's [spam policies](https://developers.google.com/search/docs/essentials/spam-policies), which now also cover manipulating AI answers. Three to five real place pages are fine.
- **Buying an old domain for its rankings.** This is also against the policies.
- **"Beste Agentur", "führend" or "Top 3" on the site** without lasting proof. That risks a warning letter (Abmahnung).
- **Fake or rewarded reviews.** Both platform rules and competition law forbid them.
- **Cold emails.** They are banned between businesses too ([§7 UWG](https://www.gesetze-im-internet.de/uwg_2004/__7.html)).
- **Paid directory plans or SEO tools in the first months.** Free tools are enough.

## 8. Direction: all of Germany from the start

Decided by the owner on 2026-12-22: the site targets all of Germany from day one, not Köln first.

This fits the approved 15 December spec, which already goes Germany-wide with specific services. What it means in practice:

- **Every main page speaks to customers in all of Germany.** No Köln in page titles, and no Köln or NRW landing pages for now.
- **Specific searches first,** because a new site can win them: "n8n Agentur", e-invoice interfaces (XRechnung/ZUGFeRD), "Softwareentwicklung Festpreis kleine Unternehmen", "Website zum Festpreis".
- **Harder searches later,** once those rank: "Onlineshop erstellen lassen", "Individualsoftware entwickeln lassen", "App entwickeln lassen".
- **AI phone assistants move down.** Funded product companies hold those results.
- **Köln stays only as the address** and as a free Google Business Profile. Google shows nearby firms more often anyway, so customers from NRW still see it.

**What this gives up:** the easiest early wins, such as software searches for smaller towns near Köln. **What stays uncertain:** we only saw results from Köln, and Google may show other firms to someone in Hamburg or Munich.

New compared with the spec: pages for software, websites and shops become part of this work.

## 9. Costs and measuring

**Costs:** €26 registration, about €5–12 a year for the domain, optional €290 trademark, plus the hosting already planned. Listings and measuring tools are free at the basic level. A paid Sortlist membership is reported from €99 a month (not confirmed); skip it at first.

**Measure once a month:**

- Search Console and Bing Webmaster Tools: impressions, clicks and positions for about 25 fixed searches.
- 15 fixed questions to ChatGPT, Google AI Mode and Perplexity, five times each. Note how often Rheino is named.
- Number of real reviews, and of mentions on other sites.

**Checkpoints:**

| After | Expect | If not |
| --- | --- | --- |
| 3 months | Site indexed, own name at #1, first impressions for niche searches | Check indexing. New domains can be held back for months |
| 6 months | 2–3 niche searches in the top 10, one in the top 3, 5+ reviews | More proof and mentions, not more pages |
| 12 months | Several niche searches in the top 3, visible on the map, named by AI for a niche | Narrow the niche |

## 10. How sure this is

- **Checked against the source:** the ranking studies, Google's rules on AI, spam and business profiles, the IHK statements, the Köln fee, the grant deadline, the trademark fee, and the main website gaps.
- **From the research, not re-checked:** review counts, firm ages, listing conditions, the full list of 27 searches, and the remaining website details.
- **Limits:** the Google positions are snapshots from one place, one day and a desktop browser signed in to a Google account. Results moved even within that day. I found no search volumes for the Köln terms and had no backlink data.
- **The theory that new domains are held back** rests on practitioner reports ([Weird Gloop](https://weirdgloop.org/blog/google-jail)). Google denies a fixed "sandbox".
- **Expect movement:** Google has announced a [core update for January 2027](https://www.seroundtable.com/google-preannounces-january-2027-core-update-42786.html).

## 11. Name check: "Rheino"

Searched on 2026-12-22 in [DPMAregister](https://register.dpma.de/DPMAregister/marke/basis) (German, EU and international marks) and the EU office's [eSearch](https://euipo.europa.eu/eSearch/).

**Nobody has registered exactly "Rheino".** But two live EU trademarks for "RHINO", which also apply in Germany, cover the same business:

| Trademark | Owner | Covers, among other things | Valid until |
| --- | --- | --- | --- |
| [RHINO, 009212457](https://euipo.europa.eu/eSearch/#details/trademarks/009212457) | Alianza, LLC (US) | Design and development of software, computer programming, computer consultancy | 30 June 2030 |
| [RHINO, 017369604](https://euipo.europa.eu/eSearch/#details/trademarks/017369604) | Rhino Design (Manchester) Ltd (UK) | Website design, hosting, digital marketing, search engine optimisation, graphic design | 19 October 2027 |

Also live: [RHINOCEROS](https://euipo.europa.eu/eSearch/#details/trademarks/000424929) and RHINO3D for 3D software (TLM, Inc.), and about 30 other marks starting with "Rhino" in class 42.

**Why this is a risk:** "Rheino" and "RHINO" differ by one letter, sound the same when "Rhino" is said the English way, and stand for the same services. Those are the points that count for a likelihood of confusion ([§14 MarkenG](https://www.gesetze-im-internet.de/markeng/__14.html)). An owner could demand that the name is dropped, after the site, domain and reviews are built on it.

**What speaks against it:** "Rheino" points to the Rhine, several RHINO marks already exist side by side, and an owner who has not used a mark for five years can lose rights. Only a trademark lawyer can judge how much that helps.

**It also hurts search:** speech input already turned "Rheino" into "Rhino" once, and Google and AI assistants know "Rhino" as 3D software.

**Recommendation:** choose another name now, or get a lawyer's opinion before spending anything on "Rheino". Changing it is cheap today and expensive after launch.

**Names starting with "Rheino" (18 found):** the closest live ones are "rheinoffensiv" (Düsseldorf, classes 35, 37, 42) and "Rheinova" (cleaning). Neither looks like the main problem.

**Not checked:** other spellings (Reino, Raino, Ryno), class 9 and class 35 on their own, and companies that use a similar name without a trademark. This is information, not legal advice.

## 12. Alternative names

**Status:** the owner prefers Helmaro and decides between Helmaro and Rheino after the holidays (`PLAN.md`, "Company name and domain").

Checked on 2026-12-22: about 150 `.de` domains at DENIC. The strongest free ones went through [TMview](https://www.tmdn.org/tmview/) in "similar names" mode (marks valid in Germany, classes 9, 35 and 42) and a web search. As a control, the same search for "Rheino" returned six RHINO marks.

| Name | `.de` / `.com` | Similar live trademarks | Weak point |
| --- | --- | --- | --- |
| **Pinienwerk** (recommended) | free / free | None found | Longer; needs "Software und KI" next to it |
| **Helmaro** | free / taken (parked page, registered July 2026) | HELIARO (food, retail), Belmaro (classes 9 and 20) | No meaning of its own |
| **Finkenbau** | free / free | FORUM FINKENAU only | Sounds like a construction company |
| **Amselwerk** | free / free | None as a whole word, but AMSEL is registered in class 42 by a multiple sclerosis association | Ask a lawyer about AMSEL |

**Ruled out:** Softlotse (89 live marks with "Lotse" in class 42, and a service called "Software Lotse"), Planomo, Nordalo, Timbaro, Kolumo, Bendaro (a similar mark is registered or filed for each), Salbaro (SALPARO), Kupolo (KUPOO).

**Not checked:** the German company register (Handelsregister), foreign-language meanings and social media handles. A lawyer should confirm the final choice.
