import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'

import type { Guide } from '@/payload-types'
import type { WebsiteLocale } from '@/lib/pages'

const LOCALES: WebsiteLocale[] = ['de', 'en']

/** Internal path of a guide. German public URLs translate it at the edge (src/i18n/paths.ts). */
export const guidePath = (slug: string) => `/guides/${slug}`

const time = (value: string) => new Date(value).getTime()

/**
 * The dates of a guide. `updated` is the review date, only when it is after publishing (the
 * publish date can be edited). `modified` (structured data) is that review date, otherwise the
 * last save, and never earlier than the publish date.
 */
export function guideDates(guide: Pick<Guide, 'publishedAt' | 'reviewedAt' | 'updatedAt'>) {
  const published = guide.publishedAt || null
  const updated =
    guide.reviewedAt && (!published || time(guide.reviewedAt) > time(published))
      ? guide.reviewedAt
      : null
  const saved = published && time(guide.updatedAt) < time(published) ? published : guide.updatedAt
  return { published, updated, modified: updated ?? saved }
}

/**
 * Whether search engines and AI tools may be pointed at a guide: its SEO "Hide from search engines"
 * is off. Hidden guides stay out of the sitemap, llms.txt, IndexNow and the chat assistant; the
 * website's own lists still show them, as they do hidden pages and services.
 */
export const indexable = (guide: { seo?: { noIndex?: boolean | null } | null }) =>
  !guide.seo?.noIndex

const filled = (text: unknown) => typeof text === 'string' && text.trim().length > 0

const bodyText = (body: unknown) =>
  body && typeof body === 'object'
    ? convertLexicalToPlaintext({ data: body as SerializedEditorState })
    : ''

/** A guide exists in a language only when its title, summary and body all have text. */
export function hasLanguage(guide: Pick<Guide, 'title' | 'summary' | 'body'>): boolean {
  return filled(guide.title) && filled(guide.summary) && filled(bodyText(guide.body))
}

type Localized<T> = { [K in keyof T]?: Partial<Record<WebsiteLocale, T[K]>> | T[K] | null }

/** Languages of a guide read with `locale: 'all'`: every locale where `hasLanguage` holds. */
export function guideLanguages(
  guide: Localized<Pick<Guide, 'title' | 'summary' | 'body'>>,
): WebsiteLocale[] {
  return LOCALES.filter((locale) => {
    const pick = (value: unknown) =>
      value && typeof value === 'object' && locale in (value as object)
        ? (value as Record<string, unknown>)[locale]
        : undefined
    return hasLanguage({
      title: pick(guide.title) as Guide['title'],
      summary: pick(guide.summary) as Guide['summary'],
      body: pick(guide.body) as Guide['body'],
    })
  })
}
