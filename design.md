# Rheino design system

Rheino is a software and AI studio in Cologne. The website helps small businesses explore services, understand what they include, and either configure an order or start a conversation. The Rhine and Cologne skyline give the marketing pages a recognizable setting. Pricing, order forms, and the account portal use quieter surfaces so the next action and account status are easy to find.

## Foundations

Use the semantic color tokens exposed through Tailwind. The theme follows the visitor’s system setting until they choose light or dark in the navigation.

| Token                | Light     | Dark      | Use                                       |
| -------------------- | --------- | --------- | ----------------------------------------- |
| `background`         | `#FBFAF8` | `#0F1110` | Page canvas                               |
| `foreground`         | `#171A16` | `#ECEEE9` | Headings and body text                    |
| `muted`              | `#5D6259` | `#A2A79E` | Supporting text                           |
| `primary`            | `#2A6A59` | `#7CC4AC` | Main actions, links, and focus outlines   |
| `primary-foreground` | `#FFFFFF` | `#0B1A14` | Text on primary buttons                   |
| `surface`            | `#FFFFFF` | `#171A18` | Cards, forms, and panels                  |
| `border`             | `#E4E2DB` | `#272B28` | Dividers and card outlines                |
| `accent`             | `#E7F0EC` | `#1A2924` | Highlighted sections and selected content |
| `--error-text`       | `#A12C24` | `#E77D70` | Validation and error messages             |

The hero has its own tokens for ink, connector strokes, glass, and the landscape overlay. Use those over the Rhine imagery. [Color tokens](<src/app/(frontend)/globals.css>)

- **Typography.** Use the system sans-serif stack for page headings, body text, and controls. The hero wordmark and service titles use italic Didot with Bodoni MT and Georgia fallbacks. The homepage eyebrow uses spaced, uppercase monospace. CMS rich text has a maximum width of `70ch`.
- **Layout.** Standard pages use a centered `max-w-6xl` container with 16 px gutters, increasing to 24 px at the small breakpoint. Home and service heroes run edge to edge, with body content returning to the standard container. CMS sections stack on phones and expand to two columns at the medium breakpoint or three at the large breakpoint.
- **Surfaces.** Use plain sections for the normal reading flow, bordered surfaces for grouped content, and accent sections for emphasis. Cards use rounded corners and thin borders. Shared marketing buttons are pill-shaped, with a filled primary style and a bordered secondary style.
- **Imagery and icons.** Use the Rheino skyline mark for the brand. The hero landscape has separate wide and phone crops. Use the CMS media library for page photography and the existing site icons for service or feature cards. Decorative artwork and connector graphics are hidden from assistive technology.

## Page patterns

| Area                 | Visual and interaction pattern                                                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Navigation           | The sticky bar is clear over a hero or landscape band at the top of the page. It becomes frosted on scroll. The compact layout puts navigation and account actions in a menu.                                                                          |
| Home                 | The Rheino wordmark sits at the center of the animated Rhine scene. Published services appear as linked glass pills. Curved lines, dots, and moving light trails connect each pill to the wordmark. Below the hero: "Why Rheino" (tinted panel, title beside the cards on wide screens, four highlight cards: speed, fixed prices, security, small businesses, each with a proof badge), "Four steps to your solution" (an open numbered flow on a faint dot grid, no cards: large outlined italic numbers, a title and one short line per step, centered under one full-width line that fades out at both ends; the line sweeps across and each step lights up and its number fills as the line reaches it, all static with reduced motion), testimonials (tinted panel), "Who we build for" (a highlighted list without cards: one large row per business, from cafés to mid-sized companies, with one line of what we build; hovering sweeps a sage light across the row and the whole row links to its service), the deep olive contact call to action, then "Selected work": case studies with the screenshot in a browser frame beside category, status badge, our role, explanation, highlights and technology tags, alternating sides on wide screens. Frames tilt up and text rises as they scroll in (scroll-driven, skipped with reduced motion); clicking a screenshot opens it in full in a modal dialog. |
| Service detail       | Centred heading over the faint Rhine still (like other marketing pages): breadcrumb, service title as H1 in the italic display face, a short sage rule, summary and primary action, then the highlights as illustrated cards (two per row on phones, three or four on large screens). Key points and the optional image follow, then the CMS sections. The animated service map is only on Home. Live price facts (price first, as a chip) sit between the summary and the buttons. Key points ("At a glance") show only when there are no highlights. Phones and tablets get a sticky order bar once the heading's buttons scroll away. Section order for new services: who it is for, advantages (outcomes, not the highlight labels), process, package and price, FAQ, contact. Below the heading the page is card-free except for the package: key facts as large sage values between thin lines, "who it is for" and the advantages as open columns (the advantage's tag as a small sage proof label above its title), use cases as the highlighted list and the process as the numbered flow (side by side up to five steps; longer processes as one wide row per step). |
| Products             | The overview lists products one below the other: an available one as a wide card with the upper part of its phone screenshot, its name, one main sentence and two actions; one in preparation as a quieter, tinted row with a small state label. The product page opens with text on the left (breadcrumb, audience, name in the italic display face, main sentence, summary, actions, one honest line about price and demo) and the screenshot in a plain phone frame on the right, below the text on phones. Packages stand before the questions as equal cards: name, large price, one line, included points, one button; only a recommended one is tinted. Free months get the one filled sage box of the page, above the packages and again at the top of the order page, plus an outlined pill below the actions at the top. The page ends with the deep olive call to action. The order page shows the packages as radio cards on the left and a summary on the right that says what is paid today and what later. |
| Marketing and legal  | Services overview, pricing, about, how we work, FAQ, and contact use a faint Rhine band behind a standard heading. Legal pages use the standard heading on a plain canvas. The services overview keeps cards only for the priced service packages; the rest is card-free: a highlighted list of starting points (one row per business), open columns for what you know before we start, and the numbered flow from brief to handover. Prefer these open layouts over new card grids.                                                                             |
| Pricing and ordering | The pricing page leads with the live package (one service: a wide featured card with price, delivery time, deposit, included points and extras with prices), then maintenance and custom-project cards, a row of guarantees, how pricing works, advantages, a with/without maintenance comparison table and the pricing FAQ. Cards show packages and direct visitors to the appropriate next action. The configurator pairs package options with a sticky preview and order summary on desktop. A bottom action bar keeps the total and next action visible on phones.              |
| Customer account     | Use clear page titles, labeled form controls, and explicit payment and order statuses. Keep account, order, and security actions in the existing portal patterns.                                                                                      |

## Content and interaction

- German uses unprefixed URLs. English uses `/en`. Allow room for long translations in headings, controls, and navigation. Use the existing locale-aware links for internal destinations.
- Edit service highlights under **Service pages → Heading → Highlights**. Each service can have up to eight cards, each with an optional landscape illustration from the Media library and a label of up to 40 characters. Translate labels separately in German and English. Both languages share the illustrations and row order.
- Keep labels specific to the service and grounded in the offer. Short labels such as “Fast to load” or “Built for phones” fit the hero and leave the details to the sections below.
- Keep keyboard focus visible. Use links for navigation and buttons for actions. Pair color with text for errors, selection, and order states.
- Animated heroes include a pause control. With reduced motion enabled, the connections stay visible and still. Keep the title and feature labels readable without motion and check both themes at desktop and phone widths.

## Implementation references

- [Shared marketing buttons](src/components/site/cms-link.tsx), [section layout and content](src/components/site/sections.tsx), and [theme switch](src/components/site/theme.tsx)
- [Home hero](src/components/site/hero.tsx), [service hero](src/components/site/service-hero.tsx), and [hero styles](src/components/site/hero.module.css)
- [Order configurator](src/components/shop/order-configurator.tsx) and [account portal styles](src/components/account/portal.module.css)
- [CMS editing guide](docs/cms.md) and [shop guide](docs/shop.md)
