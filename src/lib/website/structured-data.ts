import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

import { localizedPath } from '@/i18n/routing'
import { orderPath, quotePath, servicePath, websitePage, type WebsiteLocale } from '@/lib/pages'
import { offerView } from '@/lib/shop/offer'
import type { Service } from '@/payload-types'

import { faqEntries, type FaqEntry } from './faq'
import type { WebsitePage } from './load'
import { SITE_NAME, siteOrigin } from './metadata'

const question = ({ entry }: { entry: FaqEntry }, url?: string) => ({
  '@type': 'Question',
  name: entry.question,
  ...(url ? { url } : {}),
  acceptedAnswer: {
    '@type': 'Answer',
    text: convertLexicalToPlaintext({ data: entry.answer as unknown as SerializedEditorState }),
  },
})

/** schema.org FAQPage data from every FAQ item on a page, or null when there are none. */
export function faqJsonLd(sections: WebsitePage['sections']) {
  const entries = faqEntries(sections)
  if (!entries.length) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: entries.map((entry) => question(entry)),
  }
}

/**
 * The FAQ page as one schema.org graph: the FAQPage with a link to every answer, its
 * breadcrumb (Home › FAQ), the website and Rheino as the organization behind it.
 */
export function faqPageJsonLd(
  locale: WebsiteLocale,
  page: Pick<WebsitePage, 'title' | 'subtitle' | 'seo' | 'sections' | 'updatedAt'>,
) {
  const entries = faqEntries(page.sections)
  if (!entries.length) return null
  const origin = siteOrigin()
  const url = (path: string) => new URL(localizedPath(locale, path), origin).href
  const home = websitePage('home')!
  const faqPage = websitePage('faq')!
  const pageUrl = url(faqPage.path)
  const organization = { '@id': new URL('/#organization', origin).href }
  const website = { '@id': new URL('/#website', origin).href }
  const breadcrumb = { '@id': `${pageUrl}#breadcrumb` }
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'FAQPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: page.seo?.title?.trim() || page.title,
        description: page.seo?.description?.trim() || page.subtitle?.trim() || undefined,
        inLanguage: locale,
        dateModified: page.updatedAt || undefined,
        isPartOf: website,
        about: organization,
        breadcrumb,
        mainEntity: entries.map((entry) => question(entry, `${pageUrl}#${entry.anchor}`)),
      },
      {
        '@type': 'BreadcrumbList',
        ...breadcrumb,
        itemListElement: [home, faqPage].map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item[locale],
          item: url(item.path),
        })),
      },
      {
        '@type': 'WebSite',
        ...website,
        url: new URL('/', origin).href,
        name: SITE_NAME,
        inLanguage: ['de', 'en'],
        publisher: organization,
      },
      {
        '@type': 'Organization',
        ...organization,
        name: SITE_NAME,
        url: new URL('/', origin).href,
        address: { '@type': 'PostalAddress', addressLocality: 'Köln', addressCountry: 'DE' },
      },
    ],
  }
}

/** The overview lists only services that its published blocks actually show. */
export function servicesOverviewJsonLd(
  locale: WebsiteLocale,
  entries: { service: Service; showPrice: boolean }[],
  settings: Parameters<typeof offerView>[1] | null,
) {
  const url = (path: string) => new URL(localizedPath(locale, path), siteOrigin()).href
  const overview = websitePage('services-overview')!
  const home = websitePage('home')!
  const provider = {
    '@type': 'Organization',
    '@id': new URL('/#organization', siteOrigin()).href,
    name: SITE_NAME,
  }
  const catalog = entries.map(({ service, showPrice }) => {
    const serviceUrl = url(servicePath(service.slug))
    const offer = showPrice && settings ? offerView(service, settings) : null
    return {
      '@type': 'Offer',
      url:
        offer?.kind === 'order'
          ? url(orderPath(service.slug))
          : offer
            ? url(quotePath(service.slug))
            : serviceUrl,
      ...(offer && offer.kind !== 'quote'
        ? {
            priceSpecification: {
              '@type': 'PriceSpecification',
              price: offer.base.price / 100,
              priceCurrency: 'EUR',
              valueAddedTaxIncluded: offer.vatRate === 0,
            },
          }
        : {}),
      itemOffered: {
        '@type': 'Service',
        '@id': `${serviceUrl}#service`,
        name: service.title,
        description: service.summary,
        url: serviceUrl,
        provider: { '@id': provider['@id'] },
      },
    }
  })
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [home, overview].map((page, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: page[locale],
          item: url(page.path),
        })),
      },
      ...(catalog.length
        ? [
            {
              ...provider,
              hasOfferCatalog: {
                '@type': 'OfferCatalog',
                name: overview[locale],
                url: url(overview.path),
                itemListElement: catalog,
              },
            },
          ]
        : []),
    ],
  }
}
