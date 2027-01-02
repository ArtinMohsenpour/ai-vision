import type { CollectionAfterChangeHook, GlobalAfterChangeHook, Payload } from 'payload'

import { guideLanguages, guidePath, indexable } from '@/lib/website/guides'
import { productPath, servicePath, websitePage, type WebsiteLocale } from '@/lib/pages'
import { pingIndexNow, publicUrls } from '@/lib/website/indexnow'

/**
 * Fire-and-forget: publishing never waits on IndexNow, and a failure never reaches the editor. A
 * failed ping is logged as a warning with its URLs (never the key); engines still find the change
 * on their next crawl.
 */
export function pingPublicPaths(
  paths: string[],
  locales: WebsiteLocale[],
  logger?: Pick<Payload['logger'], 'warn'>,
): void {
  try {
    const urls = publicUrls(paths, locales)
    void pingIndexNow(urls)
      .then((result) => {
        if (result === 'failed') logger?.warn({ urls }, 'IndexNow ping failed')
      })
      .catch(() => {})
  } catch {
    // Pinging search engines is best effort.
  }
}

type Status = { _status?: string | null } | null | undefined

/**
 * IndexNow is for visible changes only: a publish or republish, or an unpublish. A draft save on a
 * published document arrives as `doc._status === 'draft'` with a published `previousDoc`, so the
 * main (non-draft) record decides: still published means only a draft was saved. The status is
 * read only in that case, and a failed read skips the ping.
 */
export async function shouldPingIndexNow({
  doc,
  previousDoc,
  mainStatus,
}: {
  doc: Status
  previousDoc: Status
  mainStatus: () => Promise<string | null | undefined>
}): Promise<boolean> {
  if (doc?._status === 'published') return true
  if (previousDoc?._status !== 'published') return false
  try {
    return (await mainStatus()) !== 'published'
  } catch {
    return false
  }
}

export const indexNowService: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  if (!req.context?.skipRevalidate && doc?.slug) {
    const ping = await shouldPingIndexNow({
      doc,
      previousDoc,
      mainStatus: async () =>
        (await req.payload.findByID({ collection: 'services', id: doc.id, draft: false, depth: 0, req }))
          ._status,
    })
    if (ping) pingPublicPaths([servicePath(doc.slug)], ['de', 'en'], req.payload?.logger)
  }
  return doc
}

/** The overview lists every product; only an available one has a page of its own. */
export const indexNowProduct: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  if (!req.context?.skipRevalidate && doc?.slug) {
    const ping = await shouldPingIndexNow({
      doc,
      previousDoc,
      mainStatus: async () =>
        (await req.payload.findByID({ collection: 'products', id: doc.id, draft: false, depth: 0, req }))
          ._status,
    })
    const hasPage = doc.state === 'available' || previousDoc?.state === 'available'
    if (ping)
      pingPublicPaths(
        [websitePage('products-overview')!.path, ...(hasPage ? [productPath(doc.slug)] : [])],
        ['de', 'en'],
        req.payload?.logger,
      )
  }
  return doc
}

export const indexNowGlobal: GlobalAfterChangeHook = async ({ doc, previousDoc, global, req }) => {
  const page = websitePage(global.slug)
  if (!req.context?.skipRevalidate && page) {
    const ping = await shouldPingIndexNow({
      doc,
      previousDoc,
      mainStatus: async () =>
        (await req.payload.findGlobal({ slug: page.slug, draft: false, depth: 0, req }))._status,
    })
    if (ping) pingPublicPaths([page.path], ['de', 'en'], req.payload?.logger)
  }
  return doc
}

/**
 * Pings the languages the guide has. Read uncached from the main table: on publish that is the
 * published content, and on unpublish it still holds the languages, so engines re-crawl and see
 * the removal. A guide hidden from search engines (seo.noIndex) is never pinged. Never throws,
 * and only the database read is awaited, never the network.
 */
export const indexNowGuide: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  if (!req.context?.skipRevalidate && doc?.slug) {
    try {
      const ping = await shouldPingIndexNow({
        doc,
        previousDoc,
        mainStatus: async () =>
          (await req.payload.findByID({ collection: 'guides', id: doc.id, draft: false, depth: 0, req }))
            ._status,
      })
      if (!ping) return doc
      const { docs } = await req.payload.find({
        collection: 'guides',
        locale: 'all',
        draft: false,
        depth: 0,
        limit: 1,
        pagination: false,
        overrideAccess: true,
        req,
        where: { slug: { equals: doc.slug } },
      })
      const languages = docs[0] && indexable(docs[0]) ? guideLanguages(docs[0]) : []
      if (languages.length) pingPublicPaths([guidePath(doc.slug)], languages, req.payload.logger)
    } catch {
      // Pinging search engines is best effort.
    }
  }
  return doc
}
