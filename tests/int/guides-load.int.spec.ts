import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag: () => {} }))
vi.mock('@/lib/website/indexnow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/website/indexnow')>()),
  pingIndexNow: vi.fn(async () => 'sent' as const),
}))

import { GET as llmsTxt } from '@/app/llms.txt/route'
import sitemap from '@/app/sitemap'
import { localizedPath } from '@/i18n/routing'
import { pingIndexNow } from '@/lib/website/indexnow'
import { guideLanguages, guidePath, hasLanguage } from '@/lib/website/guides'
import {
  loadGuide,
  loadGuideLanguages,
  loadGuides,
  loadGuidesForService,
  loadGuideTexts,
} from '@/lib/website/load'
import { siteOrigin } from '@/lib/website/metadata'
import config from '@/payload.config'
import type { Author, Guide, Service } from '@/payload-types'

let payload: Payload
const stamp = Date.now()
let author: Author
let service: Service
const slug = (name: string) => `test-${stamp}-${name}`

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
        children: text
          ? [{ type: 'text', text, version: 1, detail: 0, format: 0, mode: 'normal', style: '' }]
          : [],
      },
    ],
  },
})

const create = (
  name: string,
  status: 'draft' | 'published',
  publishedAt?: string,
  extra: Partial<Guide> = {},
) =>
  payload.create({
    collection: 'guides',
    locale: 'de',
    draft: status === 'draft',
    data: {
      slug: slug(name),
      title: `Leitfaden ${name}`,
      summary: 'Zusammenfassung',
      body: lexical('Inhalt'),
      service: service.id,
      author: author.id,
      _status: status,
      ...(publishedAt ? { publishedAt } : {}),
      ...extra,
    },
  })

/** A guide written and published in English only: its German title, summary and body are empty. */
const createEnglishOnly = (name: string) =>
  payload.create({
    collection: 'guides',
    locale: 'en',
    data: {
      slug: slug(name),
      title: `English only ${name}`,
      summary: 'Summary',
      body: lexical('Content'),
      service: service.id,
      author: author.id,
      _status: 'published',
    },
  })

const sitemapPaths = async () => (await sitemap()).map(({ url }) => new URL(url).pathname)
const llms = async () => {
  const response = await llmsTxt()
  expect(response.status).toBe(200)
  return response.text()
}

const addEnglish = (id: number) =>
  payload.update({
    collection: 'guides',
    id,
    locale: 'en',
    data: { title: 'Guide', summary: 'Summary', body: lexical('Content'), _status: 'published' },
  })

describe('guide loaders', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    author = await payload.create({
      collection: 'authors',
      data: { name: 'Test Author', slug: `test-author-${stamp}`, role: 'Tester', bio: 'Fake bio.' },
    })
    service = await payload.create({
      collection: 'services',
      data: {
        slug: `test-guides-load-${stamp}`,
        title: 'Test service',
        summary: 'Test summary',
        sortOrder: 999,
        _status: 'published',
      },
    })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'guides', where: { slug: { like: `test-${stamp}` } } })
    await payload.delete({ collection: 'authors', where: { id: { equals: author.id } } })
    await payload.delete({ collection: 'services', where: { id: { equals: service.id } } })
  })

  beforeEach(() => vi.mocked(pingIndexNow).mockClear())

  it('has pure helpers for the path and the language check', () => {
    expect(guidePath('abc')).toBe('/guides/abc')
    expect(hasLanguage({ title: 'T', summary: 'S', body: lexical('B') })).toBe(true)
    expect(hasLanguage({ title: 'T', summary: 'S', body: lexical('  ') })).toBe(false)
    expect(hasLanguage({ title: '', summary: 'S', body: lexical('B') })).toBe(false)
    expect(hasLanguage({ title: 'T', summary: ' ', body: lexical('B') })).toBe(false)
    expect(
      guideLanguages({
        title: { de: 'T', en: '' },
        summary: { de: 'S', en: 'S' },
        body: { de: lexical('B'), en: lexical('B') },
      }),
    ).toEqual(['de'])
  })

  it('a German-only guide is listed in German but not English', async () => {
    const guide = await create('only-de', 'published')
    expect((await loadGuides('de')).map((g) => g.slug)).toContain(slug('only-de'))
    expect((await loadGuides('en')).map((g) => g.slug)).not.toContain(slug('only-de'))
    expect(await loadGuide(slug('only-de'), 'de')).not.toBeNull()
    expect(await loadGuide(slug('only-de'), 'en')).toBeNull()
    expect(await loadGuideLanguages(slug('only-de'))).toEqual(['de'])

    await addEnglish(guide.id)
    expect(await loadGuideLanguages(slug('only-de'))).toEqual(['de', 'en'])
    expect((await loadGuides('en')).map((g) => g.slug)).toContain(slug('only-de'))
    expect((await loadGuide(slug('only-de'), 'en'))?.title).toBe('Guide')
  })

  it('a draft guide is in no list', async () => {
    await create('draft', 'draft')
    expect((await loadGuides('de')).map((g) => g.slug)).not.toContain(slug('draft'))
    expect(await loadGuide(slug('draft'), 'de')).toBeNull()
    expect(await loadGuideLanguages(slug('draft'))).toEqual([])
  })

  it('lists the newest publishedAt first', async () => {
    await create('old', 'published', '2020-01-01T00:00:00.000Z')
    await create('new', 'published', '2030-01-01T00:00:00.000Z')
    const slugs = (await loadGuides('de')).map((g) => g.slug)
    expect(slugs.indexOf(slug('new'))).toBeLessThan(slugs.indexOf(slug('old')))
  })

  it('publishing pings the languages the guide has', async () => {
    const guide = await create('ping', 'published')
    const lastCall = () => vi.mocked(pingIndexNow).mock.calls.at(-1)?.[0]
    expect(lastCall()).toHaveLength(1)
    expect(lastCall()?.[0]).toMatch(/\/ratgeber\/test-\d+-ping$/)

    await addEnglish(guide.id)
    expect(lastCall()).toHaveLength(2)
    expect(lastCall()?.[1]).toMatch(/\/en\/guides\/test-\d+-ping$/)
  })

  it('unpublishing pings the languages it had', async () => {
    const guide = await create('unpub', 'published')
    await addEnglish(guide.id)
    vi.mocked(pingIndexNow).mockClear()
    await payload.update({ collection: 'guides', id: guide.id, data: { _status: 'draft' } })
    expect(vi.mocked(pingIndexNow).mock.calls.at(-1)?.[0]).toHaveLength(2)
  })

  it('a draft save on a published guide pings nothing', async () => {
    const guide = await create('draft-save', 'published')
    vi.mocked(pingIndexNow).mockClear()
    await payload.update({
      collection: 'guides',
      id: guide.id,
      draft: true,
      locale: 'de',
      data: { title: 'Neuer Entwurf' },
    })
    expect(pingIndexNow).not.toHaveBeenCalled()
    expect((await loadGuide(slug('draft-save'), 'de'))?.title).toBe('Leitfaden draft-save')
  })

  it('a draft save on a published service pings nothing, and publishing does', async () => {
    vi.mocked(pingIndexNow).mockClear()
    await payload.update({ collection: 'services', id: service.id, draft: true, data: { title: 'Draft title' } })
    expect(pingIndexNow).not.toHaveBeenCalled()
    await payload.update({ collection: 'services', id: service.id, data: { _status: 'published' } })
    expect(pingIndexNow).toHaveBeenCalledTimes(1)
    vi.mocked(pingIndexNow).mockClear()
    await payload.update({ collection: 'services', id: service.id, data: { _status: 'draft' } })
    expect(pingIndexNow).toHaveBeenCalledTimes(1)
  })

  it('saving a draft of a never-published guide pings nothing', async () => {
    await create('quiet', 'draft')
    expect(pingIndexNow).not.toHaveBeenCalled()
  })

  it('logs a failed IndexNow ping as a warning without the key', async () => {
    const previousKey = process.env.INDEXNOW_KEY
    process.env.INDEXNOW_KEY = 'test-indexnow-key-never-logged'
    const warn = vi.spyOn(payload.logger, 'warn').mockImplementation(() => {})
    vi.mocked(pingIndexNow).mockResolvedValueOnce('failed')
    try {
      await create('ping-failed', 'published')
      await vi.waitFor(() =>
        expect(warn).toHaveBeenCalledWith(
          expect.objectContaining({ urls: [expect.stringContaining(slug('ping-failed'))] }),
          expect.stringMatching(/IndexNow/),
        ),
      )
      expect(JSON.stringify(warn.mock.calls)).not.toContain('test-indexnow-key-never-logged')
    } finally {
      warn.mockRestore()
      if (previousKey === undefined) delete process.env.INDEXNOW_KEY
      else process.env.INDEXNOW_KEY = previousKey
    }
  })

  it('lists slim cards: no body, FAQ or sources, and the service as its id', async () => {
    await create('slim', 'published', undefined, {
      faq: [{ question: 'Frage?', answer: lexical('Antwort') }] as Guide['faq'],
      sources: [{ title: 'Quelle', url: 'https://example.com/quelle' }],
    })
    for (const locale of ['de'] as const) {
      const card = (await loadGuides(locale)).find((guide) => guide.slug === slug('slim'))
      expect(card).toBeDefined()
      expect(card).not.toHaveProperty('body')
      expect(card).not.toHaveProperty('faq')
      expect(card).not.toHaveProperty('sources')
      expect(card?.service).toBe(service.id)
      expect(card).toMatchObject({ title: 'Leitfaden slim', summary: 'Zusammenfassung' })
    }
    const [forService] = (await loadGuidesForService(service.id, 'de', 50)).filter(
      (guide) => guide.slug === slug('slim'),
    )
    expect(forService).not.toHaveProperty('body')
    // The chat assistant reads the full text through its own loader.
    const text = (await loadGuideTexts('de')).find((guide) => guide.slug === slug('slim'))
    expect(text?.body).toBeTruthy()
    expect(text?.faq?.[0]?.question).toBe('Frage?')
  })

  it('a guide published only in English is in no German list, page or llms.txt', async () => {
    await createEnglishOnly('only-en')
    expect((await loadGuides('de')).map((g) => g.slug)).not.toContain(slug('only-en'))
    expect(await loadGuide(slug('only-en'), 'de')).toBeNull()
    expect((await loadGuideTexts('de')).map((g) => g.slug)).not.toContain(slug('only-en'))
    expect((await loadGuides('en')).map((g) => g.slug)).toContain(slug('only-en'))
    expect((await loadGuide(slug('only-en'), 'en'))?.title).toBe('English only only-en')
    expect(await loadGuideLanguages(slug('only-en'))).toEqual(['en'])

    const paths = await sitemapPaths()
    expect(paths).toContain(localizedPath('en', guidePath(slug('only-en'))))
    expect(paths).not.toContain(localizedPath('de', guidePath(slug('only-en'))))
    expect(await llms()).not.toContain(slug('only-en'))
  })

  it('a guide hidden from search engines is left out of the sitemap, llms.txt, IndexNow and chat', async () => {
    const hidden = await create('no-index', 'published', undefined, { seo: { noIndex: true } })
    await addEnglish(hidden.id)
    await create('indexed', 'published')
    expect(
      vi.mocked(pingIndexNow).mock.calls.flatMap(([urls]) => urls).filter((url) => url.includes(slug('no-index'))),
    ).toEqual([])

    const paths = await sitemapPaths()
    expect(paths).toContain(localizedPath('de', guidePath(slug('indexed'))))
    expect(paths.filter((path) => path.includes(slug('no-index')))).toEqual([])
    const text = await llms()
    expect(text).toContain(`${siteOrigin()}${localizedPath('de', guidePath(slug('indexed')))}`)
    expect(text).not.toContain(slug('no-index'))
    for (const locale of ['de', 'en'] as const) {
      expect((await loadGuideTexts(locale)).map((g) => g.slug)).not.toContain(slug('no-index'))
    }
    // Website lists keep it, like a hidden service keeps its card: noIndex only asks engines to stay away.
    expect((await loadGuides('de')).map((g) => g.slug)).toContain(slug('no-index'))
  })
})
