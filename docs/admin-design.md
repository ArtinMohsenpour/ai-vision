# Admin design language

The Payload admin (`/admin`) follows one small design language, so every screen looks and reads
the same way. It is implemented in CSS only, in `src/app/(payload)/admin-design.scss` (loaded by
`custom.scss`). It restyles Payload's own components, so their behavior stays as it is: sidebar
collapse, keyboard use, light and dark theme, and the phone layout.

## Colors

Six colors, each with one job. Every color has a light-theme and a dark-theme value; tints
(backgrounds, hover, focus rings) are mixed from the same color, never added as new colors.
Neutrals (text, borders, surfaces) come from Payload's theme grays (`--theme-elevation-*`).

| Token         | Group             | Also means                     |
| ------------- | ----------------- | ------------------------------ |
| `--rh-sage`   | Website           | Done, published, paid          |
| `--rh-blue`   | Guides & media    | Information                    |
| `--rh-amber`  | Customers         | Needs attention, waiting       |
| `--rh-violet` | Sales & billing   | –                              |
| `--rh-slate`  | Settings          | Neutral, draft, inactive       |
| `--rh-red`    | –                 | Errors and destructive actions |

Each screen sets `--rh-accent` to its group's color. Components use `--rh-accent`, never a
group color directly, so one rule colors the whole screen. The dashboard and screens outside a
group use slate.

## Groups (sidebar order)

| Group           | Items, top to bottom                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| Website         | Home, Services overview, Service pages, Products overview, Product pages, Packages & pricing, How we work, About us, FAQ, Contact |
| Guides & media  | Guides overview, Ratgeber (guides), Authors, Media library                                                 |
| Customers       | Customers, Customer messages, Quote requests, Contact enquiries                                            |
| Sales & billing | Orders, Bills, Invoices, Discount codes, Product subscriptions, Free-month codes, Maintenance plans, Maintenance subscriptions, Shop settings       |
| Settings        | Navigation, Footer, Legal notice, Privacy policy, Terms and conditions, Admin users, Security log, Off switches |

Group names live in `ADMIN_GROUPS` (`src/lib/cms.ts`). The item order and each group's color and
icon live in the maps at the top of `admin-design.scss`. A new collection or global needs a group
in its config and a line in the order map.

## Elements

- **Sidebar:** each group has a colored icon chip and a small uppercase label. Items are quiet
  text; hover tints them with the group color; the open item has a tinted background, a 3px rail
  in the group color and semibold text.
- **Page header:** a small uppercase eyebrow with the group name in the accent color, then the
  title (semibold). Descriptions are muted and at most about 80 characters wide.
- **Buttons:** the main action (Save, Publish, Create New) uses the accent color. Secondary
  actions stay neutral. Destructive actions use red.
- **Tables:** one bordered card with rounded corners; a muted uppercase header row; plain rows
  with hairline dividers (no stripes); hover tints the row; the first column's link uses the
  accent color; numbers use tabular figures.
- **Fields:** semibold labels, muted descriptions, inputs with 8px radius; focus shows the accent
  border and a soft accent ring. Groups of fields (collapsibles, array rows, the document
  sidebar) are cards on a slightly raised surface. The active tab is underlined in the accent.
- **Related lists on a record** (join fields, for example a customer's orders): each list is its own
  card with a 4px colored edge, a tinted header with an icon, and a compact empty state. The color
  says what the list holds, so neighbours stand apart: requests and messages amber, money owed
  (orders, bills) violet, recurring (maintenance) blue, archive (invoices) slate. Map in
  `$related-lists` in `admin-design.scss`.
- **Sign-in block** (customers, admin users): a card titled "Sign-in & security" above the tabs.
- **Login** (`src/components/admin/login-form.tsx`, styles in `admin-login.scss`): one step at a time
  (password, then code, or the setup with QR code and recovery codes); errors in red below the
  fields.
- **Live preview** (Home and service pages): the eye button beside Save turns the accent tint when
  the preview is open; the toolbar above the page is a quiet raised strip (semibold breakpoint and
  zoom menus, size inputs like fields, accent focus ring). A chosen device size (Phone 390×844,
  Tablet 768×1024, Desktop 1440×900) shows the page as a rounded card on a raised surface. On a
  phone Payload shows the preview in place of the form. Inside the preview, the page itself shows
  a thin "Preview – not published" bar in the website's own colors.
- **Dashboard:** sections follow the sidebar groups and order; each card has a left edge in its
  group color.
- **Statistics page** (`src/components/admin/statistics-view.tsx`, styles in
  `admin-statistics.scss`): number cards with a label, a large value and a muted note; a 4px amber
  edge marks open work. One violet column chart for money, with the same numbers in the table
  below it.
- **Motion:** color and background changes take 150 ms; nothing moves on its own.
- **Type scale:** page title 1.75rem/650, section title 1rem/650, labels 0.8125rem/600, body
  0.875rem, table header 0.72rem uppercase.
