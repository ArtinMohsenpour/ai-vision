// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const stripe = vi.hoisted(() => ({ current: null as unknown }))
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag: vi.fn(), revalidatePath: vi.fn() }))
vi.mock('@/lib/shop/stripe', async (original) => ({
  ...(await original<typeof import('@/lib/shop/stripe')>()),
  stripeClient: () => stripe.current,
}))

import { createCheckout } from '@/lib/shop/checkout'
import { reconcileMaintenance } from '@/lib/shop/maintenance-reconcile'
import { changeProductPackage, orderProductSubscription } from '@/lib/shop/product-checkout'
import { productOffer } from '@/lib/shop/product-packages'
import { productStatus } from '@/lib/shop/product-status'
import { markProductReady } from '@/lib/shop/product-trial'
import { addMonths, trialDays } from '@/lib/shop/trial'
import { loadBusinessStatistics } from '@/lib/statistics/business'
import { productsJsonLd } from '@/lib/website/structured-data'
import config from '@/payload.config'
import type { Customer, Product, ProductSubscription, ShopSetting, User } from '@/payload-types'
import { fakeStripeBilling } from '../helpers/fake-stripe-billing'
import { stripeWebhook } from '../helpers/stripe-events'

let payload: Payload
let admin: User
let product: Product
let second: Product
let previous: ShopSetting
const stamp = randomUUID().slice(0, 8)
const hook = stripeWebhook(stamp)
const owner = `product-owner-${stamp}@example.test`
const system = { overrideAccess: true, context: { maintenanceSystem: true } } as const
let fake = fakeStripeBilling(stamp)
let people = 0

const day = (value: string | number | Date | null | undefined) =>
  value ? new Date(value).toISOString().slice(0, 10) : null
const ofName = (name: string, from = product) =>
  from.ordering!.packages!.find((entry) => entry.name === name)!

async function person(label = 'customer') {
  return payload.create({
    collection: 'customers',
    disableVerificationEmail: true,
    data: {
      email: `product-${label}-${++people}-${stamp}@example.test`,
      password: `Product orders password ${stamp}!`,
      firstName: 'Test',
      lastName: 'Optik',
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
  })
}

const order = (customer: Customer, changes: Partial<Parameters<typeof orderProductSubscription>[1]> = {}) =>
  orderProductSubscription(
    { payload, stripe: { client: fake.client, gateway: fake.gateway } },
    {
      customer,
      locale: 'de',
      origin: 'http://localhost:3000',
      slug: product.slug,
      packageId: ofName('Bis 20').id!,
      price: 1000,
      trialMonths: 1,
      termsAccepted: true,
      ...changes,
    },
  )

const records = async (customer: Customer) =>
  (
    await payload.find({
      collection: 'product-subscriptions',
      where: { customer: { equals: customer.id } },
      sort: 'id',
      depth: 0,
    })
  ).docs

/** Orders and pays; Stripe's event arrives at the webhook. */
async function subscribed(customer: Customer, changes: Parameters<typeof order>[1] = {}) {
  expect(await order(customer, changes)).toHaveProperty('url')
  const record = (await records(customer)).at(-1)!
  const sessionId = record.maintenanceBilling!.sessionId!
  const subscription = fake.complete(sessionId)
  const event = {
    id: hook.nextId('evt_test'),
    object: 'event',
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        id: sessionId,
        object: 'checkout.session',
        status: 'complete',
        subscription: subscription.id,
        metadata: fake.sessions.find(({ id }) => id === sessionId)!.input.metadata,
      },
    },
  }
  expect((await hook.deliver(event)).status).toBe(200)
  return { record: (await records(customer)).at(-1)!, subscription, event }
}

const notice = (subscription: object, type = 'customer.subscription.trial_will_end') =>
  hook.deliver({
    id: hook.nextId('evt_test'),
    object: 'event',
    type,
    livemode: false,
    data: { object: structuredClone(subscription) },
  })

const code = (data: Partial<{ code: string; months: number; usage: 'single' | 'unlimited'; product: number; active: boolean; startsAt: string; endsAt: string }> = {}) =>
  payload.create({
    collection: 'trial-codes',
    data: {
      code: `T${randomUUID().slice(0, 8)}`,
      months: 3,
      usage: 'single',
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 86_400_000).toISOString(),
      note: stamp,
      ...data,
    },
  })

describe('product packages and subscriptions', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    await hook.setUp()
    previous = await payload.findGlobal({ slug: 'shop-settings' })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { orderingEnabled: true, vatRate: '0', orderNotificationEmail: owner },
    })
    admin = await payload.create({
      collection: 'users',
      data: { email: `product-admin-${stamp}@example.test`, password: `Admin password ${stamp}!`, firstName: 'Test', lastName: 'Admin' },
    })
    const create = (slug: string, ordering: Product['ordering']) =>
      payload.create({
        collection: 'products',
        locale: 'de',
        data: { slug: `${slug}-${stamp}`, title: 'Testprodukt', summary: 'Für den Test.', sortOrder: 950, state: 'available', ordering, _status: 'published' },
      })
    product = await create('abo', {
      mode: 'order',
      trialMonths: 1,
      needsSetup: true,
      nextSteps: 'Schicken Sie uns Fotos.',
      packages: [
        { name: 'Bis 20', billing: 'monthly', price: 1000 },
        { name: 'Bis 100', billing: 'monthly', price: 2000 },
        { name: 'Alt', billing: 'monthly', price: 500, active: false },
        { name: 'Einmalig', billing: 'once', price: 9900, days: 5 },
      ],
    })
    second = await create('sofort', {
      mode: 'order',
      trialMonths: 0,
      packages: [{ name: 'Monat', billing: 'monthly', price: 700 }],
    })
  })
  beforeEach(() => {
    fake = fakeStripeBilling(`${stamp}${Math.random().toString(36).slice(2, 6)}`)
    stripe.current = fake.client
  })
  afterAll(async () => {
    const mine = { email: { like: `-${stamp}@example.test` } }
    const { docs } = await payload.find({ collection: 'customers', where: mine, pagination: false, depth: 0, joins: false })
    const ids = docs.map(({ id }) => id)
    // As if every subscription had ended long ago.
    const { docs: subs } = await payload.find({ collection: 'product-subscriptions', where: { customer: { in: ids } }, pagination: false, depth: 0 })
    for (const { id } of subs)
      await payload.update({ collection: 'product-subscriptions', id, data: { maintenanceBilling: { status: 'expired', subscriptionId: null } }, ...system })
    await payload.delete({ collection: 'product-subscriptions', where: { customer: { in: ids } } })
    await payload.delete({ collection: 'orders', where: { customer: { in: ids } }, context: { shopSystem: true } })
    await payload.delete({ collection: 'customers', where: mine })
    await payload.delete({ collection: 'trial-codes', where: { note: { equals: stamp } } })
    await payload.delete({ collection: 'discount-codes', where: { note: { equals: stamp } } })
    await payload.delete({ collection: 'products', where: { slug: { like: `-${stamp}` } } })
    await payload.delete({ collection: 'users', where: mine })
    await payload.delete({ collection: 'stripe-events', where: { eventId: { like: `evt_test_${stamp}` } } })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: {
        orderingEnabled: previous.orderingEnabled,
        vatRate: previous.vatRate,
        orderNotificationEmail: previous.orderNotificationEmail,
      },
    })
    await hook.tearDown()
  })

  describe('free months', () => {
    it('ends on the same day, or on the last day of a shorter month', () => {
      const add = (start: string, months: number) => day(addMonths(new Date(`${start}T10:00:00Z`), months))
      expect(add('2027-01-02', 1)).toBe('2027-02-02')
      expect(add('2027-01-31', 1)).toBe('2027-02-28')
      expect(add('2028-01-31', 1)).toBe('2028-02-29')
      expect(add('2027-11-30', 3)).toBe('2028-02-29')
      expect(trialDays(new Date('2027-01-02T10:00:00Z'), 1)).toBe(31)
      expect(trialDays(new Date('2027-01-02T10:00:00Z'), 3)).toBe(90)
    })
  })

  describe('what is offered', () => {
    const settings = { vatRate: 0 as const, priceNote: '', orderingEnabled: true }
    it('shows active packages only, and none for a product on request or in preparation', () => {
      expect(productOffer(product, settings)?.packages.map(({ name }) => name)).toEqual(['Bis 20', 'Bis 100', 'Einmalig'])
      expect(productOffer({ ...product, state: 'preparing' }, settings)).toBeNull()
      expect(productOffer({ ...product, ordering: { ...product.ordering, mode: 'off' } }, settings)).toBeNull()
      expect(productOffer({ ...product, ordering: { ...product.ordering!, packages: [] } }, settings)).toBeNull()
    })
    it('names no free months for one-off prices', () => {
      const once = { ...product.ordering!, packages: [ofName('Einmalig')] }
      expect(productOffer({ ...product, ordering: once }, settings)).toMatchObject({ trialMonths: 0, needsSetup: false })
    })
    it('gives search engines the prices', () => {
      const [, software] = productsJsonLd('de', [], product, settings)['@graph'] as Record<string, unknown>[]
      expect(software.offers).toMatchObject([{ name: 'Bis 20', price: 10, priceCurrency: 'EUR' }, { price: 20 }, { price: 99 }])
    })
    it('refuses an ordering tab without packages and impossible free months', async () => {
      const base = { slug: `bad-${stamp}`, title: 'X', summary: 'X', sortOrder: 1, state: 'available' as const, _status: 'published' as const }
      await expect(payload.create({ collection: 'products', data: { ...base, ordering: { mode: 'order', packages: [] } } })).rejects.toThrow()
      await expect(
        payload.create({ collection: 'products', data: { ...base, ordering: { mode: 'order', trialMonths: 13, packages: [{ name: 'A', billing: 'monthly', price: 100 }] } } }),
      ).rejects.toThrow()
    })
  })

  describe('ordering', () => {
    it('opens Stripe with the monthly price and the free month, and saves what was agreed', async () => {
      const customer = await person()
      const result = await order(customer)
      expect(result).toEqual({ url: fake.sessions[0].url })
      const { input } = fake.sessions[0]
      expect(input.mode).toBe('subscription')
      expect(input.line_items![0].price_data).toMatchObject({ currency: 'eur', unit_amount: 1000, recurring: { interval: 'month' }, product_data: { name: 'Testprodukt · Bis 20' } })
      expect(input.subscription_data!.trial_period_days).toBe(trialDays(new Date(), 1))
      expect(input.subscription_data).not.toHaveProperty('billing_cycle_anchor_config')
      expect(input.payment_method_collection).toBe('always')
      expect(input.cancel_url).toContain(`/produkte/${product.slug}/order?package=`)
      const [record] = await records(customer)
      expect(record).toMatchObject({ title: 'Testprodukt', packageName: 'Bis 20', monthlyNet: 1000, vatRate: 0, trialMonths: 1, needsSetup: true })
      expect(record.termsAcceptedAt).toBeTruthy()
      expect(productStatus(record)).toBe('checkout')
    })

    it.each([
      ['without the terms', { termsAccepted: false }, 'termsRequired'],
      ['at another price', { price: 1 }, 'offerChanged'],
      ['with more free months than offered', { trialMonths: 12 }, 'offerChanged'],
      ['a package that does not exist', { packageId: 'nope' }, 'offerChanged'],
      ['a product that does not exist', { slug: 'nope' }, 'offerChanged'],
      ['with an unknown code', { code: 'NOPE-123' }, 'codeInvalid'],
    ] as const)('refuses %s', async (_, changes, error) => {
      const customer = await person()
      expect(await order(customer, changes)).toEqual({ error })
      expect(fake.sessions).toHaveLength(0)
      expect(await records(customer)).toHaveLength(0)
    })

    it('refuses switched-off packages, one-off packages as a subscription, and a closed shop', async () => {
      const customer = await person()
      expect(await order(customer, { packageId: ofName('Alt').id!, price: 500 })).toEqual({ error: 'offerChanged' })
      expect(await order(customer, { packageId: ofName('Einmalig').id!, price: 9900 })).toEqual({ error: 'offerChanged' })
      await payload.updateGlobal({ slug: 'shop-settings', data: { orderingEnabled: false } })
      expect(await order(customer)).toEqual({ error: 'orderingClosed' })
      await payload.updateGlobal({ slug: 'shop-settings', data: { orderingEnabled: true } })
    })

    it('charges VAT on top when the shop does', async () => {
      await payload.updateGlobal({ slug: 'shop-settings', data: { vatRate: '19' } })
      const customer = await person()
      expect(await order(customer)).toEqual({ error: 'offerChanged' })
      expect(await order(customer, { price: 1190 })).toHaveProperty('url')
      expect(fake.sessions[0].input.subscription_data!.default_tax_rates).toEqual(['txr_test'])
      await payload.updateGlobal({ slug: 'shop-settings', data: { vatRate: '0' } })
    })

    it('leaves nothing behind when Stripe fails', async () => {
      const customer = await person()
      vi.spyOn(fake.client.checkout.sessions, 'create').mockRejectedValueOnce(new Error('Stripe is down'))
      await expect(order(customer)).rejects.toThrow('Stripe is down')
      expect(await records(customer)).toHaveLength(0)
      expect(await order(customer)).toHaveProperty('url')
    })

    it('opens one payment page for two clicks at once, and the same one again later', async () => {
      const customer = await person()
      const [a, b] = await Promise.all([order(customer), order(customer)])
      expect(a).toEqual(b)
      expect(await order(customer)).toEqual(a)
      expect(fake.sessions).toHaveLength(1)
      expect(await records(customer)).toHaveLength(1)
    })

    it('closes the earlier payment page when the customer chooses another package', async () => {
      const customer = await person()
      await order(customer)
      await order(customer, { packageId: ofName('Bis 100').id!, price: 2000 })
      expect(fake.sessions.map(({ status }) => status)).toEqual(['expired', 'open'])
      expect((await records(customer)).map((record) => productStatus(record))).toEqual(['expired', 'checkout'])
    })

    it('notices that the earlier page was paid in the meantime', async () => {
      const customer = await person()
      await order(customer)
      fake.complete(fake.sessions[0].id)
      expect(await order(customer, { packageId: ofName('Bis 100').id!, price: 2000 })).toEqual({ error: 'alreadySubscribed' })
      expect(fake.sessions).toHaveLength(1)
      expect((await records(customer))[0].maintenanceBilling?.status).toBe('trialing')
    })

    it('starts one subscription per customer, and the free month only once', async () => {
      const customer = await person()
      const { record, subscription } = await subscribed(customer)
      expect(await order(customer)).toEqual({ error: 'alreadySubscribed' })
      // Ended: they may come back, but pay from the first day, also with a code.
      subscription.status = 'canceled'
      await notice(subscription, 'customer.subscription.deleted')
      expect(productStatus((await records(customer))[0])).toBe('canceled')
      expect(await order(customer)).toEqual({ error: 'trialUsed' })
      const three = await code()
      expect(await order(customer, { code: three.code, trialMonths: 3 })).toEqual({ error: 'trialUsed' })
      expect(await order(customer, { trialMonths: 0 })).toHaveProperty('url')
      expect(fake.sessions.at(-1)!.input.subscription_data).not.toHaveProperty('trial_period_days')
      // Nothing free this time, but it still has to be set up and stands on the owner's list.
      expect((await records(customer)).at(-1)).toMatchObject({ needsSetup: true, trialMonths: 0 })
      // Paid, but Stripe's message is still on its way: the account opens, and nothing is paid twice.
      fake.complete(fake.sessions.at(-1)!.id)
      const pages = fake.sessions.length
      expect(await order(customer, { trialMonths: 0 })).toMatchObject({ url: expect.stringContaining('/account/products?maintenance=return') })
      expect(productStatus((await records(customer)).at(-1)!)).toBe('setup')
      expect(await order(customer, { trialMonths: 0 })).toEqual({ error: 'alreadySubscribed' })
      expect(fake.sessions).toHaveLength(pages)
      expect(record.id).not.toBe((await records(customer)).at(-1)!.id)
    })

    it('orders a product without free months, which is paid at once', async () => {
      const customer = await person()
      const { record } = await subscribed(customer, { slug: second.slug, packageId: ofName('Monat', second).id!, price: 700, trialMonths: 0 })
      expect(record.maintenanceBilling?.status).toBe('active')
      expect(productStatus(record)).toBe('active')
    })
  })

  describe('free-month codes', () => {
    it('gives three months, in capitals or not, and counts as used', async () => {
      const three = await code()
      const customer = await person()
      await subscribed(customer, { code: ` ${three.code.toLowerCase()} `, trialMonths: 3 })
      expect(fake.sessions[0].input.subscription_data!.trial_period_days).toBe(trialDays(new Date(), 3))
      expect(await order(await person(), { code: three.code, trialMonths: 3 })).toEqual({ error: 'codeUsed' })
      await expect(payload.delete({ collection: 'trial-codes', id: three.id })).rejects.toThrow()
    })
    it('lets the customer try again with their own unfinished order', async () => {
      const three = await code()
      const customer = await person()
      expect(await order(customer, { code: three.code, trialMonths: 3 })).toHaveProperty('url')
      expect(await order(customer, { code: three.code, trialMonths: 3, packageId: ofName('Bis 100').id!, price: 2000 })).toHaveProperty('url')
    })
    it('never gives two customers a code for one, even at the same moment', async () => {
      const three = await code()
      const [a, b] = [await person(), await person()]
      const results = await Promise.all([a, b].map((customer) => order(customer, { code: three.code, trialMonths: 3 })))
      expect(results.filter((result) => 'url' in result)).toHaveLength(1)
      expect(results).toContainEqual({ error: 'codeUsed' })
    })
    it('works for many customers when it may', async () => {
      const many = await code({ usage: 'unlimited' })
      for (let i = 0; i < 2; i++)
        expect(await order(await person(), { code: many.code, trialMonths: 3 })).toHaveProperty('url')
    })
    it('never shortens the usual free month', async () => {
      const long = await payload.update({ collection: 'products', id: second.id, data: { ordering: { ...second.ordering, trialMonths: 2 }, _status: 'published' } })
      const one = await code({ months: 1 })
      const entry = { slug: long.slug, packageId: ofName('Monat', long).id!, price: 700, code: one.code }
      expect(await order(await person(), { ...entry, trialMonths: 2 })).toHaveProperty('url')
      await payload.update({ collection: 'products', id: second.id, data: { ordering: { ...second.ordering, trialMonths: 0 }, _status: 'published' } })
    })
    it('refuses codes that are off, early, over or for another product', async () => {
      const past = new Date(Date.now() - 5 * 86_400_000).toISOString()
      const future = new Date(Date.now() + 5 * 86_400_000).toISOString()
      for (const [data, error] of [
        [{ active: false }, 'codeInvalid'],
        [{ product: second.id }, 'codeInvalid'],
        [{ startsAt: future, endsAt: future }, 'codeNotStarted'],
        [{ startsAt: past, endsAt: past }, 'codeExpired'],
      ] as const)
        expect(await order(await person(), { code: (await code(data)).code, trialMonths: 3 })).toEqual({ error })
    })
  })

  describe('after the order', () => {
    it('confirms once by email, whatever Stripe repeats', async () => {
      const customer = await person()
      const { record, event, subscription } = await subscribed(customer)
      expect(productStatus(record)).toBe('setup')
      expect((await hook.deliver(event)).status).toBe(200)
      await notice(subscription, 'customer.subscription.updated')
      const mails = await hook.mails(customer.email)
      expect(mails.map(({ subject }) => subject)).toEqual(['Rheino – Ihre Bestellung: Testprodukt'])
      expect(mails[0].text).toMatch(/10\s€ pro Monat/)
      expect(mails[0].text).toContain('sobald wir alles für Sie eingerichtet haben')
      expect(mails[0].text).toContain('Schicken Sie uns Fotos.')
      const toOwner = (await hook.mails(owner)).filter(({ text }) => text?.includes(customer.email))
      expect(toOwner).toHaveLength(1)
      expect(toOwner[0].text).toContain(`/admin/collections/product-subscriptions/${record.id}`)
    })

    it('recovers when the event never arrives', async () => {
      const customer = await person()
      await order(customer)
      fake.complete(fake.sessions[0].id)
      const [record] = await records(customer)
      expect(await reconcileMaintenance(payload, { kind: 'product', id: record.id }, customer.id)).toBe(true)
      expect((await records(customer))[0].maintenanceBilling?.status).toBe('trialing')
      // Nobody else can trigger it.
      expect(await reconcileMaintenance(payload, { kind: 'product', id: record.id }, customer.id + 1)).toBeFalsy()
    })

    it('ignores an event whose attempt does not belong to the record', async () => {
      const customer = await person()
      const { subscription } = await subscribed(customer)
      const before = (await records(customer))[0].maintenanceBilling
      await notice({ ...subscription, id: 'sub_other', status: 'canceled' }, 'customer.subscription.deleted')
      expect((await records(customer))[0].maintenanceBilling).toEqual(before)
    })

    it('starts the free month again when the owner presses Ready, once', async () => {
      const customer = await person()
      const { record, subscription } = await subscribed(customer)
      const now = new Date(Date.now() + 10 * 86_400_000)
      expect(await markProductReady(payload, fake.client, record.id, now)).toEqual({ ok: true })
      expect(day(subscription.trial_end! * 1000)).toBe(day(addMonths(now, 1)))
      const [ready] = await records(customer)
      expect(productStatus(ready)).toBe('trialing')
      expect(day(ready.maintenanceBilling?.renewsAt)).toBe(day(addMonths(now, 1)))
      expect(await markProductReady(payload, fake.client, record.id, new Date(Date.now() + 40 * 86_400_000))).toEqual({ ok: true })
      expect(fake.updates).toHaveLength(1)
      expect((await hook.mails(customer.email)).filter(({ subject }) => subject.includes('startklar'))).toHaveLength(1)
    })

    it('cannot make an unpaid or ended order ready', async () => {
      const customer = await person()
      await order(customer)
      expect(await markProductReady(payload, fake.client, (await records(customer))[0].id)).toEqual({ ok: false, problem: 'notOrdered' })
      const other = await person()
      const { record, subscription } = await subscribed(other)
      subscription.status = 'canceled'
      expect(await markProductReady(payload, fake.client, record.id)).toEqual({ ok: false, problem: 'ended' })
    })

    it('extends the free month by itself while nothing works yet', async () => {
      const customer = await person()
      const { subscription } = await subscribed(customer)
      const end = (subscription.trial_end = fake.seconds(3))
      await notice(subscription)
      expect(day(subscription.trial_end! * 1000)).toBe(day(addMonths(new Date(end * 1000), 1)))
      expect(day((await records(customer))[0].maintenanceBilling?.renewsAt)).toBe(day(subscription.trial_end! * 1000))
      expect((await hook.mails(owner)).filter(({ subject, text }) => subject.includes('Still to be set up') && text?.includes(customer.email))).toHaveLength(1)
      expect((await hook.mails(customer.email)).some(({ subject }) => subject.includes('endet'))).toBe(false)
    })

    it('reminds the customer once before the first payment, and not after a cancellation', async () => {
      const customer = await person()
      const { record, subscription } = await subscribed(customer)
      expect(await markProductReady(payload, fake.client, record.id)).toEqual({ ok: true })
      const reminders = async () => (await hook.mails(customer.email)).filter(({ subject }) => subject.includes('kostenlose Zeit endet'))
      // An old notice about an end that has moved since.
      await notice({ ...subscription, trial_end: fake.seconds(2) })
      expect(await reminders()).toHaveLength(0)
      await notice(subscription)
      await notice(subscription)
      expect(await reminders()).toHaveLength(1)
      const other = await person()
      const cancelled = await subscribed(other)
      cancelled.subscription.cancel_at = cancelled.subscription.trial_end
      await notice(cancelled.subscription)
      // Nothing to move: ready on the day of the order, and cancelled.
      expect(fake.updates).toHaveLength(0)
      expect((await hook.mails(other.email)).some(({ subject }) => subject.includes('endet'))).toBe(false)
    })
  })

  describe('changing the package', () => {
    const change = (customer: number, id: number, packageId: string, price: number) =>
      changeProductPackage(payload, fake.client, { customer, id, packageId, price })

    it('moves to another monthly package at today’s price', async () => {
      const customer = await person()
      const { record } = await subscribed(customer)
      expect(await change(customer.id, record.id, ofName('Bis 100').id!, 2000)).toBe(true)
      expect([...fake.prices.values()][0]).toMatchObject({ unit_amount: 2000, product_data: { name: 'Testprodukt · Bis 100' } })
      expect(fake.updates[0]).toMatchObject({ proration_behavior: 'create_prorations' })
      expect((await records(customer))[0]).toMatchObject({ packageName: 'Bis 100', monthlyNet: 2000, trialMonths: 1 })
      expect((await hook.mails(owner)).some(({ subject, text }) => subject.includes('Package changed') && text?.includes(customer.email))).toBe(true)
      // The same package again changes nothing at Stripe.
      expect(await change(customer.id, record.id, ofName('Bis 100').id!, 2000)).toBe(true)
      expect(fake.updates).toHaveLength(1)
    })

    it('refuses strangers, other prices, other packages and ended subscriptions', async () => {
      const customer = await person()
      const stranger = await person()
      const { record, subscription } = await subscribed(customer)
      const hundred = ofName('Bis 100').id!
      expect(await change(stranger.id, record.id, hundred, 2000)).toBe(false)
      expect(await change(customer.id, record.id, hundred, 1)).toBe(false)
      expect(await change(customer.id, record.id, ofName('Einmalig').id!, 9900)).toBe(false)
      expect(await change(customer.id, record.id, ofName('Alt').id!, 500)).toBe(false)
      expect(await change(customer.id, record.id, ofName('Monat', second).id!, 700)).toBe(false)
      subscription.status = 'canceled'
      await notice(subscription, 'customer.subscription.deleted')
      expect(await change(customer.id, record.id, hundred, 2000)).toBe(false)
      expect(fake.updates).toHaveLength(0)
    })
  })

  describe('one-off products', () => {
    const once = (customer: Customer, changes = {}) =>
      createCheckout(
        { payload, stripe: fake.gateway },
        { kind: 'new', customer, locale: 'de', origin: 'http://localhost:3000', slug: product.slug, packageId: ofName('Einmalig').id!, extraIds: [], termsAccepted: true, ...changes },
      )

    it('becomes a normal order with the package, its price and a discount', async () => {
      await payload.create({ collection: 'discount-codes', data: { code: `D${stamp}`, percent: 10, usage: 'unlimited', startsAt: new Date().toISOString(), endsAt: new Date().toISOString(), note: stamp } })
      const customer = await person()
      expect(await once(customer, { discountCode: `d${stamp}` })).toHaveProperty('url')
      const { docs } = await payload.find({ collection: 'orders', where: { customer: { equals: customer.id } }, depth: 0 })
      expect(docs[0].snapshot).toMatchObject({ productId: product.id, serviceTitle: 'Testprodukt', baseName: 'Einmalig', basePrice: 9900, baseDays: 5, total: 8910 })
      expect(docs[0].snapshot.serviceId ?? null).toBeNull()
      expect(await records(customer)).toHaveLength(0)
    })
    it('never sells a monthly package for one payment', async () => {
      expect(await once(await person(), { packageId: ofName('Bis 20').id! })).toEqual({ error: 'offerChanged' })
    })
  })

  describe('who may do what', () => {
    it('shows customers their own subscriptions without internal fields, and nobody else', async () => {
      const customer = await person()
      const { record } = await subscribed(customer)
      await payload.update({ collection: 'product-subscriptions', id: record.id, data: { adminNotes: 'secret', packageName: 'Hacked', monthlyNet: 1 } })
      const stored = await payload.findByID({ collection: 'product-subscriptions', id: record.id, depth: 0 })
      // A save in the admin changes the notes and nothing the customer agreed to.
      expect(stored).toMatchObject({ adminNotes: 'secret', packageName: 'Bis 20', monthlyNet: 1000 })
      const as = (user?: object) => ({ collection: 'product-subscriptions', overrideAccess: false, user }) as const
      await expect(payload.findByID({ ...as(), id: record.id })).rejects.toThrow()
      await expect(payload.create({ ...as({ ...admin, collection: 'users' }), data: { customer: customer.id, title: 'X', packageName: 'X', monthlyNet: 1 } })).rejects.toThrow()
    })

    it('keeps customers with a subscription, and removes abandoned attempts with the account', async () => {
      const keeps = await person()
      const { record } = await subscribed(keeps)
      await expect(payload.delete({ collection: 'customers', id: keeps.id })).rejects.toThrow(/subscription/)
      await expect(payload.delete({ collection: 'product-subscriptions', id: record.id })).rejects.toThrow()
      const leaves = await person()
      await order(leaves)
      const [attempt] = await records(leaves)
      await payload.update({ collection: 'product-subscriptions', id: attempt.id, data: { maintenanceBilling: { ...attempt.maintenanceBilling, status: 'expired' } }, ...system })
      await payload.delete({ collection: 'customers', id: leaves.id })
      expect(await records(leaves)).toHaveLength(0)
    })

    it('counts running products and what is left to set up', async () => {
      const load = () => loadBusinessStatistics(payload, { ...admin, collection: 'users' })
      const before = await load()
      const { record, subscription } = await subscribed(await person())
      let now = await load()
      expect(now.open.productSetups).toBe(before.open.productSetups + 1)
      expect(now.products.trials).toBe(before.products.trials + 1)
      expect(now.products.monthlyNet).toBe(before.products.monthlyNet)
      await markProductReady(payload, fake.client, record.id)
      subscription.status = 'active'
      await notice(subscription, 'customer.subscription.updated')
      now = await load()
      expect(now.open.productSetups).toBe(before.open.productSetups)
      expect(now.products.monthlyNet).toBe(before.products.monthlyNet + 1000)
    })
  })

  it('has one word for every state', () => {
    const status = (billing: object, record: Partial<ProductSubscription> = {}) =>
      productStatus({ maintenanceBilling: billing, ...record } as ProductSubscription)
    expect(status({ status: 'trialing' }, { needsSetup: true })).toBe('setup')
    expect(status({ status: 'trialing' })).toBe('trialing')
    expect(status({ status: 'past_due' }, { needsSetup: true })).toBe('problem')
    expect(status({ status: 'active', endsAt: '2027-02-02' })).toBe('ending')
    expect(status({ status: 'canceled', endsAt: '2027-02-02' })).toBe('canceled')
    expect(status({})).toBe('expired')
  })
})
