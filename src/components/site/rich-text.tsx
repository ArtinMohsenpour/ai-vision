import {
  RichText as LexicalRichText,
  type JSXConvertersFunction,
} from '@payloadcms/richtext-lexical/react'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

import { internalHref, richTextHref } from '@/lib/links'
import type { WebsiteLocale } from '@/lib/pages'
import { loadService } from '@/lib/website/load'

function serviceLinkSlug(url: unknown) {
  return internalHref(url)?.match(
    /^\/services\/([a-z0-9-]+)(?:\/(?:order|quote))?\/?(?:[?#]|$)/,
  )?.[1]
}

type LinkNode = { type?: string; fields?: { url?: string }; children?: LinkNode[] }

function linkedServices(node: LinkNode): string[] {
  if (node.type === 'link' || node.type === 'autolink') {
    const slug = serviceLinkSlug(node.fields?.url)
    return slug ? [slug] : []
  }
  return node.children?.flatMap(linkedServices) ?? []
}

/** Local paths get the locale prefix; unsafe and inactive service links render as plain text. */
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
  const services = await Promise.all(slugs.map((slug) => loadService(slug, locale)))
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
  })
  return <LexicalRichText data={state} converters={converters} className={className} />
}
