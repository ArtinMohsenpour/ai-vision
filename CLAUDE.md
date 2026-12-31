# Rheino — project instructions

The company name is Rheino.

## Start here

- `PLAN.md` is the build plan: requirements, stack, Payload model, access rules, order and payment flow, roadmap. Follow it, and update it when a decision changes.
- Before changing Payload configuration, collections, fields, hooks, access control, queries or endpoints, read `.claude/skills/payload/SKILL.md` and the relevant file in `.claude/skills/payload/reference/`.
- Next.js 16 differs from older versions (for example, `middleware.ts` is now `proxy.ts`). Check `node_modules/next/dist/docs/` before using a Next.js API you are unsure about.

## Versions

- Node 26.13.1 (LTS), pinned via `.node-version` and `devEngines` in `package.json`. pnpm downloads it for project scripts.
- pnpm 12. Keep its default supply-chain checks (minimum release age, build-script approval in `pnpm-workspace.yaml`). Don't bypass them.
- `payload` and every `@payloadcms/*` package stay on exactly the same version, with a Next.js version inside Payload's supported range. Pin exact versions, no `^` or `~`. Use stable releases only, never beta or canary.
- "Latest" means the newest stable versions that work together, not each package bumped on its own.

## Architecture rules

- Two separate login collections:
  - `users` is the admin only, and the only collection allowed into `/admin` (`admin.user`).
  - `customers` holds website accounts. Customers log in on website pages, never in the admin.
- Access helpers live in `src/access/`. Private collections deny by default.
- Admin-only fields (`stripeCustomerId`, `suspended`, `adminNotes`) use field-level access.
- The Local API bypasses access control by default. When acting for a user, pass `user` and `overrideAccess: false`.
- Prices come only from Payload, read on the server. Store money as integer cents. Orders keep a price snapshot.
- Stripe:
  - Use hosted Checkout and the Customer Portal; never build a custom checkout or billing screens.
  - Webhooks are signature-checked and processed only once.
  - The redirect back from Stripe never marks anything paid.
- Content is localized (`de` default, `en`, German fallback). German URLs have no prefix (`/ueber-uns`), English URLs start with `/en`; build links with next-intl's `Link` or `localizedPath()` (`src/i18n/routing.ts`). UI strings live in `messages/de.json` and `messages/en.json`. Client components get only the message namespaces that `ClientMessages` (`src/i18n/client-messages.tsx`) passes where they are rendered (the layout passes `Chat`); a client component that uses another namespace needs it added there, or its text shows as `Namespace.key`.
- German public paths are translated from internal paths by `src/i18n/paths.ts`. Add new German segments there, not in the proxy.
- Media is stored on local disk (server volume). Never store private files in `media`. PNG and JPEG uploads are converted to WebP (only WebP is stored); SVG is kept. Render images with `ResponsiveImage`/`MediaImage` (`src/components/site/media-image.tsx`), which use the generated WebP sizes.
- Public pages are cached (ISR + one `website` cache tag). New collections or globals that the website reads need the `revalidate` hooks from `src/hooks/revalidate.ts`.
- The website has one dark theme (dark olive, cream text, sage accents; no theme switch). Use only the color tokens from `src/app/(frontend)/globals.css` (`bg-background`, `bg-tint`, `bg-surface`, `bg-chip`, `text-muted`, `border-border`, `shadow-card`, ...), never fixed colors. Layers step up from page → section panel → card.
- GraphQL is turned off.
- Security rules, admin two-factor login and production settings: `docs/security.md`. A new private collection goes into `tests/int/api-isolation.int.spec.ts` and, with every new sensitive action, into `tests/int/permission-matrix.int.spec.ts`; a new outside service (script, image, API called from the browser) needs an entry in `src/lib/security-headers.ts`.

## Database and generated files

- Schema push is off. After a schema change:
  1. `pnpm payload migrate:create <name>`
  2. Review the migration.
  3. `pnpm payload migrate`
  4. `pnpm generate:types`
- Never edit an applied migration.
- `src/payload-types.ts` and `src/app/(payload)/admin/importMap.js` are generated; don't hand-edit them. Run `pnpm generate:importmap` after adding admin components.
- `.env` holds local secrets and is git-ignored. Never print or commit its values.

## Commands

```bash
pnpm db:up          # start local PostgreSQL 18 (docker compose, port 5437)
pnpm dev            # http://localhost:3000 (website: German at /, English at /en; admin /admin)
pnpm typecheck
pnpm lint
pnpm test:int       # access-control tests (needs the database)
pnpm test:e2e       # Playwright (needs `pnpm exec playwright install chromium` once)
pnpm build
```

Before finishing a change, run typecheck, lint, the relevant tests and, for cross-cutting changes, the build. Test access rules with both allowed and denied cases.

## Product context

The site is for a small software and AI studio. Customers are businesses only (freelancers, small companies, shops, restaurants, and mid-sized companies for websites and software; §14 BGB). Keep running costs low: one Hetzner VPS, no background workers, no external storage. Payments go live only after the business registration, so Stripe stays in test mode until then.
