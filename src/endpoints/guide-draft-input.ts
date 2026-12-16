import { z } from 'zod'

import { validateN8nTemplateUrl } from '@/fields/n8n-template'
import { isSlug } from '@/fields/slug'

/*
 * The body of POST /api/guides/draft. Kept free of Payload imports so the `guide:draft` script
 * can check a draft file before sending it.
 *
 * Drafts skip Payload's field validation, so this schema is the only check on what gets stored.
 * Its limits match the guides fields. Every object is strict: a key it doesn't list, such as
 * `_status`, `publishedAt`, `id` or `seo.noIndex`, rejects the whole request.
 */

const text = (max: number) => z.string().trim().min(1).max(max)

const slug = z.string().refine(isSlug, 'Use lowercase letters (a–z), numbers and single hyphens.')

const httpsUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => {
    try {
      const url = new URL(value)
      return url.protocol === 'https:' && !url.username && !url.password
    } catch {
      return false
    }
  }, 'Use a full URL that starts with https://.')

export const guideDraftInput = z.strictObject({
  slug,
  title: text(120),
  summary: text(320),
  bodyMarkdown: text(60_000),
  serviceSlug: slug,
  authorSlug: slug,
  templateUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (value) => validateN8nTemplateUrl(value) === true,
      'Use an n8n template URL such as https://n8n.io/workflows/1234.',
    )
    .optional(),
  faq: z
    .array(z.strictObject({ question: text(200), answerMarkdown: text(4000) }))
    .max(12)
    .optional(),
  sources: z
    .array(z.strictObject({ title: text(200), url: httpsUrl }))
    .max(20)
    .optional(),
  seo: z.strictObject({ title: text(70).optional(), description: text(320).optional() }).optional(),
})

export type GuideDraftInput = z.infer<typeof guideDraftInput>

const formatPath = (path: PropertyKey[]) =>
  path.reduce<string>(
    (out, part) =>
      typeof part === 'number' ? `${out}[${part}]` : out ? `${out}.${String(part)}` : String(part),
    '',
  )

function valueAt(input: unknown, path: PropertyKey[]): unknown {
  let value = input
  for (const part of path) {
    if (value === null || typeof value !== 'object') return undefined
    value = (value as Record<PropertyKey, unknown>)[part]
  }
  return value
}

/** One line per problem, naming the key: `seo.noIndex: unknown key`, `title: is missing`. */
export function describeIssues(error: z.ZodError, input: unknown): string[] {
  return error.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys')
      return issue.keys.map((key) => `${formatPath([...issue.path, key])}: unknown key`)
    const at = formatPath(issue.path) || 'body'
    if (
      issue.code === 'invalid_type' &&
      issue.path.length &&
      valueAt(input, issue.path) === undefined
    )
      return [`${at}: is missing`]
    return [`${at}: ${issue.message}`]
  })
}
