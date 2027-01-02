import type { MetadataRoute } from 'next'

import { localizedPath, routing } from '@/i18n/routing'
import { productPath, servicePath, websitePages } from '@/lib/pages'
import { guideDates, guidePath, indexable } from '@/lib/website/guides'
import { loadGuides, loadPage, loadProducts, loadServices } from '@/lib/website/load'
import { siteOrigin } from '@/lib/website/metadata'

// Fetch the published index on request, sharing the same CMS cache and publish invalidation as pages.
export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin()
  const localized = await Promise.all(
    routing.locales.map(async (locale) => {
      // loadGuides lists a guide only in the languages it exists in (it can be German only).
      const [pages, services, products, guides] = await Promise.all([
        Promise.all(
          websitePages.map(async ({ slug, path }) => ({
            path,
            content: await loadPage(slug, locale),
          })),
        ),
        loadServices(locale),
        loadProducts(locale),
        loadGuides(locale),
      ])
      return {
        locale,
        entries: [
          ...pages,
          ...services.map((service) => ({ path: servicePath(service.slug), content: service })),
          // A product in preparation has no page of its own.
          ...products
            .filter(({ state }) => state === 'available')
            .map((product) => ({ path: productPath(product.slug), content: product })),
        ]
          .flatMap(({ path, content }) =>
            content && !content.seo?.noIndex
              ? [{ path, lastModified: content.updatedAt ?? undefined }]
              : [],
          )
          .concat(
            guides.filter(indexable).map((guide) => ({
              path: guidePath(guide.slug),
              lastModified: guideDates(guide).modified,
            })),
          ),
      }
    }),
  )
  const url = (locale: string, path: string) => origin + localizedPath(locale, path)

  return localized.flatMap(({ locale, entries }) =>
    entries.map(({ path, lastModified }) => ({
      url: url(locale, path),
      lastModified,
      alternates: {
        languages: Object.fromEntries(
          localized.flatMap(({ locale: language, entries: alternatives }) =>
            alternatives.some((entry) => entry.path === path)
              ? [
                  [language, url(language, path)],
                  ...(language === 'de' ? [['x-default', url('de', path)]] : []),
                ]
              : [],
          ),
        ),
      },
    })),
  )
}
