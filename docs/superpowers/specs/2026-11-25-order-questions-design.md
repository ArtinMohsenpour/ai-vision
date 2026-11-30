# Order questions — design

Date: 2026-11-25 · Status: implemented

## Why

Customers come with different starting points. A website costs more when we design it from
scratch, and hosting is a monthly cost when we run the server. The order page has to ask about
the customer's situation before they pick extras and maintenance, so the price is right from the
start and the order records what was agreed.

## Goals

- Each service can ask a few questions on its order page, set in the CMS per service.
- An answer can add a one-off price and working days (paid at checkout, like extras) and/or a
  monthly or yearly price (saved on the order and billed after launch, like maintenance).
- Websites ask about design and about domain and hosting.
- The order page reads top to bottom as numbered steps: 1 Your project, 2 Extras, 3 Maintenance,
  with the summary beside them.

Non-goals: free-text answers, answers that show or hide other questions or extras, charging
recurring amounts at checkout (Stripe subscriptions are round 2), changing the "from" prices on
the pricing page.

Anti-goals: a hidden cost. Every price an answer adds is shown on the answer and in the summary
before payment. No answer is preselected, so the customer never pays for something they didn't
pick.

## Approaches considered

- **A: One page with numbered steps (chosen by the user).** All steps visible, the summary
  updates live, an earlier answer changes with one click. Builds on the current order page.
- B: One step at a time with Next/Back and a progress bar. Guided and calm on phones, but more
  clicks, slower to change an answer and more to build.

## Decided

- **Website questions** (examples given by the user):
  - Design: "Simple design" (free) or "Custom design" (one-off price set in the CMS).
  - Domain and hosting: the customer handles it, or we set it up. Setup is free and the domain is
    free in the first year. The server is a recurring cost the customer pays monthly or yearly.
- **Recurring amounts are saved, not charged**, the same as maintenance.

## My calls (tell me if any is wrong)

- **CMS model.** Ordering tab → "Questions" (before "Extras"), only for "Order online" services,
  up to 6 questions. Each question has a title, an optional help line, an "Active" switch and 2–6
  answers. Each answer has a label, an optional one-line description, an optional one-off price,
  extra working days, an optional recurring price and its interval (per month / per year).
- **Hosting monthly and yearly are two answers**, each with its own price, so a yearly discount
  is possible:
  "I'll take care of it" (free) · "Set it up for me, pay hosting monthly" · "Set it up for me,
  pay hosting yearly".
- **Domain renewal from year two is included in the hosting price**, so the customer sees one
  recurring amount. The answer's description says the domain is free in year one.
- **Every active question must be answered.** "Continue to payment" stays clickable; if a
  question is open, it shows a message and moves focus to the first open question. The server
  rejects missing or unknown answers as a changed offer (for example when a question was added
  after the page loaded).
- **Prices on the server only.** Checkout reprices the answers from the published service.
  One-off answers become order lines (part of the subtotal and the deposit); their working days
  add to the delivery time. Recurring answers are listed apart, like maintenance.
- **Order snapshot** keeps each answer: question, answer, one-off price, days, recurring price and
  interval. Shown in the summary, in the admin, on the customer's order page and in both payment
  emails.
- **Selection survives sign-in**: answers go into the URL (`?answers=`) and the browser's saved
  selection, like extras and the maintenance plan.
- **Look.** Step 1 reuses the radio-card style of the maintenance choice. Each step gets a small
  number badge; numbering skips steps a service doesn't have.
- **Sample content** goes into the local database only (no invented prices in the seed):
  - Websites: design (custom design price and days as a sample), domain and hosting (sample
    monthly and yearly prices).
  - Suggested third website question, "Texts and photos": "I'll provide them" (free) or "Write
    the texts for me" (sample price). Easy to delete in the admin if not wanted.
  - Other services get no questions yet; I can suggest some once you've seen the websites page.

## Left to the builder

Exact field names, the migration, translation keys and test cases.
