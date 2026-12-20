# Live preview in the CMS — plan

Date: 2026-12-20 · Status: built on `feature/live-preview` (see "As built" at the end)

## Goal

While editing, see the page next to the form and watch it update a moment after each change
(not on every keystroke). Only for the pages that change most: **Home** and the **Service pages**.
The public website stays as fast and cheap as it is now.

## Scope

| In                                                  | Out (for now)                                                   |
| --------------------------------------------------- | --------------------------------------------------------------- |
| Home (`home` global), both languages                | Other page globals, Ratgeber guides, Navigation, Footer         |
| Service pages (`services` collection), both languages | Customers, orders, bills and everything else without a page    |

Adding a page later is two lines of config (below), so Pricing, Footer or guides can follow.

## How it works

Payload's own live preview shows the real site in an iframe beside the form. The site renders on the
server, so the preview does not push every keystroke into the page. Instead:

1. The form **autosaves a draft** a couple of seconds after the last change (`autosave`, 2000 ms
   interval).
2. The preview page contains Payload's `RefreshRouteOnSave`, which re-renders the page from the
   saved draft when an autosave or save finishes.

Result: the preview updates a few seconds after you stop typing. No client-side page rebuild.

## Parts

1. **Config** (`src/lib/preview.ts` plus two entries in the page config)
   - `livePreview.url` builds the preview address from the document: Home → `/preview/home?locale=…`,
     service → `/preview/services/<slug>?locale=…`. German has no prefix, English has `/en`
     (use `localizedPath()`).
   - `livePreview.breakpoints`: Phone 390×844, Tablet 768×1024, Desktop (full width).
   - Enabled in `admin.livePreview` of the `home` global and the `services` collection only.
   - `versions.drafts.autosave: { interval: 2000 }` on those two only.
2. **Preview routes** under `src/app/(frontend)/[locale]/…` (or `/preview/…`), `dynamic = 'force-dynamic'`,
   `robots: noindex, nofollow`.
   - They render the **same page components** as the public pages (`WebsitePageView`, the service page
     body), fed by a draft loader instead of the cached loaders.
   - Home and the service page body are refactored once so the public route and the preview route
     share one component and cannot drift apart.
3. **Draft loaders** in `src/lib/website/load-draft.ts`: `findGlobal` / `find` with `draft: true`,
   `user` set, `overrideAccess: false`, **not cached** (no `unstable_cache`, no tag).
4. **Admin component:** `<RefreshRouteOnSave />` (client) mounted in the preview route.

## Risks and how the plan avoids them

| Risk | Prevention |
| ---- | ---------- |
| **Unpublished content leaks** | The preview route calls `payload.auth({ headers })` and returns 404 unless the user is from `users` (admin). Drafts are read with that user and `overrideAccess: false`. The existing `protectGlobalDrafts` / `protectCollectionDrafts` hooks stay. No token in the URL, no `draftMode` cookie that a visitor could obtain. Test: a visitor and a customer get 404 on the preview URL and the published version on the normal URL. |
| **Draft content reaches the public cache** | Draft loaders never use `unstable_cache` and the preview routes are `force-dynamic`. The public loaders and the `website` cache tag are untouched. Test: edit a draft, load the public page, see the published text. |
| **Site gets slower or costs more** | Nothing changes for visitors. The only cost is one extra render per autosave, for the single admin who is editing. No new service, worker or storage. |
| **Autosave floods versions** | Payload overwrites the last autosave instead of adding a version per save; only a manual **Save Draft** or **Publish** creates a version. Keep `CMS_VERSION_LIMIT` (25). Check once that 20 autosaves leave one version. |
| **Preview is indexed or linked** | `noindex`, not in the sitemap, not in `llms.txt`, blocked in `robots.txt`. |
| **Iframe blocked** | Payload and the site are on one origin, so no `frame-ancestors` change is needed. Verify no `X-Frame-Options` is sent on `/preview/*`. |
| **Wrong language** | The preview address carries the locale the editor has selected; test German and English. |
| **Phone editing** | A side-by-side preview does not fit a phone. Payload shows it as a separate **Live Preview** tab on narrow screens; check it is usable and the form still scrolls sideways-free. |
| **Heavy hero slows the form** | The iframe is created only when the editor opens Live Preview (Payload default), not on every edit page. |

## Steps

1. Refactor: Home and service page body into components shared by the public and preview routes.
   No visible change; existing e2e tests stay green.
2. Draft loaders and preview routes with the admin-only check.
3. Config: `livePreview` + `autosave` on `home` and `services`; `RefreshRouteOnSave`.
4. Admin styling for the preview toolbar to match `docs/admin-design.md` (accent color, no new colors).
5. Tests and docs: update `PLAN.md` and `docs/admin-design.md`.

## Tests

- **Integration:** the preview route helper returns "not allowed" for no user and for a customer, and
  "allowed" for an admin; draft loaders return the draft while public loaders return the published doc.
- **E2E:** an admin edits the Home heading in the form, the preview iframe shows the new text within
  about 10 seconds, and a signed-out request to the public page still shows the old text; the same for a
  service page in English; a visitor opening the preview URL gets 404; no horizontal scroll on a phone.
- Existing suites (frontend, service page, guides) stay green.

## Not doing

- Per-keystroke updates (would mean rebuilding pages as client components).
- Preview for customer, order or billing records.
- A shareable preview link for non-admins (a leak risk; add later only with expiring signed links).

## Open points for the build

- Whether an admin sees a draft banner in the preview ("Preview — not published"); I suggest yes, a thin
  bar only inside the preview route.
- If autosave feels too chatty on a slow connection, raise the interval to 3000 ms.

## As built

- **Preview addresses use the id, not the slug:** `/preview/services/<id>` (and `/en/...`), so a draft
  with a new or changed slug still previews. Home is `/preview/home`.
- **Files:** config `src/lib/preview.ts`; draft reads and the admin check `src/lib/website/load-draft.ts`;
  routes `src/app/(frontend)/[locale]/preview/home` and `.../preview/services/[id]`; shared bodies
  `WebsitePageContent` (`src/components/site/website-page.tsx`) and `ServicePageView`
  (`src/components/site/service-page.tsx`); banner and refresh `preview-shell.tsx`, `preview-refresh.tsx`
  (`@payloadcms/live-preview-react`, same pinned version as Payload).
- **Autosave** `{ interval: 2000, showSaveDraftButton: true }`: "Save draft" stays for a deliberate
  version. Migration `20261220_114033_live_preview_autosave` adds the `autosave` column to `_home_v`
  and `_services_v`.
- **Admin check:** Payload reads its cookie only on same-site requests (`Sec-Fetch-Site`), so a page
  on another site can neither frame nor link into a preview with the admin's session.
- **Draft banner:** built as suggested (thin bar inside the preview route only).
- **Cache:** autosaves never expire the website cache, except the first draft over a published
  page, which expires it once, exactly as a manual "Save draft" always has (`affectsPublicContent`
  in `src/hooks/revalidate.ts`). Visitors still get the published page.
- **Tests:** `tests/int/live-preview.int.spec.ts` (admin-only access incl. cookie from another site,
  draft vs public reads, 20 autosaves → one version for a service and for Home, config scope) and
  `tests/e2e/live-preview.e2e.spec.ts` (visitor 404, Home and English service edit → preview,
  public page unchanged, phone width). Home tests never change the editor's data: the integration
  test runs in a rolled-back transaction and the browser test restores Home's version tables
  (`tests/helpers/home-versions.ts`). Note: Payload's Local API `updateGlobal` ignores `autosave`;
  the admin's REST call (and `updateOperationGlobal`) honour it.
