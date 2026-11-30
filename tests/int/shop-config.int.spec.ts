// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { orderingConfig, readShopSettings } from '@/lib/shop/config'
import { unansweredQuestions } from '@/lib/shop/pricing'
import config from '@/payload.config'
import type { Service, ShopSetting, User } from '@/payload-types'

let payload: Payload
let admin: User
let previousSettings: ShopSetting
const createdServices: number[] = []
const stamp = randomUUID().slice(0, 8)

const serviceData = (label: string, ordering: NonNullable<Service['ordering']>) => ({
  slug: `shop-config-${label}-${stamp}`,
  sortOrder: 900,
  title: `Shop config ${label}`,
  summary: 'Test service for ordering fields.',
  ordering,
  _status: 'published' as const,
})

describe('shop configuration', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    admin = await payload.create({
      collection: 'users',
      data: {
        email: `shop-config-${stamp}@example.test`,
        password: `Shop config password ${stamp}!`,
        firstName: 'Shop',
        lastName: 'Admin',
      },
    })
  })

  afterAll(async () => {
    for (const id of createdServices) await payload.delete({ collection: 'services', id })
    await payload.delete({ collection: 'users', id: admin.id })
    const { id: _id, updatedAt: _u, createdAt: _c, ...restore } = previousSettings
    await payload.updateGlobal({ slug: 'shop-settings', data: restore })
  })

  it('requires base name, price and days when the service can be ordered online', async () => {
    await expect(
      payload.create({ collection: 'services', data: serviceData('missing', { mode: 'order' }) }),
    ).rejects.toThrow()
    const off = await payload.create({
      collection: 'services',
      data: serviceData('off', { mode: 'off' }),
    })
    createdServices.push(off.id)
    expect(orderingConfig(off).mode).toBe('off')
  })

  it('stores extras with stable row IDs and maps them to an ordering config', async () => {
    const service = await payload.create({
      collection: 'services',
      data: serviceData('extras', {
        mode: 'order',
        baseName: 'Simple website',
        basePrice: 20000,
        baseDays: 7,
        depositPercent: 30,
        extras: [
          { title: 'CMS', price: 35000, days: 5, icon: 'cms' },
          { title: 'AI chatbot', price: 45000, days: 4, icon: 'chatbot', active: false },
        ],
      }),
    })
    createdServices.push(service.id)
    const mapped = orderingConfig(service)
    expect(mapped).toMatchObject({
      mode: 'order',
      baseName: 'Simple website',
      basePrice: 20000,
      baseDays: 7,
      depositPercent: 30,
    })
    expect(mapped.extras.map((extra) => extra.id)).toEqual(
      service.ordering?.extras?.map((row) => row.id),
    )
    expect(mapped.extras.map((extra) => [extra.title, extra.active])).toEqual([
      ['CMS', true],
      ['AI chatbot', false],
    ])
  })

  it('stores order questions and maps one-off and recurring answer prices', async () => {
    const service = await payload.create({
      collection: 'services',
      data: serviceData('questions', {
        mode: 'order',
        baseName: 'Simple website',
        basePrice: 20000,
        baseDays: 7,
        questions: [
          {
            question: 'Domain and hosting',
            help: 'Set-up is free.',
            answers: [
              { label: "I'll take care of it" },
              {
                label: 'Set it up, pay monthly',
                price: 5000,
                days: 2,
                recurringPrice: 1500,
                interval: 'month',
              },
              { label: 'Set it up, pay yearly', recurringPrice: 15000, interval: 'year' },
            ],
          },
          {
            question: 'Old question',
            active: false,
            answers: [{ label: 'Yes' }, { label: 'No' }],
          },
        ],
      }),
    })
    createdServices.push(service.id)
    const rows = service.ordering?.questions ?? []
    const mapped = orderingConfig(service).questions
    expect(mapped.map((question) => [question.id, question.question, question.active])).toEqual([
      [rows[0].id, 'Domain and hosting', true],
      [rows[1].id, 'Old question', false],
    ])
    expect(mapped[0].answers).toEqual([
      { id: rows[0].answers![0].id, label: "I'll take care of it", price: 0, days: 0, recurring: null },
      {
        id: rows[0].answers![1].id,
        label: 'Set it up, pay monthly',
        price: 5000,
        days: 2,
        recurring: { amount: 1500, interval: 'month' },
      },
      {
        id: rows[0].answers![2].id,
        label: 'Set it up, pay yearly',
        price: 0,
        days: 0,
        recurring: { amount: 15000, interval: 'year' },
      },
    ])
    expect(orderingConfig({ ordering: { mode: 'quote' } }).questions).toEqual([])
    // Quote services ask their questions too.
    expect(orderingConfig({ ordering: { mode: 'quote', questions: rows } }).questions).toHaveLength(
      rows.length,
    )
  })

  it('needs at least two answers per question', async () => {
    await expect(
      payload.create({
        collection: 'services',
        data: serviceData('one-answer', {
          mode: 'order',
          baseName: 'Simple website',
          basePrice: 20000,
          baseDays: 7,
          questions: [{ question: 'Design', answers: [{ label: 'Simple' }] }],
        }),
      }),
    ).rejects.toThrow()
    await expect(
      payload.create({
        collection: 'services',
        data: serviceData('no-answers', {
          mode: 'order',
          baseName: 'Simple website',
          basePrice: 20000,
          baseDays: 7,
          questions: [{ question: 'Design', answers: [] }],
        }),
      }),
    ).rejects.toThrow()
  })

  it('never asks a question without answers, so it cannot block checkout', () => {
    const config = orderingConfig({
      ordering: {
        mode: 'order',
        baseName: 'Simple website',
        basePrice: 20000,
        baseDays: 7,
        questions: [{ id: 'empty', question: 'Design', answers: [] }],
      },
    })
    expect(config.questions).toEqual([])
    expect(unansweredQuestions(config, {})).toEqual([])
  })

  it('hides the order notification email from the public', async () => {
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { orderNotificationEmail: 'owner@example.test', vatRate: '19' },
    })
    const publicView = await payload.findGlobal({ slug: 'shop-settings', overrideAccess: false })
    expect(publicView.orderNotificationEmail).toBeUndefined()
    const adminView = await payload.findGlobal({
      slug: 'shop-settings',
      overrideAccess: false,
      user: { ...admin, collection: 'users' },
    })
    expect(adminView.orderNotificationEmail).toBe('owner@example.test')
    expect(await readShopSettings(payload)).toMatchObject({
      vatRate: 19,
      orderNotificationEmail: 'owner@example.test',
    })
  })
})
