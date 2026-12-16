import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { createHash, timingSafeEqual } from 'node:crypto'
import {
  ValidationError,
  type Endpoint,
  type FlattenedField,
  type Payload,
  type PayloadRequest,
  type RichTextField,
} from 'payload'

import { takeRateLimit } from '@/lib/customer-auth/rate-limit'
import { describeIssues, guideDraftInput, type GuideDraftInput } from './guide-draft-input'

/*
 * POST /api/guides/draft: the `guide:draft` script's way in. A leaked token must be able to create
 * unpublished German draft guides and nothing more: no publish, no update, no reads beyond
 * resolving public service and author slugs. Order of checks: switched off → 404, wrong token
 * → 401, rate limit → 429, body → 413/400, slugs → 422, Markdown → 400, then one create.
 */

const MIN_TOKEN_LENGTH = 32
const MAX_BODY_BYTES = 200_000
// The converter slows down sharply on very long lines; real paragraphs are far shorter.
const MAX_LINE_LENGTH = 5000

const reply = (status: number, body: Record<string, unknown>, headers?: Record<string, string>) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

/** The configured token, or null when the endpoint is off (unset, or too short to be safe). */
function configuredToken(payload: Payload): string | null {
  const token = process.env.GUIDE_DRAFT_TOKEN?.trim()
  if (!token) return null
  if (token.length < MIN_TOKEN_LENGTH) {
    payload.logger.warn(
      `GUIDE_DRAFT_TOKEN is shorter than ${MIN_TOKEN_LENGTH} characters, so /api/guides/draft stays off.`,
    )
    return null
  }
  return token
}

const digest = (value: string) => createHash('sha256').update(value).digest()

/**
 * Constant-time check of `Authorization: Bearer <token>`. Both sides are hashed first, so
 * timingSafeEqual always compares equal-length buffers and the time taken says nothing about the
 * token's length. A different length gives a different digest, so it counts as unequal.
 */
function bearerMatches(header: string | null, token: string): boolean {
  const given = /^Bearer +(\S+)$/i.exec(header?.trim() ?? '')?.[1] ?? ''
  return timingSafeEqual(digest(given), digest(token))
}

/** The request body as text, or null when it is larger than MAX_BODY_BYTES. */
async function readBody(req: PayloadRequest): Promise<string | null> {
  if (Number(req.headers.get('content-length')) > MAX_BODY_BYTES) return null
  const reader = req.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks).toString('utf8')
}

async function findId(
  req: PayloadRequest,
  collection: 'authors' | 'guides' | 'services',
  where: Parameters<Payload['find']>[0]['where'],
  draft = false,
): Promise<number | undefined> {
  const { docs } = await req.payload.find({
    collection,
    where,
    draft,
    depth: 0,
    limit: 1,
    pagination: false,
    overrideAccess: true,
    select: { slug: true },
    req,
  })
  return docs[0]?.id
}

/** Resolves the slugs. Only published services and (public) authors count. */
async function resolveSlugs(req: PayloadRequest, input: GuideDraftInput) {
  // Drafts count: `draft: true` finds a guide whose latest version, draft or published, has the slug.
  if (await findId(req, 'guides', { slug: { equals: input.slug } }, true))
    return { error: `A guide with the slug "${input.slug}" already exists.` }
  const service = await findId(req, 'services', {
    slug: { equals: input.serviceSlug },
    _status: { equals: 'published' },
  })
  if (!service) return { error: `No published service has the slug "${input.serviceSlug}".` }
  const author = await findId(req, 'authors', { slug: { equals: input.authorSlug } })
  if (!author) return { error: `No author has the slug "${input.authorSlug}".` }
  return { service, author }
}

function richTextField(fields: FlattenedField[], [name, ...rest]: string[]): RichTextField {
  const field = fields.find((candidate) => candidate.name === name)
  if (field && rest.length && 'flattenedFields' in field)
    return richTextField(field.flattenedFields, rest)
  if (field?.type === 'richText' && !rest.length) return field
  throw new Error(`The guides collection has no rich-text field "${name}".`)
}

// Each pattern scans forward from one start character only, so a hostile body can't make it slow.
const FENCE = /^ {0,3}(?:```|~~~)/m
const INLINE_CODE = /`[^`\n]*`/g
const HTML = /<\/?[a-z][a-z\d-]*(?:\s[^<>]*)?\/?>|<!--/i
const AUTOLINK = /<[a-z][a-z\d+.-]*:[^\s<>]*>/i
const IMAGE = /!\[[^[\]\n]*\]\(/
const OTHER_HEADING = /^ {0,3}(?:#|#{4,6})(?:[ \t]|$)/m
const ANY_HEADING = /^ {0,3}#{1,6}(?:[ \t]|$)/m
// A table row as the converter reads it (Lexical's TABLE_ROW_REG_EXP).
const TABLE_ROW = /^\|[^\n]*\|[ \t]?$/m
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/m

/**
 * Markdown this import refuses: lines long enough to make the converter slow, and what the
 * editor has no node for, which the converter would keep as literal text (src/collections/
 * Guides.ts). Inline code may contain anything. The body allows ## and ### headings and tables;
 * FAQ answers allow neither.
 */
function unsupportedMarkdown(markdown: string, kind: 'body' | 'answer'): string | null {
  if (markdown.split('\n').some((line) => line.length > MAX_LINE_LENGTH))
    return `lines may have at most ${MAX_LINE_LENGTH} characters.`
  if (FENCE.test(markdown)) return 'code blocks are not supported. Use inline `code`.'
  const text = markdown.replace(INLINE_CODE, '')
  if (HTML.test(text)) return 'raw HTML is not supported. Use Markdown only.'
  if (AUTOLINK.test(text)) return 'write links as [text](https://…).'
  if (IMAGE.test(text)) return 'images are not supported. Add them in the admin.'
  if (RULE.test(text)) return 'horizontal rules are not supported. Use a ## heading instead.'
  if (kind === 'body') {
    if (OTHER_HEADING.test(text)) return 'use only ## and ### headings. The title is the H1.'
  } else {
    if (ANY_HEADING.test(text)) return 'answers have no headings. Use paragraphs and lists.'
    if (TABLE_ROW.test(text)) return 'answers have no tables. Use a list.'
  }
  return null
}

class UnsupportedMarkdown extends Error {}

/** Converts every Markdown field, or throws UnsupportedMarkdown before anything is stored. */
function convertMarkdown(req: PayloadRequest, input: GuideDraftInput) {
  const fields = req.payload.collections.guides.config.flattenedFields
  const bodyConfig = editorConfigFactory.fromField({ field: richTextField(fields, ['body']) })
  const answerConfig = editorConfigFactory.fromField({
    field: richTextField(fields, ['faq', 'answer']),
  })
  const convert = (
    path: string,
    markdown: string,
    editorConfig: typeof bodyConfig,
    kind: 'body' | 'answer',
  ) => {
    const problem = unsupportedMarkdown(markdown, kind)
    if (problem) throw new UnsupportedMarkdown(`${path}: ${problem}`)
    let state: ReturnType<typeof convertMarkdownToLexical> | undefined
    try {
      state = convertMarkdownToLexical({ editorConfig, markdown })
    } catch (error) {
      req.payload.logger.warn({ err: error, path }, 'Guide draft Markdown could not be converted')
    }
    // Lexical catches an error inside the conversion itself, logs it and returns an empty
    // document. The Markdown is never empty here, so an empty result means the conversion failed.
    if (!state?.root.children.length)
      throw new UnsupportedMarkdown(`${path}: the Markdown could not be converted.`)
    return state
  }
  return {
    body: convert('bodyMarkdown', input.bodyMarkdown, bodyConfig, 'body'),
    faq: input.faq?.map(({ question, answerMarkdown }, index) => ({
      question,
      answer: convert(`faq[${index}].answerMarkdown`, answerMarkdown, answerConfig, 'answer'),
    })),
  }
}

export const guideDraftEndpoint: Endpoint = {
  path: '/draft',
  method: 'post',
  handler: async (req) => {
    const token = configuredToken(req.payload)
    if (!token) return new Response(null, { status: 404 })
    if (!bearerMatches(req.headers.get('authorization'), token))
      return reply(401, { error: 'Unauthorized.' }, { 'WWW-Authenticate': 'Bearer' })

    try {
      if (!(await takeRateLimit(req.payload, 'guide-draft', 20, 3600)))
        return reply(429, { error: 'Too many drafts. Try again within the hour.' })

      const text = await readBody(req)
      if (text === null)
        return reply(413, { error: `The draft is larger than ${MAX_BODY_BYTES / 1000} KB.` })
      let json: unknown
      try {
        json = JSON.parse(text)
      } catch {
        return reply(400, { error: 'Send the draft as JSON.' })
      }
      const parsed = guideDraftInput.safeParse(json)
      if (!parsed.success)
        return reply(400, {
          error: 'The draft is invalid.',
          issues: describeIssues(parsed.error, json),
        })
      const input = parsed.data

      const slugs = await resolveSlugs(req, input)
      if ('error' in slugs) return reply(422, { error: slugs.error })

      let markdown: ReturnType<typeof convertMarkdown>
      try {
        markdown = convertMarkdown(req, input)
      } catch (error) {
        if (error instanceof UnsupportedMarkdown) return reply(400, { error: error.message })
        throw error
      }

      const guide = await req.payload.create({
        collection: 'guides',
        locale: 'de',
        draft: true,
        overrideAccess: true,
        depth: 0,
        req,
        data: {
          slug: input.slug,
          title: input.title,
          summary: input.summary,
          body: markdown.body,
          service: slugs.service,
          author: slugs.author,
          templateUrl: input.templateUrl || undefined,
          faq: markdown.faq,
          sources: input.sources,
          seo: input.seo,
          _status: 'draft',
        },
      })
      req.payload.logger.info(
        { id: guide.id, slug: guide.slug },
        'Guide draft created through /api/guides/draft',
      )
      const { serverURL, routes } = req.payload.config
      return reply(201, {
        id: guide.id,
        adminUrl: `${serverURL}${routes.admin}/collections/guides/${guide.id}`,
      })
    } catch (error) {
      // A slug taken between the check and the insert lands here as a unique-field error.
      if (error instanceof ValidationError)
        return reply(422, {
          error: 'The guide could not be saved.',
          issues: error.data.errors.map(({ path, message }) => `${path}: ${message}`),
        })
      req.payload.logger.error({ err: error }, 'Guide draft import failed')
      return reply(500, { error: 'Could not save the draft.' })
    }
  },
}
