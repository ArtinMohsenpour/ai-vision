// @vitest-environment node
import { sql } from '@payloadcms/db-postgres'
import { editorConfigFactory } from '@payloadcms/richtext-lexical'
import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  getPayload,
  handleEndpoints,
  type FlattenedField,
  type Payload,
  type RichTextField,
} from 'payload'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest'

import config from '@/payload.config'
import type { Author, Service } from '@/payload-types'
import { runGuideDraft } from '../../scripts/guide-draft/cli'
import { parseDraftFile } from '../../scripts/guide-draft/parse'

let payload: Payload
let logged: Record<'info' | 'warn' | 'error', MockInstance>
let author: Author
let service: Service
const stamp = randomUUID().slice(0, 8)
const token = randomBytes(32).toString('hex')
const previousToken = process.env.GUIDE_DRAFT_TOKEN
const guideSlug = (label: string) => `test-draft-${stamp}-${label}`

/** The rate-limit row of the endpoint's fixed bucket (see takeRateLimit). */
const bucket = () => createHmac('sha256', payload.secret).update('guide-draft').digest('hex')
const resetRateLimit = () =>
  payload.db.drizzle.execute(sql`DELETE FROM rheino_auth.rate_limits WHERE bucket = ${bucket()}`)

const validBody = (label: string) => ({
  slug: guideSlug(label),
  title: `Testratgeber ${label}`,
  summary: 'Eine Testzusammenfassung ohne echte Inhalte.',
  bodyMarkdown: 'Ein Absatz für den Test.',
  serviceSlug: service.slug,
  authorSlug: author.slug,
  templateUrl: 'https://n8n.io/workflows/1234-test-template',
  faq: [{ question: 'Testfrage?', answerMarkdown: 'Eine **Testantwort**.' }],
  sources: [{ title: 'Testquelle', url: 'https://example.com/source' }],
  seo: { title: 'Test-SEO-Titel', description: 'Test-SEO-Beschreibung.' },
})

/** A POST to /api/guides/draft, as the website's `/api` route handles it. */
async function postDraft(
  body: unknown,
  authorization: string | null = `Bearer ${token}`,
  query = '',
) {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (authorization !== null) headers.set('Authorization', authorization)
  const response = await handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api/guides/draft${query}`, {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  })
  return { status: response.status, json: await response.json().catch(() => null) }
}

const guideCount = async () => (await payload.count({ collection: 'guides' })).totalDocs
const versionCount = async () => (await payload.countVersions({ collection: 'guides' })).totalDocs

/** A one-paragraph Lexical body for a guide created directly in a test. */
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
        version: 1,
        children: [
          { type: 'text', text, version: 1, detail: 0, format: 0, mode: 'normal', style: '' },
        ],
      },
    ],
  },
})

type Node = { type?: string; tag?: string; children?: Node[] }
const nodes = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(nodes)]

describe('guide draft endpoint', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    // The endpoint logs each draft it creates; keep the test output clean and check the calls.
    logged = {
      info: vi.spyOn(payload.logger, 'info').mockImplementation(() => {}),
      warn: vi.spyOn(payload.logger, 'warn').mockImplementation(() => {}),
      error: vi.spyOn(payload.logger, 'error').mockImplementation(() => {}),
    }
    process.env.GUIDE_DRAFT_TOKEN = token
    await resetRateLimit()
    author = await payload.create({
      collection: 'authors',
      data: {
        name: 'Test Author',
        slug: `test-draft-author-${stamp}`,
        role: 'Tester',
        bio: 'Fake bio.',
      },
    })
    service = await payload.create({
      collection: 'services',
      data: {
        slug: `test-draft-service-${stamp}`,
        title: 'Test service',
        summary: 'Test summary',
        sortOrder: 999,
        _status: 'published',
      },
    })
  })

  beforeEach(async () => {
    process.env.GUIDE_DRAFT_TOKEN = token
    await resetRateLimit()
  })

  afterAll(async () => {
    vi.restoreAllMocks()
    if (previousToken === undefined) delete process.env.GUIDE_DRAFT_TOKEN
    else process.env.GUIDE_DRAFT_TOKEN = previousToken
    await resetRateLimit()
    await payload.delete({ collection: 'guides', where: { slug: { like: `test-draft-${stamp}` } } })
    await payload.delete({ collection: 'services', where: { slug: { equals: service.slug } } })
    await payload.delete({ collection: 'authors', where: { slug: { equals: author.slug } } })
  })

  it('creates an unpublished German draft with the right token', async () => {
    const before = await guideCount()
    const { status, json } = await postDraft(validBody('valid'))
    expect(status).toBe(201)
    // Drafts count too, so the "nothing created" checks below would see a stray row.
    expect(await guideCount()).toBe(before + 1)
    expect(json.adminUrl).toMatch(new RegExp(`/admin/collections/guides/${json.id}$`))

    const guide = await payload.findByID({
      collection: 'guides',
      id: json.id,
      draft: true,
      locale: 'de',
      depth: 0,
    })
    expect(guide._status).toBe('draft')
    expect(guide.publishedAt ?? null).toBeNull()
    expect(guide.slug).toBe(guideSlug('valid'))
    expect(guide.title).toBe('Testratgeber valid')
    expect(guide.summary).toBe('Eine Testzusammenfassung ohne echte Inhalte.')
    expect(nodes(guide.body.root as Node).some((node) => node.type === 'paragraph')).toBe(true)
    expect(guide.service).toBe(service.id)
    expect(guide.author).toBe(author.id)
    expect(guide.templateUrl).toBe('https://n8n.io/workflows/1234-test-template')
    expect(guide.faq?.[0]?.question).toBe('Testfrage?')
    expect(guide.faq?.[0]?.answer.root.children.length).toBeGreaterThan(0)
    expect(guide.sources?.[0]).toMatchObject({
      title: 'Testquelle',
      url: 'https://example.com/source',
    })
    expect(guide.seo?.title).toBe('Test-SEO-Titel')
    expect(guide.seo?.noIndex ?? false).toBe(false)

    // German only: no English content, and nothing published.
    const english = await payload.findByID({
      collection: 'guides',
      id: json.id,
      draft: true,
      locale: 'en',
      fallbackLocale: false,
      depth: 0,
    })
    expect(english.title ?? null).toBeNull()
    const published = await payload.find({
      collection: 'guides',
      where: { and: [{ id: { equals: json.id } }, { _status: { equals: 'published' } }] },
    })
    expect(published.totalDocs).toBe(0)
    expect(logged.info).toHaveBeenCalledWith(
      expect.objectContaining({ id: json.id, slug: guideSlug('valid') }),
      expect.any(String),
    )
  })

  it('stores German content even when the URL asks for another locale', async () => {
    const { status, json } = await postDraft(
      validBody('locale'),
      undefined,
      '?locale=en&draft=false',
    )
    expect(status).toBe(201)
    const read = (locale: 'de' | 'en') =>
      payload.findByID({
        collection: 'guides',
        id: json.id,
        draft: true,
        locale,
        fallbackLocale: false,
      })
    expect((await read('de')).title).toBe('Testratgeber locale')
    expect((await read('en')).title ?? null).toBeNull()
    expect((await read('de'))._status).toBe('draft')
  })

  it.each([
    ['a missing header', null],
    ['the wrong token', `Bearer ${randomBytes(32).toString('hex')}`],
    ['a token of another length', `Bearer ${token}0`],
    ['a shorter token', `Bearer ${token.slice(0, 10)}`],
    ['another scheme', `Basic ${token}`],
  ])('answers 401 for %s', async (_, authorization) => {
    const before = await guideCount()
    const { status } = await postDraft(validBody('unauthorized'), authorization)
    expect(status).toBe(401)
    expect(await guideCount()).toBe(before)
  })

  it('answers 404 when GUIDE_DRAFT_TOKEN is unset', async () => {
    delete process.env.GUIDE_DRAFT_TOKEN
    expect((await postDraft(validBody('unset'))).status).toBe(404)
    process.env.GUIDE_DRAFT_TOKEN = ''
    expect((await postDraft(validBody('unset'), 'Bearer ')).status).toBe(404)
  })

  it('answers 404 when GUIDE_DRAFT_TOKEN is too short to be safe', async () => {
    process.env.GUIDE_DRAFT_TOKEN = 'short-token'
    expect((await postDraft(validBody('short'), 'Bearer short-token')).status).toBe(404)
    expect(logged.warn).toHaveBeenCalledWith(expect.stringContaining('GUIDE_DRAFT_TOKEN'))
  })

  it('answers 429 once the hourly limit is used up', async () => {
    await payload.db.drizzle.execute(sql`
      INSERT INTO rheino_auth.rate_limits (bucket, attempts, expires_at)
      VALUES (${bucket()}, 20, now() + interval '1 hour')
    `)
    const before = await guideCount()
    expect((await postDraft(validBody('limited'))).status).toBe(429)
    expect(await guideCount()).toBe(before)
  })

  it.each([
    ['_status', { _status: 'published' }],
    ['publishedAt', { publishedAt: '2026-01-01T00:00:00.000Z' }],
    ['id', { id: 999_999 }],
    ['seo.noIndex', { seo: { title: 'Test', noIndex: true } }],
    ['an FAQ answer as Lexical', { faq: [{ question: 'Test?', answer: { root: {} } }] }],
    ['reviewedAt', { reviewedAt: '2026-01-01T00:00:00.000Z' }],
  ])('rejects a body that sets %s with 400 and creates nothing', async (_, extra) => {
    const before = await guideCount()
    const { status, json } = await postDraft({ ...validBody('extra'), ...extra })
    expect(status).toBe(400)
    expect(json.error).toBeTruthy()
    expect(await guideCount()).toBe(before)
  })

  it.each([
    ['an invalid slug', { slug: 'Not A Slug' }],
    ['an empty title', { title: '' }],
    ['a long title', { title: 'x'.repeat(121) }],
    ['an http source', { sources: [{ title: 'Test', url: 'http://example.com' }] }],
    ['a foreign template URL', { templateUrl: 'https://example.com/workflows/1' }],
    [
      'too many FAQ entries',
      { faq: Array.from({ length: 13 }, () => ({ question: 'Q?', answerMarkdown: 'A.' })) },
    ],
    ['a long SEO title', { seo: { title: 'x'.repeat(71) } }],
  ])('rejects %s with 400', async (_, change) => {
    const before = await guideCount()
    expect((await postDraft({ ...validBody('invalid'), ...change })).status).toBe(400)
    expect(await guideCount()).toBe(before)
  })

  it('rejects a __proto__ key with 400', async () => {
    const before = await guideCount()
    const body = JSON.stringify(validBody('proto')).replace(
      /^\{/,
      '{"__proto__":{"_status":"published","publishedAt":"2026-01-01T00:00:00.000Z"},',
    )
    expect((await postDraft(body)).status).toBe(400)
    expect(await guideCount()).toBe(before)
  })

  it('rejects a body that is not JSON with 400', async () => {
    expect((await postDraft('{"slug":')).status).toBe(400)
    expect((await postDraft('[]')).status).toBe(400)
  })

  it('rejects an oversized body with 413', async () => {
    const before = await guideCount()
    const body = { ...validBody('huge'), bodyMarkdown: 'x'.repeat(300_000) }
    expect((await postDraft(body)).status).toBe(413)
    expect(await guideCount()).toBe(before)
  })

  it('answers 422 for an unknown author or service slug and creates nothing', async () => {
    const before = await guideCount()
    const author = await postDraft({
      ...validBody('no-author'),
      authorSlug: `missing-author-${stamp}`,
    })
    expect(author.status).toBe(422)
    expect(author.json.error).toMatch(/author/i)
    const service = await postDraft({
      ...validBody('no-service'),
      serviceSlug: `missing-service-${stamp}`,
    })
    expect(service.status).toBe(422)
    expect(service.json.error).toMatch(/service/i)
    expect(await guideCount()).toBe(before)
  })

  it('answers 422 when the slug already exists, even as a draft', async () => {
    expect((await postDraft(validBody('twice'))).status).toBe(201)
    const before = await guideCount()
    const second = await postDraft({ ...validBody('twice'), title: 'Another test title' })
    expect(second.status).toBe(422)
    expect(second.json.error).toMatch(/slug/i)
    expect(await guideCount()).toBe(before)
  })

  it('answers 422 for the slug of a published guide whose newer draft has another slug', async () => {
    // The draft check finds latest versions; the unique slug of the published row still blocks.
    const slug = guideSlug('renamed')
    const existing = await payload.create({
      collection: 'guides',
      locale: 'de',
      data: {
        slug,
        title: 'Test guide',
        summary: 'Test summary',
        body: lexical('Test body'),
        service: service.id,
        author: author.id,
        _status: 'published',
      },
    })
    await payload.update({
      collection: 'guides',
      id: existing.id,
      locale: 'de',
      draft: true,
      data: { slug: guideSlug('renamed-draft'), _status: 'draft' },
    })
    const [guides, versions] = [await guideCount(), await versionCount()]
    const { status, json } = await postDraft(validBody('renamed'))
    expect(status).toBe(422)
    expect(json.issues.join(' ')).toMatch(/slug/)
    expect([await guideCount(), await versionCount()]).toEqual([guides, versions])
  })

  it('answers 500 without details when saving fails unexpectedly', async () => {
    const create = vi
      .spyOn(payload, 'create')
      .mockRejectedValueOnce(new Error('internal detail 42'))
    try {
      const { status, json } = await postDraft(validBody('broken'))
      expect(status).toBe(500)
      expect(JSON.stringify(json)).not.toContain('internal detail')
      expect(logged.error).toHaveBeenCalled()
    } finally {
      create.mockRestore()
    }
  })

  it('converts headings, lists, links, tables and inline code to Lexical', async () => {
    const bodyMarkdown = [
      '## Testüberschrift',
      '',
      'Ein Absatz mit `inline code` und einem [Testlink](https://example.com/test).',
      '',
      '### Unterüberschrift',
      '',
      '- Punkt eins',
      '- Punkt zwei',
      '',
      '| Spalte A | Spalte B |',
      '| --- | --- |',
      '| 1 | 2 |',
    ].join('\n')
    const { status, json } = await postDraft({ ...validBody('markdown'), bodyMarkdown })
    expect(status).toBe(201)
    const guide = await payload.findByID({
      collection: 'guides',
      id: json.id,
      draft: true,
      locale: 'de',
    })
    const all = nodes(guide.body.root as Node)
    expect(all.some((node) => node.type === 'heading' && node.tag === 'h2')).toBe(true)
    expect(all.some((node) => node.type === 'heading' && node.tag === 'h3')).toBe(true)
    expect(all.some((node) => node.type === 'list')).toBe(true)
    expect(all.some((node) => node.type === 'link')).toBe(true)
    expect(all.some((node) => node.type === 'table')).toBe(true)
    expect(JSON.stringify(guide.body)).toContain('inline code')
  })

  it.each([
    ['raw HTML', 'Ein Absatz.\n\n<div>roh</div>'],
    ['an HTML comment', 'Text <!-- versteckt -->'],
    ['an image', '![Bild](https://example.com/bild.png)'],
    ['a fenced code block', '```js\nconst x = 1\n```'],
    ['an H1 heading', '# Zu groß'],
    ['an H4 heading', '#### Zu klein'],
    // Long lines make the converter slow; real paragraphs are far shorter.
    ['a line over 5000 characters', `Ein Absatz ${'x'.repeat(5000)}`],
  ])('rejects %s in the body with 400 and stores nothing', async (_, bodyMarkdown) => {
    const before = await guideCount()
    const { status, json } = await postDraft({ ...validBody('unsupported'), bodyMarkdown })
    expect(status).toBe(400)
    expect(json.error).toBeTruthy()
    expect(await guideCount()).toBe(before)
  })

  it('rejects Markdown the converter fails on, instead of saving an empty body', async () => {
    // Lexical catches its own error (here a stack overflow), logs it and returns an empty document.
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const before = await guideCount()
      const lines = Array.from({ length: 20 }, () => '*'.repeat(2999)).join('\n')
      const { status, json } = await postDraft({ ...validBody('broken-md'), bodyMarkdown: lines })
      expect(status).toBe(400)
      expect(json.error).toMatch(/bodyMarkdown/)
      expect(await guideCount()).toBe(before)
    } finally {
      consoleError.mockRestore()
    }
  })

  it('rejects raw HTML in an FAQ answer with 400', async () => {
    const before = await guideCount()
    const faq = [{ question: 'Testfrage?', answerMarkdown: 'Antwort <script>alert(1)</script>' }]
    expect((await postDraft({ ...validBody('faq-html'), faq })).status).toBe(400)
    expect(await guideCount()).toBe(before)
  })

  it.each([
    ['a ## heading', 'Kurze Antwort.\n\n## Zwischentitel'],
    ['an H1 heading', '# Zu groß'],
    ['a ### heading', '### Unterpunkt'],
    ['a table', '| A | B |\n| --- | --- |\n| 1 | 2 |'],
  ])('rejects %s in an FAQ answer with 400 and stores nothing', async (_, answerMarkdown) => {
    const before = await guideCount()
    const faq = [{ question: 'Testfrage?', answerMarkdown }]
    const { status, json } = await postDraft({ ...validBody('faq-structure'), faq })
    expect(status).toBe(400)
    expect(json.error).toMatch(/faq\[0\]\.answerMarkdown/)
    expect(await guideCount()).toBe(before)
  })

  it.each([
    ['in the body', { bodyMarkdown: 'Erster Absatz.\n\n---\n\nZweiter Absatz.' }],
    ['in an FAQ answer', { faq: [{ question: 'Testfrage?', answerMarkdown: 'Eins.\n\n***\n\nZwei.' }] }],
  ])('rejects a horizontal rule %s with 400', async (_, change) => {
    const before = await guideCount()
    expect((await postDraft({ ...validBody('rule'), ...change })).status).toBe(400)
    expect(await guideCount()).toBe(before)
  })

  it('converts lists, links, quotes and inline code in an FAQ answer', async () => {
    const answerMarkdown = [
      'Eine Antwort mit `inline code` und einem [Testlink](https://example.com/test).',
      '',
      '- Punkt eins',
      '- Punkt zwei',
      '',
      '> Ein Testzitat.',
    ].join('\n')
    const faq = [{ question: 'Testfrage?', answerMarkdown }]
    const { status, json } = await postDraft({ ...validBody('faq-markdown'), faq })
    expect(status).toBe(201)
    const guide = await payload.findByID({
      collection: 'guides',
      id: json.id,
      draft: true,
      locale: 'de',
    })
    const all = nodes(guide.faq?.[0]?.answer.root as Node)
    expect(all.some((node) => node.type === 'list')).toBe(true)
    expect(all.some((node) => node.type === 'link')).toBe(true)
    expect(all.some((node) => node.type === 'quote')).toBe(true)
    expect(JSON.stringify(guide.faq?.[0]?.answer)).toContain('inline code')
  })

  it('allows HTML-like text inside inline code', async () => {
    const bodyMarkdown = 'Der Knoten gibt `<div>` aus, und 3 < 4 gilt.'
    expect((await postDraft({ ...validBody('inline-html'), bodyMarkdown })).status).toBe(201)
  })
})

describe('guide editors', () => {
  /** The guides collection's rich-text field at a path, e.g. ['faq', 'answer']. */
  function field(fields: FlattenedField[], [name, ...rest]: string[]): RichTextField {
    const found = fields.find((candidate) => candidate.name === name)
    if (found && rest.length && 'flattenedFields' in found) return field(found.flattenedFields, rest)
    if (found?.type === 'richText' && !rest.length) return found
    throw new Error(`No rich-text field ${name}`)
  }
  const editor = async (path: string[]) => {
    const payload = await getPayload({ config: await config })
    const { resolvedFeatureMap } = editorConfigFactory.fromField({
      field: field(payload.collections.guides.config.flattenedFields, path),
    })
    const props = (key: string) =>
      resolvedFeatureMap.get(key)?.sanitizedServerFeatureProps as Record<string, unknown>
    return { keys: [...resolvedFeatureMap.keys()].sort(), props }
  }
  const shared = [
    'blockquote',
    'bold',
    'inlineCode',
    'italic',
    'link',
    'orderedList',
    'paragraph',
    'toolbarFixed',
    'toolbarInline',
    'unorderedList',
    'upload',
  ]

  it('the body offers only what the guide page renders', async () => {
    const { keys, props } = await editor(['body'])
    expect(keys).toEqual([...shared, 'experimental_table', 'heading'].sort())
    // The title is the H1; no relationship blocks, no internal links, images from media only.
    expect(props('heading').enabledHeadingSizes).toEqual(['h2', 'h3'])
    expect(props('link').enabledCollections).toEqual([])
    expect(props('upload').enabledCollections).toEqual(['media'])
  })

  it('FAQ answers have no headings and no tables', async () => {
    const { keys, props } = await editor(['faq', 'answer'])
    expect(keys).toEqual(shared)
    expect(props('link').enabledCollections).toEqual([])
    expect(props('upload').enabledCollections).toEqual(['media'])
  })
})

describe('parseDraftFile', () => {
  const fixture = [
    '---',
    '# A comment line',
    'slug: test-entwurf',
    'title: "Testentwurf: alle Felder"',
    "summary: 'Eine Zusammenfassung mit ''Zitat''.'",
    'serviceSlug: test-service',
    'authorSlug: test-author',
    'templateUrl: https://n8n.io/workflows/1234',
    'seo:',
    '  title: Test-SEO',
    '  description: Test-Beschreibung.',
    'faq:',
    '  - question: Erste Frage?',
    '    answerMarkdown: Erste Antwort.',
    '  - question: Zweite Frage?',
    '    answerMarkdown: |',
    '      Zweite Antwort, Absatz eins.',
    '',
    '      - Punkt',
    'sources:',
    '  - title: Testquelle',
    '    url: https://example.com/quelle',
    '---',
    '',
    '## Einleitung',
    '',
    'Der Text.',
  ].join('\n')

  it('parses a draft with every key', () => {
    expect(parseDraftFile(fixture)).toEqual({
      slug: 'test-entwurf',
      title: 'Testentwurf: alle Felder',
      summary: "Eine Zusammenfassung mit 'Zitat'.",
      serviceSlug: 'test-service',
      authorSlug: 'test-author',
      templateUrl: 'https://n8n.io/workflows/1234',
      seo: { title: 'Test-SEO', description: 'Test-Beschreibung.' },
      faq: [
        { question: 'Erste Frage?', answerMarkdown: 'Erste Antwort.' },
        { question: 'Zweite Frage?', answerMarkdown: 'Zweite Antwort, Absatz eins.\n\n- Punkt' },
      ],
      sources: [{ title: 'Testquelle', url: 'https://example.com/quelle' }],
      bodyMarkdown: '## Einleitung\n\nDer Text.',
    })
  })

  it('rejects an unknown front-matter key and names it', () => {
    expect(() =>
      parseDraftFile(
        fixture.replace('slug: test-entwurf', 'slug: test-entwurf\nstatus: published'),
      ),
    ).toThrow(/"status"/)
    expect(() =>
      parseDraftFile(fixture.replace('  title: Test-SEO', '  title: Test-SEO\n  noIndex: true')),
    ).toThrow(/seo\.noIndex/)
  })

  it('rejects a missing title', () => {
    expect(() => parseDraftFile(fixture.replace(/^title: .*\n/m, ''))).toThrow(/title/)
  })

  it('rejects a file without front matter', () => {
    expect(() => parseDraftFile('## Nur Text')).toThrow(/front matter/i)
  })
})

describe('guide:draft script', () => {
  let dir: string
  let file: string
  const goodToken = randomBytes(32).toString('hex')

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'guide-draft-'))
    file = path.join(dir, 'draft.md')
    await writeFile(
      file,
      [
        '---',
        'slug: test-entwurf',
        'title: Testentwurf',
        'summary: Test.',
        'serviceSlug: test-service',
        'authorSlug: test-author',
        '---',
        'Text.',
      ].join('\n'),
    )
  })

  afterAll(() => rm(dir, { recursive: true, force: true }))

  /** Runs the script with a fake fetch and returns its exit code and everything it printed. */
  async function run(token: string | undefined, fetchImpl: typeof fetch = vi.fn()) {
    const output: string[] = []
    const code = await runGuideDraft(
      [file],
      { GUIDE_DRAFT_TOKEN: token },
      { fetch: fetchImpl, log: (line) => output.push(line), error: (line) => output.push(line) },
    )
    return { code, output: output.join('\n') }
  }

  it.each([
    ['a line break', `${'a'.repeat(20)}\n${'b'.repeat(20)}`],
    ['a carriage return', `${'c'.repeat(20)}\r${'d'.repeat(20)}`],
    ['a NUL byte', `${'e'.repeat(20)}\u0000${'f'.repeat(20)}`],
    ['an inner space', `${'g'.repeat(20)} ${'h'.repeat(20)}`],
    ['fewer than 32 characters', 'short-test-token-9'],
  ])('refuses a token with %s and never prints it', async (_, token) => {
    const fetchImpl = vi.fn<typeof fetch>()
    const { code, output } = await run(token, fetchImpl)
    expect(code).toBe(1)
    expect(output).toMatch(/GUIDE_DRAFT_TOKEN/)
    expect(fetchImpl).not.toHaveBeenCalled()
    for (const part of token.split(/[\s\u0000]/)) expect(output).not.toContain(part)
    expect(output).not.toContain(String(token.length))
    expect(output).not.toMatch(/endpoint is off/)
  })

  it('asks for the token when it is unset', async () => {
    const { code, output } = await run(undefined)
    expect(code).toBe(1)
    expect(output).toMatch(/Set GUIDE_DRAFT_TOKEN/)
  })

  it('sends a valid token and prints only the admin URL', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json(
        { id: 1, adminUrl: 'http://localhost:3000/admin/collections/guides/1' },
        { status: 201 },
      ),
    )
    const { code, output } = await run(goodToken, fetchImpl)
    expect(code).toBe(0)
    expect(output).toBe(
      'Draft saved (unpublished): http://localhost:3000/admin/collections/guides/1',
    )
    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe('http://localhost:3000/api/guides/draft')
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${goodToken}`)
  })

  it('removes the token from any error it prints', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      throw new TypeError(`Request failed for Bearer ${goodToken}`, {
        cause: new Error(`header ${goodToken} rejected`),
      })
    })
    const { code, output } = await run(goodToken, fetchImpl)
    expect(code).toBe(1)
    expect(output).not.toContain(goodToken)
    expect(output).toContain('Request failed')
  })

  it('removes the token from what the target answers', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json({ error: `echo ${goodToken}`, issues: [`x ${goodToken}`] }, { status: 400 }),
    )
    const { code, output } = await run(goodToken, fetchImpl)
    expect(code).toBe(1)
    expect(output).toContain('The target answered 400')
    expect(output).not.toContain(goodToken)
  })
})
