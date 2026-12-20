import {
  RichText as LexicalRichText,
  type JSXConvertersFunction,
} from '@payloadcms/richtext-lexical/react'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import { getTranslations } from 'next-intl/server'

import { richTextHref, serviceLinkSlug } from '@/lib/links'
import type { WebsiteLocale } from '@/lib/pages'
import { loadService } from '@/lib/website/load'
import { isPublicMedia, MediaImage } from './media-image'

type LinkNode = { type?: string; fields?: { url?: string }; children?: LinkNode[] }

function linkedServices(node: LinkNode): string[] {
  if (node.type === 'link' || node.type === 'autolink') {
    const slug = serviceLinkSlug(node.fields?.url)
    return slug ? [slug] : []
  }
  return node.children?.flatMap(linkedServices) ?? []
}

// Lexical marks header cells by where they sit: 1 = in the header row, 2 = in the header column.
const headerScope = (state: unknown) => (state === 1 ? 'col' : state === 2 ? 'row' : undefined)

/**
 * Local paths get the locale prefix; unsafe and inactive service links render as plain text.
 * Tables are styled with the site's tokens (globals.css) and scroll sideways in their own box,
 * so a wide table never makes the page scroll. Images use the generated WebP sizes.
 */
export async function RichText({
  data,
  locale,
  className = 'prose-site',
}: {
  data: unknown
  locale: WebsiteLocale
  className?: string
}) {
  const state = data as SerializedEditorState | null | undefined
  if (!state?.root?.children?.length) return null
  const slugs = [...new Set(linkedServices(state.root))]
  const [services, t] = await Promise.all([
    Promise.all(slugs.map((slug) => loadService(slug, locale))),
    getTranslations({ locale, namespace: 'Content' }),
  ])
  const unavailable = new Set(slugs.filter((_, index) => !services[index]))
  const publicHref = (url: string) => {
    const slug = serviceLinkSlug(url)
    return slug && unavailable.has(slug) ? null : richTextHref(url, locale)
  }
  const converters: JSXConvertersFunction = ({ defaultConverters }) => ({
    ...defaultConverters,
    link: ({ node, nodesToJSX }) => {
      const children = nodesToJSX({ nodes: node.children })
      const href = publicHref(node.fields.url ?? '')
      if (!href) return <>{children}</>
      return (
        <a
          href={href}
          target={node.fields.newTab ? '_blank' : undefined}
          rel={node.fields.newTab ? 'noopener noreferrer' : undefined}
        >
          {children}
        </a>
      )
    },
    autolink: ({ node, nodesToJSX }) => {
      const children = nodesToJSX({ nodes: node.children })
      const href = publicHref(node.fields.url ?? '')
      return href ? <a href={href}>{children}</a> : <>{children}</>
    },
    table: ({ node, nodesToJSX }) => (
      // Focusable, so keyboard users can scroll a table that is wider than the screen; a named
      // region, so screen readers say what that tab stop is.
      <div
        data-table-scroll=""
        className="table-scroll"
        tabIndex={0}
        role="region"
        aria-label={t('table')}
      >
        <table>
          <tbody>{nodesToJSX({ nodes: node.children })}</tbody>
        </table>
      </div>
    ),
    tablecell: ({ node, nodesToJSX }) => {
      const Cell = node.headerState ? 'th' : 'td'
      return (
        <Cell
          scope={Cell === 'th' ? headerScope(node.headerState) : undefined}
          colSpan={node.colSpan && node.colSpan > 1 ? node.colSpan : undefined}
          rowSpan={node.rowSpan && node.rowSpan > 1 ? node.rowSpan : undefined}
        >
          {nodesToJSX({ nodes: node.children })}
        </Cell>
      )
    },
    upload: (args) => {
      const media = args.node.value
      if (isPublicMedia(media) && media.mimeType?.startsWith('image/')) {
        return <MediaImage media={media} sizes="(min-width: 768px) 70ch, 100vw" />
      }
      // Other files (videos) keep Payload's default: a link to the file.
      const fallback = defaultConverters.upload
      return typeof fallback === 'function' ? fallback(args) : null
    },
  })
  return <LexicalRichText data={state} converters={converters} className={className} />
}
