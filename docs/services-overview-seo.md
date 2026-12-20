# Services overview SEO

The overview targets small businesses comparing websites, software and AI services from a studio in Cologne. Service detail pages handle narrower purchase searches. These priorities come from public search results and competitor pages. Use a Search Console export to check actual impressions and queries after indexing.

| Section | German targets | English targets |
| --- | --- | --- |
| Introduction | Digitale Leistungen für kleine Unternehmen in Köln · Webdesign, Software, KI | Digital services for small businesses in Cologne · web design, software, AI |
| Service cards | Leistungen zum Festpreis · Website erstellen lassen, individuelle Softwareentwicklung, KI-Telefonassistent, n8n, lokale SEO | Fixed-price services · small business website design, custom web apps, AI phone assistants, n8n, local SEO |
| Business examples | Digitale Lösungen für kleine Betriebe · Handwerker-Anfragen, Restaurant-Website, lokale Auffindbarkeit | Digital solutions for small businesses · trades, restaurant websites, local shops, freelancers |
| Scope and care | Festpreis und Lieferzeit · mobile Website, Hosting in Deutschland, Website-Wartung | Fixed pricing and delivery · mobile-friendly websites, German hosting, maintenance plans |
| Process | Ablauf eines Website- oder Softwareprojekts · Umfang, Test, Übergabe | Website and software delivery process · scope, testing, handover |
| FAQ | Kosten und Dauer digitaler Projekte · Paket, individuelles Angebot, bestehende Systeme | Project costs and timelines · package or quote, existing tools, ongoing support |
| Contact | Projekt anfragen Köln · individuelles Angebot für Unternehmen | Request a project quote in Cologne · business project |

## Search and sharing copy

**German title**  
Websites, Software & KI für kleine Unternehmen in Köln | Rheino

**German description**  
Websites, individuelle Software, KI-Assistenten und SEO für kleine Unternehmen. Leistungen und Festpreise vergleichen oder ein Angebot bei Rheino anfragen.

**English title**  
Web Design, Software & AI for Small Businesses in Cologne | Rheino

**English description**  
Compare websites, custom software, AI assistants, automation and SEO for small businesses. See package prices or request a custom quote from Rheino in Cologne.

German uses `/leistungen` and English uses `/en/services`. Each has a self-canonical, reciprocal alternates and a German `x-default`. The sitemap lists both canonical URLs. The SEO tab accepts a custom sharing image. The fallback is a 1200 × 630 crop of Rheino's existing Rhine artwork with localized alt text.

## Structured data

- `Organization` and `WebSite` (with the business details from the Footer) are added sitewide, so every page references the same organization.
- `BreadcrumbList` links Home and the overview.
- `Organization` → `OfferCatalog` → `Offer` → `Service` reflects the selected published service cards. Price specifications use the same published Ordering values as the visible cards. Quote-only offers omit the amount.
- `FAQPage` reflects the visible CMS answers. [Google no longer displays FAQ rich results](https://developers.google.com/search/updates).

## Owner inputs

- [ ] Add an approved project screenshot or original photo with permission to publish.
- [ ] Add a client reference or testimonial with consent and an approved attribution.
- [ ] Add a measured result only with its baseline, date range and source.
- [ ] Document which providers and regions apply to phone, chat and automation deployments before describing where those services process data.
