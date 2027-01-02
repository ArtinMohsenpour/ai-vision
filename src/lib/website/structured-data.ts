import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

import { localizedPath } from '@/i18n/routing'
import { orderPath, productPath, quotePath, servicePath, websitePage, type WebsiteLocale } from '@/lib/pages'
import { offerView } from '@/lib/shop/offer'
import { productOffer } from '@/lib/shop/product-packages'
import { mediaPath } from '@/lib/media-url'
import type { Author, Footer, Guide, Media, Product, Service } from '@/payload-types'

import { contactEmail, telephoneHref } from './contact'
import { faqEntries, type FaqEntry } from './faq'
import { guideDates, guidePath } from './guides'
import type { WebsitePage } from './load'
import { SITE_NAME, siteOrigin } from './metadata'

export const organizationId = () => `${siteOrigin()}/#organization`
export const websiteId = () => `${siteOrigin()}/#website`

/**
 * The sitewide graph with Rheino as the organization and the website it publishes. Every page
 * renders it once; page graphs refer to it through organizationId() and websiteId().
 */
export function siteJsonLd(locale: WebsiteLocale, footer: Footer | null, logo: Media | null) {
  void locale
  const origin = siteOrigin()
  const email = contactEmail(footer?.contact?.email)
  const telephone = telephoneHref(footer?.contact?.phone)?.replace(/^tel:/, '')
  const sameAs = (footer?.social ?? []).map((profile) => profile.url).filter(Boolean)
  const logoPath = mediaPath(logo?.url)
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': organizationId(),
        name: SITE_NAME,
        url: new URL('/', origin).href,
        ...(logoPath ? { logo: new URL(logoPath, origin).href } : {}),
        ...(email ? { email } : {}),
        ...(telephone ? { telephone } : {}),
        ...(sameAs.length ? { sameAs } : {}),
        address: { '@type': 'PostalAddress', addressLocality: 'Köln', addressCountry: 'DE' },
        areaServed: { '@type': 'Country', name: 'DE' },
      },
      {
        '@type': 'WebSite',
        '@id': websiteId(),
        url: new URL('/', origin).href,
        name: SITE_NAME,
        inLanguage: ['de', 'en'],
        publisher: { '@id': organizationId() },
      },
    ],
  }
}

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
 * breadcrumb (Home › FAQ). The website and organization nodes are in the sitewide graph.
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
  const organization = { '@id': organizationId() }
  const website = { '@id': websiteId() }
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
    ],
  }
}

type ShopSettingsView = Parameters<typeof offerView>[1]

const absoluteUrl = (locale: WebsiteLocale, path: string) =>
  new URL(localizedPath(locale, path), siteOrigin()).href

/**
 * An Offer for one service with the Service it offers. The price shows only when `showPrice`
 * is set and the service has ordering; quote services link to their quote page without a price.
 */
export function serviceOfferNode(
  locale: WebsiteLocale,
  service: Service,
  settings: ShopSettingsView | null,
  showPrice: boolean,
) {
  const serviceUrl = absoluteUrl(locale, servicePath(service.slug))
  const offer = showPrice && settings ? offerView(service, settings) : null
  return {
    '@type': 'Offer',
    url:
      offer?.kind === 'order'
        ? absoluteUrl(locale, orderPath(service.slug))
        : offer
          ? absoluteUrl(locale, quotePath(service.slug))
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
      provider: { '@id': organizationId() },
    },
  }
}

/** A service page as one graph: its breadcrumb (Home › Services › service), the Service and its Offer. */
export function serviceJsonLd(
  locale: WebsiteLocale,
  service: Service,
  settings: ShopSettingsView | null,
) {
  const url = (path: string) => absoluteUrl(locale, path)
  const { itemOffered, ...offer } = serviceOfferNode(locale, service, settings, true)
  const crumbs = [
    { name: websitePage('home')![locale], item: url(websitePage('home')!.path) },
    {
      name: websitePage('services-overview')![locale],
      item: url(websitePage('services-overview')!.path),
    },
    { name: service.title, item: itemOffered.url },
  ]
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((crumb, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          ...crumb,
        })),
      },
      { ...itemOffered, areaServed: { '@type': 'Country', name: 'DE' } },
      { ...offer, itemOffered: { '@id': itemOffered['@id'] } },
    ],
  }
}

/** The overview lists only services that its published blocks actually show. */
export function servicesOverviewJsonLd(
  locale: WebsiteLocale,
  entries: { service: Service; showPrice: boolean }[],
  settings: ShopSettingsView | null,
) {
  const url = (path: string) => absoluteUrl(locale, path)
  const overview = websitePage('services-overview')!
  const home = websitePage('home')!
  const provider = {
    '@type': 'Organization',
    '@id': organizationId(),
    name: SITE_NAME,
  }
  const catalog = entries.map(({ service, showPrice }) =>
    serviceOfferNode(locale, service, settings, showPrice),
  )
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

/**
 * The products overview (Home › Products) with its list, or one product page
 * (Home › Products › product) with the software it describes. Products in preparation have no page
 * and are left out. Prices come from the packages; there are no ratings to show.
 */
export function productsJsonLd(
  locale: WebsiteLocale,
  products: Product[],
  current?: Product,
  settings?: ShopSettingsView,
) {
  const url = (path: string) => absoluteUrl(locale, path)
  const overview = websitePage('products-overview')!
  const crumbs = [
    { name: websitePage('home')![locale], item: url(websitePage('home')!.path) },
    { name: overview[locale], item: url(overview.path) },
    ...(current ? [{ name: current.title, item: url(productPath(current.slug)) }] : []),
  ]
  const software = (product: Product) => {
    const productUrl = url(productPath(product.slug))
    const offer = settings && productOffer(product, settings)
    return {
      '@type': 'SoftwareApplication',
      '@id': `${productUrl}#product`,
      name: product.title,
      description: product.summary,
      url: productUrl,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      publisher: { '@id': organizationId() },
      ...(offer
        ? {
            offers: offer.packages.map((entry) => ({
              '@type': 'Offer',
              name: entry.name,
              url: productUrl,
              price: entry.price / 100,
              priceCurrency: 'EUR',
              ...(entry.billing === 'monthly'
                ? {
                    priceSpecification: {
                      '@type': 'UnitPriceSpecification',
                      price: entry.price / 100,
                      priceCurrency: 'EUR',
                      unitCode: 'MON',
                      valueAddedTaxIncluded: offer.vatRate === 0,
                    },
                  }
                : {}),
            })),
          }
        : {}),
    }
  }
  const available = products.filter(({ state }) => state === 'available')
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((crumb, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          ...crumb,
        })),
      },
      ...(current
        ? [software(current)]
        : available.length
          ? [
              {
                '@type': 'ItemList',
                name: overview[locale],
                itemListElement: available.map((product, index) => ({
                  '@type': 'ListItem',
                  position: index + 1,
                  item: software(product),
                })),
              },
            ]
          : []),
    ],
  }
}

/** Absolute URL of a media file, preferring one of its generated sizes. */
function mediaUrl(media: unknown, size?: 'card' | 'wide') {
  if (!media || typeof media !== 'object') return undefined
  const file = media as Media
  const path = (size && mediaPath(file.sizes?.[size]?.url)) || mediaPath(file.url)
  return path ? new URL(path, siteOrigin()).href : undefined
}

/**
 * A guide page as one graph: the Article, its breadcrumb (Home › Guides › guide), the author as
 * a Person, and a FAQPage when the guide has questions. `about` points at the related service's
 * node and is left out when that service isn't public; without an author there is no Person.
 */
export function guideJsonLd(
  locale: WebsiteLocale,
  guide: Guide,
  author: Author | null,
  service: Service | null,
) {
  const url = (path: string) => absoluteUrl(locale, path)
  const pageUrl = url(guidePath(guide.slug))
  const personId = author ? `${siteOrigin()}/#person-${author.slug}` : null
  const image = mediaUrl(guide.cover, 'wide')
  const crumbs = [
    { name: websitePage('home')![locale], item: url(websitePage('home')!.path) },
    {
      name: websitePage('guides-overview')![locale],
      item: url(websitePage('guides-overview')!.path),
    },
    { name: guide.title, item: pageUrl },
  ]
  const sameAs = (author?.profiles ?? []).map((profile) => profile.url).filter(Boolean)
  const authorImage = mediaUrl(author?.photo, 'card')
  const faq = guide.faq ?? []
  const dates = guideDates(guide)
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': `${pageUrl}#article`,
        headline: guide.title,
        description: guide.summary,
        ...(image ? { image } : {}),
        ...(dates.published ? { datePublished: dates.published } : {}),
        dateModified: dates.modified,
        inLanguage: locale,
        ...(personId ? { author: { '@id': personId } } : {}),
        publisher: { '@id': organizationId() },
        ...(service ? { about: { '@id': `${url(servicePath(service.slug))}#service` } } : {}),
        mainEntityOfPage: pageUrl,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((crumb, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          ...crumb,
        })),
      },
      ...(author
        ? [
            {
              '@type': 'Person',
              '@id': personId,
              name: author.name,
              jobTitle: author.role,
              ...(authorImage ? { image: authorImage } : {}),
              ...(sameAs.length ? { sameAs } : {}),
            },
          ]
        : []),
      ...(faq.length
        ? [
            {
              '@type': 'FAQPage',
              '@id': `${pageUrl}#faq`,
              mainEntity: faq.map((entry) => question({ entry })),
            },
          ]
        : []),
    ],
  }
}
