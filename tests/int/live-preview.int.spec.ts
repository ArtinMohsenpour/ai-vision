// @vitest-environment node
import { randomUUID } from 'node:crypto'
import {
  createLocalReq,
  getPayload,
  initTransaction,
  killTransaction,
  updateOperationGlobal,
  type Payload,
} from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const revalidateTag = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag }))
vi.mock('@/lib/website/indexnow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/website/indexnow')>()),
  pingIndexNow: vi.fn(async () => 'sent' as const),
}))

import { robotsFor } from '@/lib/website/indexing'
import { CMS_VERSION_LIMIT } from '@/lib/cms'
import {
  homeLivePreview,
  homePreviewPath,
  PREVIEW_AUTOSAVE,
  serviceLivePreview,
  servicePreviewPath,
} from '@/lib/preview'
import { loadService } from '@/lib/website/load'
import { loadDraftPage, loadDraftService, previewAdmin } from '@/lib/website/load-draft'
import config from '@/payload.config'
import type { User } from '@/payload-types'

let payload: Payload
let admin: User
let adminToken: string
let customerToken: string
const stamp = randomUUID().slice(0, 8)
const adminEmail = `preview-admin-${stamp}@example.test`
const customerEmail = `preview-customer-${stamp}@example.test`
const password = `Preview test password ${stamp}!`
const services: number[] = []

const jwt = (token: string) => new Headers({ Authorization: `JWT ${token}` })

async function publishedService(title: string) {
  const service = await payload.create({
    collection: 'services',
    locale: 'de',
    data: {
      slug: `test-preview-${stamp}-${services.length}`,
      title,
      summary: 'Eine Zusammenfassung für den Vorschau-Test.',
      sortOrder: 999,
      _status: 'published',
    },
  })
  services.push(service.id)
  return service
}

const versionCount = (id: number) =>
  payload
    .countVersions({ collection: 'services', where: { parent: { equals: id } } })
    .then((result) => result.totalDocs)

describe('live preview', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    admin = await payload.create({
      collection: 'users',
      data: { email: adminEmail, password, firstName: 'Preview', lastName: 'Admin' },
    })
    adminToken = (
      await payload.login({ collection: 'users', data: { email: adminEmail, password } })
    ).token!
    await payload.create({
      collection: 'customers',
      data: {
        email: customerEmail,
        password,
        firstName: 'Preview',
        lastName: 'Customer',
        company: `Preview ${stamp} GmbH`,
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
    })
    customerToken = (
      await payload.login({ collection: 'customers', data: { email: customerEmail, password } })
    ).token!
  })

  beforeEach(() => revalidateTag.mockClear())

  afterAll(async () => {
    for (const id of services) await payload.delete({ collection: 'services', id })
    await payload.delete({ collection: 'customers', where: { email: { equals: customerEmail } } })
    await payload.delete({ collection: 'users', where: { email: { equals: adminEmail } } })
  })

  describe('who may open a preview', () => {
    it('lets only an admin from `users` in', async () => {
      expect(await previewAdmin(new Headers())).toBeNull()
      expect(await previewAdmin(jwt(customerToken))).toBeNull()
      expect(await previewAdmin(jwt('not-a-token'))).toBeNull()
      expect((await previewAdmin(jwt(adminToken)))?.id).toBe(admin.id)
    })

    it('accepts the admin cookie only from the same site, never from another site', async () => {
      const cookie = `payload-token=${adminToken}`
      const sameOrigin = new Headers({ Cookie: cookie, 'Sec-Fetch-Site': 'same-origin' })
      const crossSite = new Headers({ Cookie: cookie, 'Sec-Fetch-Site': 'cross-site' })
      expect((await previewAdmin(sameOrigin))?.id).toBe(admin.id)
      expect(await previewAdmin(crossSite)).toBeNull()
      const customerCookie = new Headers({
        Cookie: `payload-token=${customerToken}`,
        'Sec-Fetch-Site': 'same-origin',
      })
      expect(await previewAdmin(customerCookie)).toBeNull()
    })
  })

  describe('draft and public reads', () => {
    it('shows the admin the draft while the public loader keeps the published page', async () => {
      const service = await publishedService('Veröffentlichter Titel')
      await payload.update({
        collection: 'services',
        id: service.id,
        locale: 'de',
        draft: true,
        autosave: true,
        data: { title: 'Entwurfstitel' },
      })

      const draft = await loadDraftService(service.id, 'de', admin)
      expect(draft?.title).toBe('Entwurfstitel')
      const visible = await loadService(service.slug, 'de')
      expect(visible?.title).toBe('Veröffentlichter Titel')
      // English falls back to German like the public page.
      expect((await loadDraftService(service.id, 'en', admin))?.title).toBe('Entwurfstitel')
      expect(await loadDraftService(999_999_999, 'de', admin)).toBeNull()
    })

    it('reads the Home draft through the protected draft path', async () => {
      const page = await loadDraftPage('home', 'de', admin)
      expect(page).toHaveProperty('_status')
      // A customer can never read drafts, even when code asks for them.
      const customer = (await previewAdmin(jwt(customerToken))) ?? undefined
      expect(customer).toBeUndefined()
      await expect(
        payload.findGlobal({
          slug: 'home',
          draft: true,
          overrideAccess: false,
          user: { ...(await payload.auth({ headers: jwt(customerToken) })).user! },
        }),
      ).rejects.toThrow()
    })
  })

  describe('autosave', () => {
    it('keeps one version for many autosaves, and expires the public cache only on publish', async () => {
      const service = await publishedService('Autosave Ausgangstitel')
      const before = await versionCount(service.id)
      const autosave = (title: string) =>
        payload.update({
          collection: 'services',
          id: service.id,
          locale: 'de',
          draft: true,
          autosave: true,
          data: { title },
        })
      // The first draft over a published page expires the cache once, as a manual "Save draft"
      // always has (src/hooks/revalidate.ts); visitors still get the published page.
      await autosave('Autosave 1')
      revalidateTag.mockClear()
      for (let save = 2; save <= 20; save += 1) await autosave(`Autosave ${save}`)
      expect(revalidateTag).not.toHaveBeenCalled()

      expect(await versionCount(service.id)).toBe(before + 1)
      expect((await loadDraftService(service.id, 'de', admin))?.title).toBe('Autosave 20')
      expect((await loadService(service.slug, 'de'))?.title).toBe('Autosave Ausgangstitel')

      // "Save draft" (no autosave) still adds a version of its own.
      await payload.update({
        collection: 'services',
        id: service.id,
        locale: 'de',
        draft: true,
        data: { title: 'Manueller Entwurf' },
      })
      expect(await versionCount(service.id)).toBe(before + 2)

      // Publishing is what visitors see: it expires the cache.
      await payload.update({
        collection: 'services',
        id: service.id,
        locale: 'de',
        data: { title: 'Autosave veröffentlicht', _status: 'published' },
      })
      expect(revalidateTag).toHaveBeenCalledWith('website', { expire: 0 })
      expect((await loadService(service.slug, 'de'))?.title).toBe('Autosave veröffentlicht')
    })

    it('keeps one version for many Home autosaves and leaves the published Home alone', async () => {
      // Rolled back at the end: Home is real content in the shared dev database.
      const req = await createLocalReq(
        { locale: 'de', fallbackLocale: 'de', user: { ...admin, collection: 'users' } },
        payload,
      )
      await initTransaction(req)
      try {
        const published = await payload.findGlobal({ slug: 'home', locale: 'de', depth: 0, req })
        const started = new Date(Date.now() - 1000).toISOString()
        const added = async () =>
          (
            await payload.countGlobalVersions({
              global: 'home',
              req,
              where: { createdAt: { greater_than_equal: started } },
            })
          ).totalDocs
        // The admin form autosaves through the REST endpoint, which runs this operation; the
        // Local API's updateGlobal does not pass `autosave` on.
        const home = payload.config.globals.find((global) => global.slug === 'home')!
        // A manual draft first: an autosave overwrites the newest version when that one is an
        // autosave, which it normally is once the editor has used the form.
        await updateOperationGlobal<'home', Record<string, never>>({
          slug: 'home',
          globalConfig: home,
          draft: true,
          overrideAccess: false,
          req,
          data: { title: `Home manual draft ${stamp}` },
        })
        for (let save = 1; save <= 20; save += 1) {
          await updateOperationGlobal<'home', Record<string, never>>({
            slug: 'home',
            globalConfig: home,
            draft: true,
            autosave: true,
            overrideAccess: false,
            req,
            data: { title: `Home autosave ${stamp} ${save}` },
          })
        }
        // The manual draft plus one autosave version.
        expect(await added()).toBe(2)
        const draft = await payload.findGlobal({
          slug: 'home',
          locale: 'de',
          draft: true,
          depth: 0,
          req,
        })
        expect(draft.title).toBe(`Home autosave ${stamp} 20`)
        const after = await payload.findGlobal({ slug: 'home', locale: 'de', depth: 0, req })
        expect(after.title).toBe(published.title)
        expect(after._status).toBe(published._status)
      } finally {
        await killTransaction(req)
      }
    })
  })

  describe('config', () => {
    it('builds preview paths without a token: German unprefixed, English under /en', () => {
      expect(homePreviewPath('de')).toBe('/preview/home')
      expect(homePreviewPath('en')).toBe('/en/preview/home')
      expect(servicePreviewPath(7, 'de')).toBe('/preview/services/7')
      expect(servicePreviewPath(7, 'en')).toBe('/en/preview/services/7')
    })

    it('enables preview and autosave on Home, service and product pages only', () => {
      const urlArgs = (data: Record<string, unknown>, code: string) =>
        ({ data, locale: { code } }) as unknown as Parameters<
          Extract<NonNullable<typeof homeLivePreview.url>, (...args: never[]) => unknown>
        >[0]
      const homeUrl = homeLivePreview.url as (args: unknown) => string
      const serviceUrl = serviceLivePreview.url as (args: unknown) => string | null
      expect(homeUrl(urlArgs({}, 'en'))).toBe('/en/preview/home')
      expect(serviceUrl(urlArgs({ id: 12 }, 'de'))).toBe('/preview/services/12')
      expect(serviceUrl(urlArgs({}, 'de'))).toBeNull()

      const withPreview = [
        ...payload.config.collections.filter((c) => c.admin.livePreview).map((c) => c.slug),
        ...payload.config.globals.filter((g) => g.admin.livePreview).map((g) => g.slug),
      ]
      expect(withPreview.sort()).toEqual(['home', 'products', 'services'])

      const autosaving = [
        ...payload.config.collections.filter(
          (c) => c.versions && c.versions.drafts && c.versions.drafts.autosave,
        ),
        ...payload.config.globals.filter(
          (g) => g.versions && g.versions.drafts && g.versions.drafts.autosave,
        ),
      ].map((entity) => entity.slug)
      expect(autosaving.sort()).toEqual(['home', 'products', 'services'])

      const services = payload.config.collections.find((c) => c.slug === 'services')!
      expect(services.versions && services.versions.maxPerDoc).toBe(CMS_VERSION_LIMIT)
      const home = payload.config.globals.find((g) => g.slug === 'home')!
      expect(home.versions && home.versions.max).toBe(CMS_VERSION_LIMIT)
      expect(PREVIEW_AUTOSAVE.interval).toBe(2000)
    })

    it('keeps preview routes out of robots.txt', () => {
      const rules = robotsFor(true, 'https://rheino.de').rules
      const disallow = (Array.isArray(rules) ? rules[0] : rules).disallow
      expect(disallow).toEqual(expect.arrayContaining(['/preview', '/en/preview']))
    })
  })
})
