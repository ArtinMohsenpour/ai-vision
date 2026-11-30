# Block styles: layered cards — design

Date: 2026-11-25 · Status: implemented (dark-only)

> Update: the user dropped the light theme. The site is dark-only; the light values below no longer
> apply and the tokens live as single values in `globals.css`. The checklist item was not built.

## Why

The page blocks look flat. A "Surface" section and the cards inside it share the same `bg-surface`
colour, so cards melt into their section. Rheino sells to small businesses; the blocks should look
calm, tidy and trustworthy, in the new Taxful sage palette (light and dark).

## Goals

- Every nesting level is visibly one step apart: page → section → card.
- One consistent look for all content items (cards, steps, facts, FAQ, service cards, package/price).
- A strong, deep-olive call-to-action section.
- Works in light and dark theme and at phone width.

Non-goals: new page content, hero changes, admin layout changes, new fonts.

Anti-goals: loud colours or effects that compete with the hero photo; fixed colours in components
(everything goes through the tokens in `globals.css`).

## Approaches considered

- **A: Layered cards (chosen).** Tinted section with a faint dot grid, white cards with a soft
  shadow and a sage icon chip, deep olive call to action. Warm and calm, closest to Taxful.
- B: Editorial. No boxes, top rules and sage numbers. Clean but bare with Rheino's short texts.
- C: Bold bands. Deep olive band with glass cards. Most contrast, but fights the hero and is hard
  to keep calm in dark mode.

Mockup: `.superpowers/brainstorm` session (block-directions.html), option A.

## Design

**Tokens** (added to `src/app/(frontend)/globals.css`, light / dark):

| Token | Use | Light | Dark |
|---|---|---|---|
| `--tint` | tinted section | `#efe8dd` | `#232820` |
| `--chip` | icon chip, step number | `#e4e8da` | `#36402c` |
| `--ink-band` | deep olive section | `#2f3a27` | `#2c3525` |
| `--dots` | dot-grid pattern | sage 13 % | sage 10 % |
| `--shadow-card` | card shadow | soft olive shadow | darker shadow |

In dark mode cards sit on `--surface` (`#272c23`), one step lighter than the tinted section, so the
layering still reads without relying on shadow.

**Section backgrounds** (the existing `tone` select; sections are JSON, so no migration):

- `plain` — page background, no panel (unchanged).
- `surface` — relabelled "Tinted panel": `--tint` panel with border and a faint dot grid fading
  from the top-left corner.
- `accent` — stays "Soft accent" (`--accent` panel), no pattern.
- **new `strong`** — "Deep olive": `--ink-band` panel with cream text and two faint rings in the
  corner. It re-maps the colour tokens locally (`--foreground`, `--muted`, `--primary`,
  `--surface`, `--border`, ...) so every content item and button inside adapts automatically.

**Content items** (`src/components/site/sections.tsx`, `service-cards.tsx`, `offer.tsx`):

- Cards: `bg-surface`, border, `--shadow-card`, rounded-2xl (one step smaller than the section's
  radius); icon in a 44 px `--chip` square; numbered cards use the same chip.
- Service cards: same card style, hover lifts the border to sage.
- Steps: number in a `--chip` circle; connecting line in sage.
- Facts: separate small cards instead of one hairline grid; value in sage.
- FAQ: card with dividers; `+` in a sage chip.
- Package and price: same card + shadow.
- Section heading: eyebrow in sage (unchanged), slightly larger title.

**Content change:** the home page "Lassen Sie uns über Ihr Vorhaben sprechen" section is switched
to the new "Deep olive" background in the local database (German and English), so the result is
visible. On the server, editors pick it in the admin.

## Left to the builder

Exact spacing, radius and shadow values; ring decoration size; whether the dot grid also shows on
`accent`. Check every page that uses blocks (home, services, pricing, about, how we work, FAQ,
contact) in both themes and at 375 px.

## Not included (open)

The row of checkmarks under the cards in the mockup ("DSGVO-konform", ...) would be a new content
item ("Checklist"). Not part of this change unless requested.
