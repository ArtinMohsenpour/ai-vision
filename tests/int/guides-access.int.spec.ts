import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { validateN8nTemplateUrl } from '@/fields/n8n-template'
import config from '@/payload.config'
import type { Author, Customer, Service, User } from '@/payload-types'

let payload: Payload
const stamp = Date.now()
let customer: Customer
let admin: User
let author: Author
let service: Service

const asCustomer = (c: Customer) => ({ ...c, collection: 'customers' as const })
const asAdmin = (u: User) => ({ ...u, collection: 'users' as const })

const lexical = (text: string) => ({
  root: {
    type: 'root',
    format: '' as const,
    indent: 0,
    version: 1,
    direction: 'ltr' as const,
    children: [
      {
        type: 'paragraph',
        format: '' as const,
        indent: 0,
        version: 1,
        direction: 'ltr' as const,
        children: [{ type: 'text', text, version: 1, detail: 0, format: 0, mode: 'normal', style: '' }],
      },
    ],
  },
})

const guideData = (slug: string, status: 'draft' | 'published') => ({
  slug,
  title: `Test guide ${slug}`,
  summary: 'Test summary',
  body: lexical('Test body'),
  service: service.id,
  author: author.id,
  _status: status,
})

describe('guides and authors access', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    customer = await payload.create({
      collection: 'customers',
      data: {
        email: `guides.customer.${stamp}@content.test`,
        password: `test-password-${stamp}`,
        firstName: 'Test',
        lastName: 'Customer',
        company: 'Test GmbH',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
    })
    admin = await payload.create({
      collection: 'users',
      data: {
        email: `guides.admin.${stamp}@content.test`,
        password: `admin-password-${stamp}`,
        firstName: 'Test',
        lastName: 'Admin',
      },
    })
    author = await payload.create({
      collection: 'authors',
      data: { name: 'Test Author', slug: `test-author-${stamp}`, role: 'Tester', bio: 'Fake bio.' },
    })
    service = await payload.create({
      collection: 'services',
      data: {
        slug: `test-guides-${stamp}`,
        title: 'Test service',
        summary: 'Test summary',
        sortOrder: 999,
        _status: 'published',
      },
    })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'guides', where: { slug: { like: `test-${stamp}` } } })
    await payload.delete({ collection: 'authors', where: { slug: { like: `test-author-${stamp}` } } })
    await payload.delete({ collection: 'services', where: { slug: { like: `test-guides-${stamp}` } } })
    await payload.delete({ collection: 'customers', where: { id: { equals: customer.id } } })
    await payload.delete({ collection: 'users', where: { id: { equals: admin.id } } })
  })

  it('a visitor reads a published guide but not a draft one', async () => {
    await payload.create({ collection: 'guides', data: guideData(`test-${stamp}-pub`, 'published') })
    await payload.create({ collection: 'guides', data: guideData(`test-${stamp}-draft`, 'draft'), draft: true })
    const { docs } = await payload.find({
      collection: 'guides',
      where: { slug: { like: `test-${stamp}` } },
      overrideAccess: false,
    })
    expect(docs.map((doc) => doc.slug)).toEqual([`test-${stamp}-pub`])
  })

  it('a visitor cannot request guide drafts', async () => {
    await expect(
      payload.find({ collection: 'guides', draft: true, overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('a visitor reads an author', async () => {
    const { docs } = await payload.find({
      collection: 'authors',
      where: { id: { equals: author.id } },
      overrideAccess: false,
    })
    expect(docs).toHaveLength(1)
  })

  it('a customer cannot create, update or delete a guide', async () => {
    const guide = await payload.create({ collection: 'guides', data: guideData(`test-${stamp}-cust`, 'published') })
    const user = asCustomer(customer)
    await expect(
      payload.create({
        collection: 'guides',
        data: guideData(`test-${stamp}-cust2`, 'published'),
        overrideAccess: false,
        user,
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({ collection: 'guides', id: guide.id, data: { title: 'Hacked' }, overrideAccess: false, user }),
    ).rejects.toThrow()
    await expect(
      payload.delete({ collection: 'guides', id: guide.id, overrideAccess: false, user }),
    ).rejects.toThrow()
  })

  it('an admin can create, update and delete a guide', async () => {
    const user = asAdmin(admin)
    const guide = await payload.create({
      collection: 'guides',
      data: guideData(`test-${stamp}-admin`, 'published'),
      overrideAccess: false,
      user,
    })
    const updated = await payload.update({
      collection: 'guides',
      id: guide.id,
      data: { title: 'Changed' },
      overrideAccess: false,
      user,
    })
    expect(updated.title).toBe('Changed')
    await payload.delete({ collection: 'guides', id: guide.id, overrideAccess: false, user })
  })

  it('a customer cannot create, update or delete an author, an admin can', async () => {
    const user = asCustomer(customer)
    const data = { name: 'X', slug: `test-author-${stamp}-x`, role: 'R', bio: 'Fake.' }
    await expect(
      payload.create({ collection: 'authors', data, overrideAccess: false, user }),
    ).rejects.toThrow()
    await expect(
      payload.update({ collection: 'authors', id: author.id, data: { name: 'Hacked' }, overrideAccess: false, user }),
    ).rejects.toThrow()
    await expect(
      payload.delete({ collection: 'authors', id: author.id, overrideAccess: false, user }),
    ).rejects.toThrow()

    const adminUser = asAdmin(admin)
    const created = await payload.create({ collection: 'authors', data, overrideAccess: false, user: adminUser })
    await payload.update({ collection: 'authors', id: created.id, data: { name: 'Y' }, overrideAccess: false, user: adminUser })
    await payload.delete({ collection: 'authors', id: created.id, overrideAccess: false, user: adminUser })
  })

  it('publishing sets publishedAt once and republishing keeps it', async () => {
    const draft = await payload.create({
      collection: 'guides',
      data: guideData(`test-${stamp}-date`, 'draft'),
      draft: true,
    })
    expect(draft.publishedAt).toBeFalsy()

    const published = await payload.update({
      collection: 'guides',
      id: draft.id,
      data: { _status: 'published' },
    })
    expect(published.publishedAt).toBeTruthy()

    await new Promise((resolve) => setTimeout(resolve, 20))
    const again = await payload.update({
      collection: 'guides',
      id: draft.id,
      data: { title: 'Republished', _status: 'published' },
    })
    expect(again.publishedAt).toBe(published.publishedAt)
  })

  it('the guides overview page is readable', async () => {
    const page = await payload.findGlobal({ slug: 'guides-overview', overrideAccess: false })
    expect(page).toBeTruthy()
  })
})

describe('validateN8nTemplateUrl', () => {
  const check = (value: unknown) => validateN8nTemplateUrl(value)

  it.each(['', 'https://n8n.io/workflows/1234', 'https://n8n.io/workflows/1234-some-name'])(
    'accepts %j',
    (value) => expect(check(value)).toBe(true),
  )

  it.each<unknown>(['http://n8n.io/workflows/1', 'https://evil.example/workflows/1', 'https://n8n.io/blog/x', 'https://n8n.io.evil.com/workflows/1', 42])(
    'rejects %j',
    (value) => expect(typeof check(value)).toBe('string'),
  )
})
