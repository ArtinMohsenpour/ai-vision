import { createLocalReq, getPayload, initTransaction, killTransaction, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { Customer, User } from '@/payload-types'

let payload: Payload
const stamp = Date.now()
let customer: Customer
let admin: User

const asCustomer = (c: Customer) => ({ ...c, collection: 'customers' as const })
const asAdmin = (u: User) => ({ ...u, collection: 'users' as const })

const serviceData = (slug: string, status: 'draft' | 'published') => ({
  slug,
  title: `Test service ${slug}`,
  summary: 'Test summary',
  sortOrder: 999,
  _status: status,
})

describe('website content access', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    customer = await payload.create({
      collection: 'customers',
      data: {
        email: `content.customer.${stamp}@content.test`,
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
        email: `content.admin.${stamp}@content.test`,
        password: `admin-password-${stamp}`,
        firstName: 'Test',
        lastName: 'Admin',
      },
    })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'services', where: { slug: { like: `test-${stamp}` } } })
    await payload.delete({ collection: 'customers', where: { id: { equals: customer.id } } })
    await payload.delete({ collection: 'users', where: { id: { equals: admin.id } } })
  })

  describe('page globals, navbar and footer', () => {
    it.each(['about', 'navbar', 'footer'] as const)('a visitor can read the published %s', async (slug) => {
      const doc = await payload.findGlobal({ slug, overrideAccess: false })
      expect(doc._status).toBe('published')
    })

    it.each(['about', 'navbar'] as const)('a visitor cannot update %s', async (slug) => {
      await expect(
        payload.updateGlobal({ slug, data: {}, overrideAccess: false }),
      ).rejects.toThrow()
    })

    it('a customer cannot update a page', async () => {
      await expect(
        payload.updateGlobal({
          slug: 'contact',
          data: { title: 'Hacked' },
          overrideAccess: false,
          user: asCustomer(customer),
        }),
      ).rejects.toThrow()
    })

    it('a visitor cannot request drafts', async () => {
      await expect(
        payload.findGlobal({ slug: 'home', draft: true, overrideAccess: false }),
      ).rejects.toThrow()
    })

    it('a visitor cannot read version history', async () => {
      await expect(
        payload.findGlobalVersions({ slug: 'home', overrideAccess: false }),
      ).rejects.toThrow()
    })

    it('lets an editor add, translate, reorder and remove portfolio projects', async () => {
      const req = await createLocalReq({ user: asAdmin(admin) }, payload)
      await initTransaction(req)
      try {
        const edit = {
          slug: 'home',
          user: asAdmin(admin),
          overrideAccess: false,
          req,
          depth: 0,
        } as const
        const saved = await payload.updateGlobal({
          ...edit,
          locale: 'de',
          data: {
            projects: [
              {
                title: 'Erstes Projekt',
                role: 'Konzept und Entwicklung',
                features: [{ text: 'Zweisprachig' }],
                stack: 'Next.js, Payload CMS',
              },
              { title: 'Zweites Projekt' },
            ],
            _status: 'published',
          },
        })
        const [first, second] = saved.projects!
        const translated = await payload.updateGlobal({
          ...edit,
          locale: 'en',
          data: {
            projects: [
              { id: second.id, title: 'Second project', description: 'Project details.' },
              {
                id: first.id,
                title: 'First project',
                role: 'Concept and development',
                features: [{ id: first.features![0].id, text: 'Bilingual' }],
                stack: 'Next.js, Payload CMS',
              },
            ],
            _status: 'published',
          },
        })
        expect(translated.projects?.map((row) => row.title)).toEqual([
          'Second project',
          'First project',
        ])
        expect(translated.projects?.[1].features?.map((row) => row.text)).toEqual(['Bilingual'])
        const german = await payload.findGlobal({ ...edit, locale: 'de' })
        expect(german.projects?.map((row) => row.title)).toEqual([
          'Zweites Projekt',
          'Erstes Projekt',
        ])
        // Role and highlights are translated per language on the shared rows.
        expect(german.projects?.[1].role).toBe('Konzept und Entwicklung')
        expect(german.projects?.[1].features?.map((row) => row.text)).toEqual(['Zweisprachig'])
        expect(german.projects?.[1].stack).toBe('Next.js, Payload CMS')
        const cleared = await payload.updateGlobal({
          ...edit,
          data: { projects: [], _status: 'published' },
        })
        expect(cleared.projects).toEqual([])
      } finally {
        await killTransaction(req)
      }
    })

    it('the admin can update a page and read drafts (rolled back)', async () => {
      const req = await createLocalReq({ user: asAdmin(admin) }, payload)
      await initTransaction(req)
      try {
        await payload.updateGlobal({
          slug: 'faq',
          locale: 'en',
          data: { title: `Draft ${stamp}` },
          draft: true,
          overrideAccess: false,
          user: asAdmin(admin),
          req,
        })
        const draft = await payload.findGlobal({
          slug: 'faq',
          locale: 'en',
          draft: true,
          overrideAccess: false,
          user: asAdmin(admin),
          req,
        })
        expect(draft.title).toBe(`Draft ${stamp}`)
      } finally {
        await killTransaction(req)
      }
      const published = await payload.findGlobal({ slug: 'faq', locale: 'en', overrideAccess: false })
      expect(published.title).not.toBe(`Draft ${stamp}`)
    })
  })

  describe('navbar links (rolled back)', () => {
    const publishNavbar = async (link: Record<string, unknown>) => {
      const req = await createLocalReq({ user: asAdmin(admin) }, payload)
      await initTransaction(req)
      try {
        return await payload.updateGlobal({
          slug: 'navbar',
          data: { items: [{ label: 'Test', type: 'link', link }], _status: 'published' } as never,
          overrideAccess: false,
          user: asAdmin(admin),
          req,
        })
      } finally {
        await killTransaction(req)
      }
    }

    it('an internal link needs a page or a service page', async () => {
      await expect(publishNavbar({ type: 'internal' })).rejects.toThrow()
      const saved = await publishNavbar({ type: 'internal', page: 'about' })
      expect(saved.items?.[0]?.link).toMatchObject({ type: 'internal', page: 'about', service: null, url: null })
    })

    it('an external link needs a valid URL and drops a leftover page', async () => {
      await expect(publishNavbar({ type: 'external', url: 'javascript:alert(1)' })).rejects.toThrow()
      const saved = await publishNavbar({ type: 'external', url: 'https://example.com', page: 'about' })
      expect(saved.items?.[0]?.link).toMatchObject({ type: 'external', url: 'https://example.com', page: null, service: null })
    })
  })

  describe('service pages', () => {
    it('a visitor and a customer cannot create a service page', async () => {
      await expect(
        payload.create({
          collection: 'services',
          data: serviceData(`test-${stamp}-visitor`, 'published'),
          overrideAccess: false,
        }),
      ).rejects.toThrow()
      await expect(
        payload.create({
          collection: 'services',
          data: serviceData(`test-${stamp}-customer`, 'published'),
          overrideAccess: false,
          user: asCustomer(customer),
        }),
      ).rejects.toThrow()
    })

    it('drafts are visible to the admin only', async () => {
      const draft = await payload.create({
        collection: 'services',
        data: serviceData(`test-${stamp}-draft`, 'draft'),
        draft: true,
        overrideAccess: false,
        user: asAdmin(admin),
      })
      const visitor = await payload.find({
        collection: 'services',
        where: { id: { equals: draft.id } },
        overrideAccess: false,
      })
      expect(visitor.totalDocs).toBe(0)
      const adminView = await payload.find({
        collection: 'services',
        where: { id: { equals: draft.id } },
        draft: true,
        overrideAccess: false,
        user: asAdmin(admin),
      })
      expect(adminView.totalDocs).toBe(1)
    })

    it('a visitor reads published service pages', async () => {
      const created = await payload.create({
        collection: 'services',
        data: serviceData(`test-${stamp}-live`, 'published'),
        overrideAccess: false,
        user: asAdmin(admin),
      })
      const visitor = await payload.find({
        collection: 'services',
        where: { id: { equals: created.id } },
        overrideAccess: false,
      })
      expect(visitor.totalDocs).toBe(1)
    })

    it('can deactivate and reactivate a published service without removing its content', async () => {
      const data = serviceData(`test-${stamp}-visibility`, 'published')
      const created = await payload.create({ collection: 'services', data })
      const options = { collection: 'services', id: created.id } as const
      const publicRead = { ...options, overrideAccess: false } as const

      await payload.update({ ...options, data: { active: false, _status: 'published' } })
      await expect(payload.findByID(publicRead)).rejects.toThrow()
      await expect(payload.findByID({ ...publicRead, user: asCustomer(customer) })).rejects.toThrow()
      await expect(payload.findByID({ ...publicRead, user: asAdmin(admin) })).resolves.toMatchObject({
        title: data.title,
        active: false,
        _status: 'published',
      })

      await payload.update({ ...options, data: { active: true, _status: 'published' } })
      await expect(payload.findByID(publicRead)).resolves.toMatchObject({ title: data.title })
    })

    it('limits hero features to eight in drafts and on publish and supports translated edits', async () => {
      const heroFeatures = Array.from({ length: 8 }, (_, index) => ({ label: `Merkmal ${index + 1}` }))
      const data = serviceData(`test-${stamp}-hero`, 'published')
      const created = await payload.create({
        collection: 'services',
        locale: 'de',
        data: { ...data, heroFeatures },
      })
      const tooMany = [...heroFeatures, { label: 'Neuntes Merkmal' }]
      for (const draft of [true, false]) {
        await expect(
          payload.update({
            collection: 'services',
            id: created.id,
            draft,
            data: { heroFeatures: tooMany },
          }),
        ).rejects.toMatchObject({
          data: { errors: [expect.objectContaining({ path: 'heroFeatures' })] },
        })
      }

      const reordered = [created.heroFeatures![7], created.heroFeatures![0]]
      const saved = await payload.update({
        collection: 'services',
        id: created.id,
        locale: 'en',
        data: {
          _status: 'published',
          title: 'Test service in English',
          summary: 'Test summary in English',
          heroFeatures: reordered.map(({ id }, index) => ({ id, label: `Feature ${index + 1}` })),
        },
      })
      expect(saved.heroFeatures?.map(({ label }) => label)).toEqual(['Feature 1', 'Feature 2'])
      const german = await payload.findByID({ collection: 'services', id: created.id, locale: 'de' })
      expect(german.heroFeatures?.map(({ label }) => label)).toEqual(['Merkmal 8', 'Merkmal 1'])

      const cleared = await payload.update({
        collection: 'services',
        id: created.id,
        data: { heroFeatures: [], _status: 'published' },
      })
      expect(cleared.heroFeatures).toEqual([])
    })

    it('a customer cannot delete a service page', async () => {
      const { docs } = await payload.find({ collection: 'services', limit: 1 })
      await expect(
        payload.delete({
          collection: 'services',
          id: docs[0].id,
          overrideAccess: false,
          user: asCustomer(customer),
        }),
      ).rejects.toThrow()
    })

    it('rejects an invalid slug', async () => {
      await expect(
        payload.create({ collection: 'services', data: serviceData('Not A Slug', 'published') }),
      ).rejects.toThrow()
    })
  })
})
