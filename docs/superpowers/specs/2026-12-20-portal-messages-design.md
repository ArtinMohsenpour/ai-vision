# Portal messages — design

Date: 2026-12-20 · Branch: `feature/portal-messages`

## Intent

Rheino writes short project updates to a customer from the Payload admin ("Section 2 is live,
have a look"). Each update reaches the customer twice: as an email, and as a message in a new
"Messages" section of the customer portal, with an unread marker. The portal keeps the dated
history of what was delivered and when.

## Goals

- The admin writes a message to one customer, optionally tied to one of their projects (an order
  or a quote request), and sends it with an explicit action.
- Sending emails the full message to the customer once, in the message's language, with a link
  to it in the portal.
- The portal has a "Messages" menu item with an unread count, a list and a detail page. Opening a
  message marks it read.
- The site navbar's account link shows a small dot while the customer has unread messages.

## Non-goals

- No chat and no replies in the portal. Every message and email says how to reach Rheino: the
  contact form, email (replies to the email arrive at the contact address) or WhatsApp.
- No attachments. Private files never go into `media`; link to the staging or production URL instead.
- No broadcast to many customers, no scheduling, no web push and no realtime updates.

## Decisions made with the owner

- One-way messages, not a chat (2026-12-20).
- Email and portal message are created together by one send (2026-12-20).

## Data: new collection `customer-messages`

Admin group "Shop", next to customers. Fields:

| Field       | Type                                              | Notes                                                                   |
| ----------- | ------------------------------------------------- | ----------------------------------------------------------------------- |
| `customer`  | relationship → customers, required, indexed       | Locked once sent.                                                       |
| `project`   | relationship → orders \| quote-requests, optional | Must belong to the customer. Locked once sent.                          |
| `locale`    | select `de` \| `en`, default `de`                 | Language of the email and the portal link. Locked once sent.            |
| `subject`   | text, required, max 120                           | Locked once sent.                                                       |
| `body`      | textarea, required, max 5000                      | Plain text; blank lines become paragraphs. Locked once sent.            |
| `link`      | group `{ url, label }`, optional                  | `https://` only (http allowed for localhost); label max 60. Locked.     |
| `status`    | select `draft` \| `sent`, default `draft`         | Only draft → sent. Sent never goes back.                                |
| `sentAt`    | date, read-only                                   | Set by the server when sent.                                            |
| `emailedAt` | date, read-only                                   | Set after the email was handed to the mail server.                      |
| `readAt`    | date, read-only                                   | Set the first time the customer opens the message in the portal.       |

`customers` gets a `messages` join field (admin only), so the customer's history shows on their
record. The join is virtual, so it adds no column.

Schema change: one migration for the new table (and its `_rels` for the polymorphic project).

## Access

- `read`: `ownCustomerRecords({ status: { equals: 'sent' } })`. The admin reads everything; a
  verified, not suspended customer with a granted session reads only their own sent messages.
  Drafts never reach a customer.
- `create`, `update`, `delete`: admin only. Customers can't write through the API at all; `readAt`
  is set by the portal page on the server (below).
- Content fields: update allowed only while draft (like `editableWhileDraft` on bills).

## Sending (hooks)

- `beforeValidate`/`beforeChange` on draft → sent:
  - The customer must be verified and not suspended. Otherwise refuse with a clear error. An
    unverified address isn't proven to be theirs, and a suspended customer can't read the portal.
  - A chosen project must belong to the same customer.
  - `sentAt` is set by the server. Stored content of a sent message is kept, whoever writes.
- `afterChange`: when a message is now sent and `emailedAt` is empty, send the email after the
  transaction commits (`deferAfterCommit`), then set `emailedAt` with a system context that skips
  the hooks. Effects:
  - Saving a message for the first time as sent emails once.
  - If the email failed (logged), `emailedAt` stays empty and the status field shows "Send the
    email again" (Payload disables Save on an unchanged document, so saving can't retry). The
    button calls `POST /api/customer-messages/:id/email` (admin only, same-origin check), which
    never sends a message that already has `emailedAt`.
  - Setting `readAt` from the portal uses the system context, so it never triggers an email.
- `status` admin field: like the bill status field, the options shrink to what is allowed and the
  description says what Sent does ("emails the customer and shows it in their account").

## Email

- To the customer's address; `replyTo` is the site contact email (footer global), so a reply
  reaches Rheino.
- Subject: `Rheino – {subject}`.
- Body: greeting with first name, the message paragraphs, the optional link, a button-style link
  "View in your account" (`/account/messages/{id}`, localized), then one line on how to reach
  Rheino (contact form, email, WhatsApp when configured). HTML is escaped; text version included.

## Portal

- Menu item "Nachrichten" / "Messages" between Projects and Orders, with a count badge when
  unread > 0 (`aria-label` names the count).
- `/account/messages`: newest first, each row shows subject, date, project reference and an
  "Unread" status. Empty state explains that updates about projects appear here.
- `/account/messages/[id]`: subject, date, project link (order or request page), paragraphs, the
  optional link (opens in a new tab with `rel="noopener noreferrer"`), and a "Questions?" panel
  with the contact page, email and WhatsApp. The page reads the message as the customer
  (`overrideAccess: false`) and, if `readAt` is empty, sets it on the server with the system context.
- German URLs stay `/account/...`, like the other portal pages (the account isn't in `paths.ts`).

## Navbar notification

`GET /api/customer-session` returns `{ authenticated, unreadMessages }` (the count of the
customer's sent messages with no `readAt`). The navbar shows a small dot on the account link when
the count is above 0. The response is already `private, no-store`, so caching isn't affected.

## Failure scenarios

| Situation                          | Result                                                            |
| ---------------------------------- | ----------------------------------------------------------------- |
| SMTP down when sending             | Message is sent and visible; `emailedAt` empty; send again button. |
| Admin sends to unverified customer | Save refused with "The customer has not confirmed their email."   |
| Admin picks another customer's project | Save refused.                                                 |
| Customer opens a foreign id        | 404 (access returns nothing).                                     |
| Admin deletes a sent message       | It disappears from the portal; the email can't be recalled.       |

## Tests

- Integration (`tests/int/customer-messages.int.spec.ts`): own vs foreign vs visitor reads; drafts
  hidden; customers can't create, update or delete; send sets `sentAt` and `emailedAt` once; sent
  content locked and can't go back to draft; refuse unverified/suspended customer; refuse a
  foreign project; `readAt` update doesn't send again.
- E2E (`tests/e2e/customer-messages.e2e.spec.ts`): the admin sends on a phone; a sent message
  shows in the portal with an unread badge and navbar dot; opening it clears both; a foreign id
  is a 404; a failed email is sent again from the admin, and the endpoint refuses visitors.

## Also to update

- `PLAN.md`: data model and portal pages.
- `messages/de.json`, `messages/en.json`: `CustomerPortal.messages*`, new `Messages` namespace
  (portal pages render on the server; no client namespace is needed).
