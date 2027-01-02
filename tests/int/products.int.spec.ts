// @vitest-environment node
import { createHmac, randomUUID } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => ({ headers: new Headers() }))
const ping = vi.hoisted(() => vi.fn(async () => 'sent' as const))
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag: vi.fn() }))
vi.mock('next/headers', () => ({ headers: async () => request.headers }))
vi.mock('@/lib/enquiry-assistant/request', () => ({ deferEnquiryDraft: async () => undefined }))
vi.mock('@/lib/website/indexnow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/website/indexnow')>()),
  pingIndexNow: ping,
}))

import { productsOverviewData, productSeeds } from '../../scripts/seed/products'
import { localizedPath } from '@/i18n/routing'
import { buildDraftRequest } from '@/lib/enquiry-assistant/request-body'
import { resolveLink, richTextHref } from '@/lib/links'
import { productEnquiryPath, productPath } from '@/lib/pages'
import { productPreviewPath } from '@/lib/preview'
import { submitEnquiry } from '@/lib/website/contact-action'
import { llmsText } from '@/lib/website/llms'
import { loadProduct, loadProducts } from '@/lib/website/load'
import { loadDraftProduct } from '@/lib/website/load-draft'
import { siteOrigin } from '@/lib/website/metadata'
import { organizationId, productsJsonLd } from '@/lib/website/structured-data'
import config from '@/payload.config'
import type { Customer, FormSubmission, Product, User } from '@/payload-types'

let payload: Payload
let admin: User
let customer: Customer
const stamp = randomUUID().slice(0, 8)
const slugOf = (name: string) => `test-${stamp}-${name}`
const password = `Products test password ${stamp}!`

const create = (name: string, data: Partial<Product> = {}) =>
  payload.create({
    collection: 'products',
    locale: 'de',
    data: {
      slug: slugOf(name),
      title: `Testprodukt ${name}`,
      summary: 'Eine Zusammenfassung für den Test.',
      sortOrder: 900,
      state: 'available',
      _status: 'published',
      ...data,
    },
  })

describe('products', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    admin = await payload.create({
      collection: 'users',
      data: { email: `products-admin-${stamp}@example.test`, password, firstName: 'Test', lastName: 'Admin' },
    })
    customer = await payload.create({
      collection: 'customers',
      data: {
        email: `products-customer-${stamp}@example.test`,
        password,
        firstName: 'Test',
        lastName: 'Customer',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
    })
    await create('open')
    await create('later', { state: 'preparing' })
    await create('draft', { _status: 'draft' })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'products', where: { slug: { like: `test-${stamp}` } } })
    await payload.delete({
      collection: 'form-submissions',
      where: { email: { like: `-${stamp}@example.test` } },
    })
    await payload.delete({ collection: 'customers', id: customer.id })
    await payload.delete({ collection: 'users', id: admin.id })
  })

  const own = (products: Product[]) =>
    products.filter(({ slug }) => slug.startsWith(`test-${stamp}`)).map(({ slug }) => slug)

  describe('access', () => {
    it('shows visitors and customers published products only', async () => {
      for (const user of [undefined, { ...customer, collection: 'customers' as const }]) {
        const { docs } = await payload.find({
          collection: 'products',
          where: { slug: { like: `test-${stamp}` } },
          overrideAccess: false,
          user,
        })
        expect(own(docs).sort()).toEqual([slugOf('later'), slugOf('open')])
        await expect(
          payload.find({ collection: 'products', draft: true, overrideAccess: false, user }),
        ).rejects.toThrow()
      }
    })

    it('lets only the admin create, change and delete', async () => {
      const product = await create('access')
      const data = { slug: slugOf('x'), title: 'X', summary: 'X', sortOrder: 1, state: 'available' as const }
      const options = { collection: 'products' as const, overrideAccess: false }
      for (const user of [undefined, { ...customer, collection: 'customers' as const }]) {
        await expect(payload.create({ ...options, data, user })).rejects.toThrow()
        await expect(payload.update({ ...options, id: product.id, data: { title: 'X' }, user })).rejects.toThrow()
        await expect(payload.delete({ ...options, id: product.id, user })).rejects.toThrow()
      }
      const user = { ...admin, collection: 'users' as const }
      const changed = await payload.update({ ...options, id: product.id, data: { title: 'Neu' }, user })
      expect(changed.title).toBe('Neu')
      await payload.delete({ ...options, id: product.id, user })
    })

    it('refuses an unsafe demo link', async () => {
      for (const demoUrl of ['javascript:alert(1)', '/internal', 'https://user:pass@example.com'])
        await expect(create(`demo-${randomUUID().slice(0, 4)}`, { demoUrl }), demoUrl).rejects.toThrow()
    })
  })

  describe('pages', () => {
    it('lists products in preparation, but gives them no page', async () => {
      expect(own(await loadProducts('de'))).toEqual(
        expect.arrayContaining([slugOf('open'), slugOf('later')]),
      )
      expect(own(await loadProducts('de'))).not.toContain(slugOf('draft'))
      expect((await loadProduct(slugOf('open'), 'de'))?.title).toBe('Testprodukt open')
      for (const name of ['later', 'draft', 'missing'])
        expect(await loadProduct(slugOf(name), 'de'), name).toBeNull()
    })

    it('falls back to German until a product is translated', async () => {
      expect((await loadProduct(slugOf('open'), 'en'))?.title).toBe('Testprodukt open')
    })

    it('shows the admin a draft in the preview', async () => {
      const { docs } = await payload.find({
        collection: 'products',
        where: { slug: { equals: slugOf('draft') } },
        draft: true,
      })
      const user = { ...admin, collection: 'users' as const }
      expect((await loadDraftProduct(docs[0].id, 'de', user))?.title).toBe('Testprodukt draft')
      expect(await loadDraftProduct(999_999_999, 'de', user)).toBeNull()
      expect(productPreviewPath(7, 'de')).toBe('/preview/products/7')
      expect(productPreviewPath(7, 'en')).toBe('/en/preview/products/7')
    })

    it('tells search engines about the overview, and about the page when there is one', async () => {
      const urls = (path: string) => ['de', 'en'].map((locale) => siteOrigin() + localizedPath(locale, path))
      const pinged = async (name: string, data: Partial<Product>) => {
        ping.mockClear()
        await create(name, data)
        return ping.mock.calls.flat(2)
      }
      const overview = urls('/products')
      expect(await pinged('ping-open', {})).toEqual(
        expect.arrayContaining([...overview, ...urls(productPath(slugOf('ping-open')))]),
      )
      const later = await pinged('ping-later', { state: 'preparing' })
      expect(later.sort()).toEqual(overview.sort())
      expect(await pinged('ping-draft', { _status: 'draft' })).toEqual([])
    })
  })

  describe('links', () => {
    it('leads to the product page, or to the overview while it is in preparation', () => {
      const href = (product: object | number) => resolveLink({ type: 'internal', product } as never)?.href
      expect(href({ slug: 'brille', state: 'available' })).toBe('/products/brille')
      expect(href({ slug: 'taxful', state: 'preparing' })).toBe('/products')
      // Not public: the relationship stays a bare id, or is emptied.
      expect(href(4)).toBeUndefined()
      expect(richTextHref(productEnquiryPath('brille'), 'de')).toBe('/kontakt?product=brille#contact-form')
      expect(richTextHref(productEnquiryPath('brille'), 'en')).toBe('/en/contact?product=brille#contact-form')
    })
  })

  describe('search and AI tools', () => {
    const products = [
      { slug: 'brille', title: 'Brille', summary: 'Für Optiker.', state: 'available' },
      { slug: 'hidden', title: 'Versteckt', summary: 'X.', state: 'available', seo: { noIndex: true } },
      { slug: 'taxful', title: 'Taxful', summary: 'Rechnungen.', state: 'preparing' },
    ] as Product[]
    type Node = Record<string, unknown>

    it('describes the overview and a product without a price or rating', () => {
      const overview = productsJsonLd('de', [products[0], products[2]])['@graph'] as Node[]
      expect(overview.map((node) => node['@type'])).toEqual(['BreadcrumbList', 'ItemList'])
      expect(overview[1].itemListElement).toHaveLength(1)
      const [crumbs, software] = productsJsonLd('en', [], products[0])['@graph'] as Node[]
      expect((crumbs.itemListElement as Node[]).map(({ name }) => name)).toEqual(['Home', 'Products', 'Brille'])
      expect(software).toMatchObject({
        '@type': 'SoftwareApplication',
        url: `${siteOrigin()}/en/products/brille`,
        publisher: { '@id': organizationId() },
      })
      for (const key of ['offers', 'aggregateRating', 'review']) expect(software).not.toHaveProperty(key)
      expect((productsJsonLd('de', [products[2]])['@graph'] as Node[]).map((node) => node['@type'])).toEqual([
        'BreadcrumbList',
      ])
    })

    it('lists only available products in llms.txt', () => {
      const text = llmsText({
        origin: 'https://example.test',
        services: [],
        products,
        settings: { vatRate: 0, priceNote: '', orderingEnabled: false },
        guides: [],
      })
      expect(text).toContain('## Produkte\n\n- [Brille](https://example.test/produkte/brille): Für Optiker.')
      expect(text).not.toMatch(/Versteckt|Taxful/)
    })
  })

  describe('enquiry about a product', () => {
    beforeEach(async () => {
      request.headers = new Headers({ origin: 'http://localhost:3000' })
      const bucket = createHmac('sha256', payload.secret).update('auth-limit:contact:all').digest('hex')
      await payload.db.drizzle.execute(sql`DELETE FROM rheino_auth.rate_limits WHERE bucket = ${bucket}`)
    })

    async function send(changes: Record<string, string>) {
      const email = changes.email ?? `products-${randomUUID().slice(0, 8)}-${stamp}@example.test`
      const form = new FormData()
      const fields = { name: 'Ada Muster', email, company: '', topic: 'product', message: 'Wir haben 20 Brillen.' }
      for (const [key, value] of Object.entries({ ...fields, ...changes })) form.set(key, value)
      const { status } = await submitEnquiry('de', form)
      const { docs } = await payload.find({ collection: 'form-submissions', where: { email: { equals: email } } })
      return { status, docs }
    }

    it('keeps the name of a published product, also of one in preparation', async () => {
      for (const name of ['open', 'later']) {
        const { status, docs } = await send({ product: slugOf(name) })
        expect(status).toBe('sent')
        expect(docs[0]).toMatchObject({ topic: 'product', productTitle: `Testprodukt ${name}` })
      }
    })

    it.each([
      ['a draft', slugOf('draft')],
      ['an unknown product', slugOf('missing')],
      ['no product', ''],
      ['something that is no short name', "x' OR 1=1"],
    ])('refuses %s', async (_, product) => {
      expect(await send({ product })).toMatchObject({ status: 'invalid', docs: [] })
    })

    it('ignores a product sent with another topic', async () => {
      const { status, docs } = await send({ topic: 'project', product: slugOf('open') })
      expect(status).toBe('sent')
      expect(docs[0].productTitle ?? null).toBeNull()
    })

    it('counts the same text about two products as two enquiries', async () => {
      const email = `products-two-${stamp}@example.test`
      await send({ email, product: slugOf('open') })
      await send({ email, product: slugOf('open') })
      const { docs } = await send({ email, product: slugOf('later') })
      expect(docs).toHaveLength(2)
    })

    it('tells the reply assistant the product, never who asked', () => {
      const body = buildDraftRequest(
        { id: 1, locale: 'de', topic: 'product', productTitle: 'Brille', message: 'Hallo', name: 'Ada', email: 'a@example.test' } as FormSubmission,
        'form-submissions',
        'r',
      )
      expect(body).toMatchObject({ topic: 'product', serviceTitle: 'Brille' })
      expect(JSON.stringify(body)).not.toMatch(/Ada|example\.test/)
    })
  })

  it('has starter texts that fit the fields, in both languages and with the same structure', () => {
    const sectionsOf = (seed: object) => (seed as { sections?: unknown[] }).sections?.length
    for (const [index, german] of productSeeds('de').entries()) {
      const english = productSeeds('en')[index]
      expect(Object.keys(english)).toEqual(Object.keys(german))
      expect(english.slug).toBe(german.slug)
      for (const seed of [german, english]) {
        expect(seed.summary.length).toBeLessThanOrEqual(320)
        expect(sectionsOf(seed)).toBe(sectionsOf(german))
      }
    }
    expect(productsOverviewData('en').sections).toHaveLength(productsOverviewData('de').sections.length)
    // The try-on does not prove a size yet, and "AI" is no selling point.
    const texts = JSON.stringify([productSeeds('de')[0], productSeeds('en')[0]])
    expect(texts).toContain('Bis 1.000 Brillen')
    expect(texts).not.toMatch(/passgenau|millimetergenau|perfect fit|exact size|richtige Größe finden/i)
  })
})
