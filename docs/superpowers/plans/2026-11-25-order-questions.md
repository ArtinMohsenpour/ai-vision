# Order Questions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each service's order page asks a few CMS-defined questions first (step 1), whose answers can add a one-off price and days (charged at checkout) or a monthly/yearly price (saved, billed after launch), followed by numbered Extras and Maintenance steps.

**Architecture:** Questions live in the service's `ordering` group next to the extras. `orderingConfig()` reads them into `OrderingConfig.questions`; `quoteOrder()` prices the chosen answers (one-off answers become quote lines, recurring answers are listed apart); checkout reprices them on the server and stores every answer in the order snapshot. The order page renders them as radio cards above the extras and keeps them in `?answers=` and the browser's saved selection.

**Tech Stack:** Next.js 16, Payload 3.93 (Postgres, migrations), next-intl, Tailwind v4 tokens, Vitest (int), Playwright (e2e).

**Spec:** `docs/superpowers/specs/2026-11-25-order-questions-design.md`

## Global Constraints

- Prices come only from Payload, read on the server, as integer cents. The browser sends only IDs.
- Stripe charges only one-off amounts. Recurring answers and maintenance are saved, not charged.
- Schema change: `pnpm payload migrate:create order_questions`, review, `pnpm payload migrate`, `pnpm generate:types`. Never hand-edit `src/payload-types.ts`; never edit an applied migration.
- UI strings in `messages/de.json` and `messages/en.json`; color tokens only; usable at 375 px width (website and admin).
- No invented prices in `scripts/seed/*`. Sample questions and prices go into the local database only.
- No answer is preselected; every active question must be answered before checkout.
- Never commit: the user commits (project rule). Each task ends with typecheck + its tests instead.

## Review Focus

1. The owner removes an answer or adds a question while a customer has the page open → checkout returns `offerChanged`, the page refreshes, stale answers from the URL or browser storage are dropped. (Tasks 2, 3, 4)
2. A tampered `?answers=` or form value (unknown IDs, two answers to one question, junk, 500 pairs) → ignored in the browser, rejected or trimmed on the server, never priced. (Task 2)
3. A service without questions → no step 1; steps read "1 Extras, 2 Maintenance"; checkout works with no answers. (Tasks 3, 4)
4. Answer IDs must never leak into the extras list (`extras=` in URLs, cancel path, form) even though quote lines now carry answer IDs. (Tasks 3, 4)
5. An answer with both a one-off and a recurring price → the one-off part is in the total and the Stripe lines, the recurring part only in the "after launch" box. (Tasks 2, 3)

---

### Task 1: Questions in the CMS, the order snapshot and the ordering config

**Files:**
- Modify: `src/fields/ordering.ts` (new `questions` array, placed between `maintenanceFields()` and `extras`)
- Modify: `src/collections/Orders.ts` (snapshot `answers` array after `deliveryDays`)
- Modify: `src/lib/shop/types.ts`, `src/lib/shop/config.ts`
- Create: `src/migrations/<timestamp>_order_questions.ts` (generated)
- Test: `tests/int/shop-pricing.int.spec.ts` (config reader cases)

**Interfaces:**
- Produces (in `types.ts`):
  ```ts
  export type RecurringPrice = { amount: number; interval: 'month' | 'year' }
  export type AnswerConfig = { id: string; label: string; price: number; days: number; recurring: RecurringPrice | null }
  export type QuestionConfig = { id: string; question: string; active: boolean; answers: AnswerConfig[] }
  /** Question ID → answer ID. */
  export type Answers = Record<string, string>
  // OrderingConfig gains: questions: QuestionConfig[]   (OFF and quote mode: [])
  ```
- CMS fields (`ordering.questions`, `showWhenOrdering`, `maxRows: 6`, RowLabel from `question`): `question` (text, localized, required, max 120) and `active` (checkbox, default true) in a row; `help` (text, localized, max 200); `answers` array (`minRows: 2`, `maxRows: 6`, RowLabel from `label`) with `label` (text, localized, required, max 80), `description` (text, localized, max 200), a row of `price` (`moneyField`, "One-off price (net)", not required, "Empty = no extra cost") and `days` (`daysField`, "Extra working days", not required), and a row of `recurringPrice` (`moneyField`, "Recurring price (net)", not required, "For example hosting. Saved on the order and billed after launch, not charged at checkout.") and `recurringInterval` (select `month` "per month" / `year` "per year", default `month`).
- Snapshot `answers` array: `questionId`, `question`, `answerId`, `answer` (text), `price`, `days`, `recurringPrice` (number), `recurringInterval` (select month/year). Admin description: "Answers at order time. Recurring prices are billed after launch."
- `orderingConfig()` maps rows with an `id` and a `question`; answers need an `id` and `label`; `price` = `cents(price) ?? 0`, `days` = `days ?? 0`, `recurring` = `cents(recurringPrice)` ? `{ amount, interval: recurringInterval === 'year' ? 'year' : 'month' }` : `null`.

- [ ] **Step 1: Write the failing config test** in `shop-pricing.int.spec.ts`:
  ```ts
  it('reads questions with one-off and recurring answer prices', () => {
    const config = orderingConfig({ ordering: { mode: 'order', baseName: 'Site', basePrice: 100, baseDays: 1,
      questions: [{ id: 'q1', question: 'Hosting?', active: true, answers: [
        { id: 'a1', label: 'Myself' },
        { id: 'a2', label: 'Monthly', price: 5000, days: 2, recurringPrice: 1500, recurringInterval: 'month' },
        { id: 'a3', label: 'Yearly', recurringPrice: 15000, recurringInterval: 'year' } ] }] } } as never)
    expect(config.questions[0].answers).toEqual([
      { id: 'a1', label: 'Myself', price: 0, days: 0, recurring: null },
      { id: 'a2', label: 'Monthly', price: 5000, days: 2, recurring: { amount: 1500, interval: 'month' } },
      { id: 'a3', label: 'Yearly', price: 0, days: 0, recurring: { amount: 15000, interval: 'year' } },
    ])
    expect(orderingConfig({ ordering: { mode: 'quote' } } as never).questions).toEqual([])
  })
  ```
  Add `questions: []` to the test file's shared `config` fixture.
- [ ] **Step 2:** `pnpm vitest run tests/int/shop-pricing.int.spec.ts` → FAIL (`questions` undefined / type error).
- [ ] **Step 3:** Add the fields, snapshot fields, types and config reader as above. Read `.claude/skills/payload/SKILL.md` and `reference/FIELDS.md` first.
- [ ] **Step 4:** `pnpm payload migrate:create order_questions` → review (only new tables and enum types for `services_ordering_questions*`, `_services_v_version_ordering_questions*`, `orders_snapshot_answers`, `_orders_v_version_snapshot_answers`, plus their locale tables; no drops) → `pnpm payload migrate` → `pnpm generate:types`.
- [ ] **Step 5:** `pnpm typecheck` and the test from Step 2 → PASS. Open `/admin` → Services → Websites → Ordering at 375 px: questions and nested answers are editable.

### Task 2: Pricing answers

**Files:**
- Modify: `src/lib/shop/pricing.ts`, `src/lib/shop/types.ts`
- Test: `tests/int/shop-pricing.int.spec.ts`

**Interfaces:**
- Consumes: Task 1 types.
- Produces:
  ```ts
  export type ChosenAnswer = { questionId: string; question: string; answerId: string; label: string; price: number; days: number; recurring: RecurringPrice | null }
  // QuoteLine.kind: 'base' | 'answer' | 'extra'   (answer lines: id = answerId, title = answer label)
  // OrderQuote gains: answers: ChosenAnswer[]   (every chosen answer, in question order, free ones too)
  export const MAX_QUESTIONS = 6
  export function parseAnswers(value: unknown): Answers          // "q:a,q:a"; IDs match EXTRA_ID; first answer per question wins; at most MAX_QUESTIONS pairs
  export function answersParam(answers: Answers): string        // inverse of parseAnswers, '' for none
  export function unansweredQuestions(config: OrderingConfig, answers: Answers): string[]  // IDs of active questions without an answer, in config order
  export function quoteOrder(config: OrderingConfig, extraIds: readonly string[], vatRate: VatRate, answers: Answers = {}): OrderQuote
  ```
- `quoteOrder` throws `OfferChangedError` when an answer names an unknown or inactive question, or an answer that question does not have. It does **not** throw for unanswered questions (the browser quotes partial selections; checkout checks `unansweredQuestions`). Lines: base, then answers with `price > 0` (question order), then extras. `deliveryDays` = base + extras + days of **all** chosen answers. Recurring amounts never enter `subtotal`, `vat` or `total`.

- [ ] **Step 1: Write the failing tests** (fixture: question `design` with `simple` (free) and `custom` (90000, 5 days); question `hosting` with `self` (free), `monthly` (recurring 1500/month), `yearly` (recurring 15000/year); question `old` inactive with answer `x`):
  ```ts
  it('adds one-off answers after the base, before extras, and counts all answer days', () => {
    const q = quoteOrder(withQuestions, ['cms'], 0, { design: 'custom', hosting: 'monthly' })
    expect(q.lines.map((l) => [l.kind, l.id])).toEqual([['base', null], ['answer', 'custom'], ['extra', 'cms']])
    expect(q.subtotal).toBe(config.basePrice + 90000 + cmsPrice)
    expect(q.answers.map((a) => a.answerId)).toEqual(['custom', 'monthly'])
    expect(q.answers[1].recurring).toEqual({ amount: 1500, interval: 'month' })
  })
  it('keeps recurring prices out of the total and the Stripe lines', () => {
    const q = quoteOrder(withQuestions, [], 19, { design: 'simple', hosting: 'yearly' })
    expect(q.total).toBe(config.basePrice + vatFor(config.basePrice, 19))
    expect(chargeFor(q, 'full', names).lines.map((l) => l.name)).toEqual([config.baseName, 'VAT'])
  })
  it('lists unanswered active questions only', () => {
    expect(unansweredQuestions(withQuestions, { design: 'simple' })).toEqual(['hosting'])
    expect(unansweredQuestions(withQuestions, { design: 'simple', hosting: 'self' })).toEqual([])
  })
  it('rejects unknown questions, unknown answers and inactive questions', () => {
    for (const answers of [{ nope: 'simple' }, { design: 'nope' }, { old: 'x' }])
      expect(() => quoteOrder(withQuestions, [], 0, answers)).toThrow(OfferChangedError)
  })
  it('parses answers defensively and round-trips them', () => {
    expect(parseAnswers('design:custom, hosting:monthly,design:simple,bad,x:y:z,a b:c')).toEqual({ design: 'custom', hosting: 'monthly' })
    expect(Object.keys(parseAnswers(Array.from({ length: 50 }, (_, i) => `q${i}:a`).join(',')))).toHaveLength(MAX_QUESTIONS)
    expect(parseAnswers(answersParam({ design: 'custom', hosting: 'self' }))).toEqual({ design: 'custom', hosting: 'self' })
    expect(parseAnswers(null)).toEqual({})
  })
  ```
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement in `pricing.ts`.
- [ ] **Step 4:** `pnpm vitest run tests/int/shop-pricing.int.spec.ts` → PASS; `pnpm typecheck` (fix `kind === 'extra'` filters at existing callers: checkout cancel path and `extrasParam` in the configurator).

### Task 3: Checkout, selection paths and saved selection

**Files:**
- Modify: `src/lib/shop/checkout.ts`, `src/lib/shop/actions.ts`, `src/lib/pages.ts`, `src/lib/shop/saved-selection.ts`
- Test: `tests/int/shop-checkout.int.spec.ts`, `tests/int/saved-selection.int.spec.ts`

**Interfaces:**
- Consumes: `parseAnswers`, `answersParam`, `unansweredQuestions`, `quoteOrder(..., answers)`, `OrderQuote.answers`.
- Produces:
  - `CheckoutInput` (`kind: 'new'`) gains `answers?: Answers` (default `{}`).
  - `orderSelectionPath(slug, extraIds, maintenance = 'none', answers: Answers = {})` adds `answers=` when not empty.
  - `saveSelection(slug, extraIds, now?, maintenance?, answers: Answers = {})`; `readSavedAnswers(slug: string, now = Date.now()): Answers` (`{}` when missing or stale). `Saved.answers?: string` (the `answersParam` form).
  - `startCheckout` reads `form.get('answers')` with `parseAnswers`.
- Checkout: inside the existing `try`, after `quoteOrder`, `if (unansweredQuestions(config, answers).length) throw new OfferChangedError('Questions unanswered')`. Snapshot `answers` from `quote.answers` (`recurringPrice: a.recurring?.amount ?? null`, `recurringInterval: a.recurring?.interval ?? null`). `extras` snapshot and cancel-path extras use only `kind === 'extra'` lines. Cancel path passes the answers.

- [ ] **Step 1: Write the failing tests.** Give the checkout test service the `design`/`hosting` questions from Task 2 (IDs are generated by Payload: read them back from the created service). Then:
  ```ts
  it('saves every answer on the order and charges only one-off answers', ...)
  // answers { design: custom, hosting: yearly } → snapshot.answers has 2 rows with question/answer texts,
  // custom price 90000 and days 5, yearly recurringPrice 15000 + interval 'year';
  // the Stripe session lines include 'Custom design' and no hosting line; total = (base + custom + extras) × 1.19;
  // snapshot.extras holds only extra IDs; cancelUrl contains `answers=`.
  it('reports a changed offer when a question is unanswered or an answer no longer exists', ...)
  // { design: custom } only → { error: 'offerChanged' }, no order created;
  // { design: custom, hosting: 'removed-id' } → offerChanged.
  ```
  Update the existing `start()` helper to pass complete default answers so older tests keep passing.
  In `saved-selection.int.spec.ts`: `saveSelection('websites', [], Date.now(), 'none', { design: 'custom' })` → `readSavedAnswers('websites')` equals `{ design: 'custom' }`; other slug → `{}`; stale (31 days) → `{}`.
- [ ] **Step 2:** Run both files → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `pnpm vitest run tests/int/shop-checkout.int.spec.ts tests/int/saved-selection.int.spec.ts` → PASS; `pnpm typecheck`.

### Task 4: Numbered steps and the questions on the order page

**Files:**
- Modify: `src/lib/shop/order-page.ts`, `src/components/shop/order-configurator.tsx`, `src/components/shop/maintenance-choice.tsx`, `messages/de.json`, `messages/en.json`
- Create: `src/components/shop/order-questions.tsx`, `src/components/shop/step-heading.tsx`
- Test: `tests/e2e/shop.e2e.spec.ts`, `tests/helpers/shop.ts`

**Interfaces:**
- Consumes: Task 2 and 3 functions.
- Produces:
  - `OrderPageQuestion = { id; question; help; answers: { id; label; description; price; days; recurring: RecurringPrice | null }[] }`; `OrderPageData.questions: OrderPageQuestion[]` (active questions only); `displayConfig` maps them back (`active: true`).
  - `StepHeading({ step, id, title }: { step: number; id: string; title: string })`: a small numbered badge (`bg-chip text-primary`) plus the section title; `step-heading.tsx`.
  - `OrderQuestions({ questions, answers, onChange, euros, step, missing }: { questions: OrderPageQuestion[]; answers: Answers; onChange: (questionId: string, answerId: string) => void; euros: (cents: number) => string; step: number; missing: string[] })`: one `fieldset[data-question]` per question (legend = question, help below), native radios `name="question-<id>"`, cards styled like `MaintenanceChoice`. Price text per answer: one-off `+€900`, recurring `€15 / month` or `€150 / year`, both joined with " · ", otherwise "No extra cost". Extra days shown as in extras. A question listed in `missing` gets a `border-[var(--error-text)]` outline and an inline note.
  - `MaintenanceChoice` gains `step: number` and renders `StepHeading`.
- Configurator: `answers` state from `?answers=` (validated against `data.questions`: unknown pairs dropped) or `readSavedAnswers`; URL and saved selection updated on change; `quoteOrder(config, selected, vatRate, answers)`; `extrasParam` from `kind === 'extra'` lines only; return path and hidden input `answers` carry `answersParam(answers)`. Steps are numbered in order questions → extras → maintenance, skipping missing ones. The summary lists answer lines like extras; one "After launch, not charged now" box lists recurring answers (`label` + price per month/year) and the maintenance plan (keep `data-maintenance-summary` on the maintenance row). On submit with `unansweredQuestions(...)` not empty: `preventDefault`, set `missing`, show `role="alert"` text `answerQuestionsFirst`, focus the first radio of the first missing question.
- Messages (`Shop`): `stepProject` "Your project" / "Ihr Projekt"; `stepProjectIntro`; `answerFree` "No extra cost" / "Ohne Aufpreis"; `answerOneOff` "+{price}"; `perYear` "{price} / year" / "{price} / Jahr"; `answerQuestionsFirst` "Please answer the questions in step 1 first." / "Bitte beantworten Sie zuerst die Fragen in Schritt 1."; `questionMissing` "Please choose an answer." / "Bitte wählen Sie eine Antwort."; `afterLaunch` "After launch, not charged now" / "Nach dem Start, wird jetzt nicht berechnet".

- [ ] **Step 1: Write the failing e2e test** `asks the project questions first and blocks payment until they are answered`: service from `websiteOrdering()` plus a helper `projectQuestions()` (design + hosting as in Task 2, with real labels). Signed-in customer (existing helper). Assert:
  - step badges read 1 "Your project", 2 "Extras", 3 maintenance title;
  - clicking "Continue to payment" (terms ticked) shows the alert and focuses the first design radio; no navigation;
  - choosing "Custom design" adds `+ Custom design €900` to the summary and the total; choosing "pay hosting yearly" shows `€150 / year` in the after-launch box and leaves the total unchanged;
  - the URL has `answers=`; after `page.reload()` both radios are still checked;
  - a service without questions shows "1 Extras" (reuse an existing test's service: add one `expect`).
- [ ] **Step 2:** `pnpm test:e2e tests/e2e/shop.e2e.spec.ts` → the new test FAILS.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the shop e2e file → all PASS; `pnpm typecheck && pnpm lint`.

### Task 5: Answers on the account page and in emails, docs, sample content

**Files:**
- Modify: `src/components/account/portal-order.tsx`, `src/lib/shop/email.ts`, `messages/*.json` (`CustomerPortal`), `docs/shop.md`, `docs/cms.md`, `PLAN.md`
- Test: `tests/int/shop-checkout.int.spec.ts` or the existing email test file if one covers `sendPaymentEmails`

**Interfaces:**
- Consumes: snapshot `answers` (Task 1/3).
- Produces:
  - Account order page: one-off answers as `+ <answer>` lines between base and extras; a "Your answers" list (`question: answer`) below the items; recurring answers inside the existing after-launch box (`[data-order-recurring]`), `€15 / month` / `€150 / year`. Messages `CustomerPortal.answers` "Your answers" / "Ihre Angaben", `perYear`, `afterLaunch`.
  - Emails: `lineItems` includes one-off answers after the base; new `answersLines(order, locale): string[]` ("Design: Custom design"; recurring as "Hosting yearly: €150 / year, billed after launch, not part of this order.") used in the customer and owner payment emails.

- [ ] **Step 1: Write the failing test**: the payment email for an order whose snapshot has the two answers contains `Custom design`, `€900` and `€150 / year` (use the existing email test setup; if none exists, add `tests/int/shop-email.int.spec.ts` that stubs `payload.sendEmail` and calls `sendPaymentEmails`).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement page, emails and messages. **Step 4:** Run → PASS.
- [ ] **Step 5:** Docs: `docs/shop.md` (questions, how answers are priced and billed), `docs/cms.md` (where to edit questions), `PLAN.md` (snapshot includes answers).
- [ ] **Step 6: Sample content, local DB only** (scratchpad script via the Local API, `locale: 'de'` then `'en'`, keeping row IDs): Websites gets
  - "Design" / "Design": "Simple design" (free) · "Custom design" (90000, 5 days);
  - "Domain and hosting" / "Domain und Hosting", help "Set-up is free, and so is the domain in the first year.": "I'll take care of it" (free) · "Set it up for me, pay hosting monthly" (recurring 1500 / month) · "Set it up for me, pay hosting yearly" (recurring 15000 / year);
  - "Texts and photos" / "Texte und Fotos": "I'll provide them" (free) · "Write the texts for me" (40000, 3 days).

### Task 6: Full verification

- [ ] `pnpm typecheck && pnpm lint` → no errors.
- [ ] `pnpm test:int` → all pass. `pnpm test:e2e` → all pass.
- [ ] `pnpm build` → succeeds.
- [ ] Browser: `/en/services/websites/order` and `/services/websites/order` at desktop and 375 px: steps numbered, prices correct, alert on missing answers, after-launch box; account order page after a test checkout shows the answers. Screenshot for the user.
- [ ] No commit; tell the user the migration name to run on deploy.
