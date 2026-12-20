import { describe, expect, it } from 'vitest'

import { localizedPath } from '@/i18n/routing'
import { orderPath, quotePath, servicePath } from '@/lib/pages'
import type { Author, Footer, Guide, Media, Service } from '@/payload-types'
import { guideDates, guidePath } from '@/lib/website/guides'
import {
  faqPageJsonLd,
  guideJsonLd,
  organizationId,
  serviceJsonLd,
  serviceOfferNode,
  servicesOverviewJsonLd,
  siteJsonLd,
  websiteId,
} from '@/lib/website/structured-data'
import { seoMetadata, siteOrigin } from '@/lib/website/metadata'

type Node = Record<string, unknown>
const nodes = (data: object) => (data as { '@graph': Node[] })['@graph']
const byType = (data: object, type: string) => nodes(data).find((node) => node['@type'] === type)!

const footer = {
  id: 1,
  contact: { email: 'hallo@example.test', phone: '+49 221 1234567' },
  social: [
    { platform: 'linkedin', url: 'https://www.linkedin.com/company/example-test' },
    { platform: 'github', url: 'https://github.com/example-test' },
  ],
} as unknown as Footer

describe('sitewide structured data', () => {
  it('builds the ids from the site origin', () => {
    expect(organizationId()).toBe(`${siteOrigin()}/#organization`)
    expect(websiteId()).toBe(`${siteOrigin()}/#website`)
  })

  it('describes the organization and website from the footer', () => {
    const data = siteJsonLd('de', footer, null)
    expect(data).toMatchObject({ '@context': 'https://schema.org' })
    expect(nodes(data).map((node) => node['@type'])).toEqual(['Organization', 'WebSite'])
    expect(byType(data, 'Organization')).toMatchObject({
      '@id': organizationId(),
      name: 'Rheino',
      email: 'hallo@example.test',
      telephone: '+492211234567',
      sameAs: [
        'https://www.linkedin.com/company/example-test',
        'https://github.com/example-test',
      ],
      address: { '@type': 'PostalAddress', addressLocality: 'Köln', addressCountry: 'DE' },
      areaServed: { '@type': 'Country', name: 'DE' },
    })
    expect(byType(data, 'Organization').address).toEqual({
      '@type': 'PostalAddress',
      addressLocality: 'Köln',
      addressCountry: 'DE',
    })
    expect(byType(data, 'WebSite')).toMatchObject({
      '@id': websiteId(),
      publisher: { '@id': organizationId() },
      inLanguage: ['de', 'en'],
    })
  })

  it('uses the absolute logo URL when there is a logo', () => {
    const logo = { url: `${siteOrigin()}/api/media/file/logo.webp` } as Media
    expect(byType(siteJsonLd('en', footer, logo), 'Organization').logo).toBe(
      `${siteOrigin()}/api/media/file/logo.webp`,
    )
  })

  it('still returns both nodes without a footer', () => {
    const data = siteJsonLd('en', null, null)
    expect(nodes(data).map((node) => node['@type'])).toEqual(['Organization', 'WebSite'])
    const organization = byType(data, 'Organization')
    for (const key of ['email', 'telephone', 'sameAs', 'logo']) expect(organization).not.toHaveProperty(key)
  })

  it('keeps the FAQ graph to the page and its breadcrumb', () => {
    const answer = { root: { type: 'root', children: [], direction: null, format: '', indent: 0, version: 1 } }
    const data = faqPageJsonLd('de', {
      title: 'FAQ',
      subtitle: null,
      seo: null,
      updatedAt: '2026-01-01T00:00:00.000Z',
      sections: [{ column1: { content: [{ type: 'faq', faq: [{ question: 'Test?', answer }] }] } }],
    } as never)!
    expect(nodes(data).map((node) => node['@type'])).toEqual(['FAQPage', 'BreadcrumbList'])
    expect(byType(data, 'FAQPage').about).toEqual({ '@id': organizationId() })
  })
})

const settings = { vatRate: 0 as const, priceNote: 'Note', orderingEnabled: true }
const orderable = {
  id: 1,
  slug: 'test-service',
  title: 'Test Service',
  summary: 'A fake service.',
  sortOrder: 1,
  ordering: {
    mode: 'order',
    baseName: 'Basic',
    basePrice: 20000,
    baseDays: 3,
    depositPercent: 20,
  },
} as unknown as Service
const quoteOnly = { ...orderable, ordering: { mode: 'quote' } } as unknown as Service
const abs = (locale: 'de' | 'en', path: string) =>
  new URL(localizedPath(locale, path), siteOrigin()).href

describe('service detail structured data', () => {
  it.each([
    ['de', ['Startseite', 'Leistungen']],
    ['en', ['Home', 'Services']],
  ] as const)('describes an orderable service in %s', (locale, names) => {
    const data = serviceJsonLd(locale, orderable, settings)
    expect(nodes(data).map((node) => node['@type'])).toEqual(['BreadcrumbList', 'Service', 'Offer'])
    const items = (byType(data, 'BreadcrumbList').itemListElement as Node[]).map((i) => i.name)
    expect(items).toEqual([...names, 'Test Service'])
    const serviceUrl = abs(locale, servicePath('test-service'))
    expect(byType(data, 'Service')).toMatchObject({
      '@id': `${serviceUrl}#service`,
      url: serviceUrl,
      provider: { '@id': organizationId() },
      areaServed: { '@type': 'Country', name: 'DE' },
    })
    const offer = byType(data, 'Offer')
    expect(offer).toMatchObject({
      url: abs(locale, orderPath('test-service')),
      priceSpecification: { price: 200, priceCurrency: 'EUR' },
      itemOffered: { '@id': `${serviceUrl}#service` },
    })
    expect(offer.url).toMatch(/\/order$/)
  })

  it('links a quote-only service to its quote page without a price', () => {
    const offer = byType(serviceJsonLd('en', quoteOnly, settings), 'Offer')
    expect(offer.url).toBe(abs('en', quotePath('test-service')))
    expect(offer).not.toHaveProperty('priceSpecification')
  })

  it('keeps the overview output unchanged', () => {
    const entries = [
      { service: orderable, showPrice: true },
      { service: quoteOnly, showPrice: true },
      { service: { ...orderable, slug: 'hidden' } as Service, showPrice: false },
    ]
    expect(servicesOverviewJsonLd('de', entries, settings)).toMatchSnapshot()
    expect(servicesOverviewJsonLd('en', entries, null)).toMatchSnapshot()
  })

  it('builds the overview offer from serviceOfferNode', () => {
    const node = serviceOfferNode('de', orderable, settings, true)
    expect(node).toMatchObject({ '@type': 'Offer', url: abs('de', orderPath('test-service')) })
  })
})

const author = {
  id: 7,
  name: 'Testa Autorin',
  slug: 'testa-autorin',
  role: 'Testrolle',
  bio: 'Eine erfundene Kurzbiografie.',
  photo: { url: `${siteOrigin()}/api/media/file/author.webp`, alt: 'Foto' },
  profiles: [{ url: 'https://example.test/testa' }],
} as unknown as Author
const emptyAnswer = {
  root: { type: 'root', children: [], direction: null, format: '', indent: 0, version: 1 },
}
const guide = {
  id: 3,
  slug: 'test-ratgeber',
  title: 'Ein Test-Ratgeber',
  summary: 'Eine erfundene Zusammenfassung.',
  body: emptyAnswer,
  service: orderable,
  author,
  publishedAt: '2026-01-02T08:00:00.000Z',
  reviewedAt: '2026-02-03T08:00:00.000Z',
  updatedAt: '2026-03-04T08:00:00.000Z',
  createdAt: '2026-01-01T08:00:00.000Z',
  cover: {
    url: `${siteOrigin()}/api/media/file/cover.webp`,
    alt: 'Titelbild',
    sizes: { wide: { url: `${siteOrigin()}/api/media/file/cover-1600x900.webp` } },
  },
  faq: [{ question: 'Testfrage?', answer: emptyAnswer }],
} as unknown as Guide

describe('guide structured data', () => {
  it('builds the article, breadcrumb, author and FAQ graph', () => {
    const data = guideJsonLd('de', guide, author, orderable)
    expect(data).toMatchObject({ '@context': 'https://schema.org' })
    expect(nodes(data).map((node) => node['@type'])).toEqual([
      'Article',
      'BreadcrumbList',
      'Person',
      'FAQPage',
    ])
    const guideUrl = abs('de', guidePath('test-ratgeber'))
    expect(guideUrl).toMatch(/\/ratgeber\/test-ratgeber$/)
    expect(byType(data, 'Article')).toMatchObject({
      headline: 'Ein Test-Ratgeber',
      description: 'Eine erfundene Zusammenfassung.',
      image: `${siteOrigin()}/api/media/file/cover-1600x900.webp`,
      datePublished: '2026-01-02T08:00:00.000Z',
      inLanguage: 'de',
      publisher: { '@id': organizationId() },
      about: { '@id': `${abs('de', servicePath('test-service'))}#service` },
      mainEntityOfPage: guideUrl,
    })
    expect(byType(data, 'Person')).toMatchObject({
      name: 'Testa Autorin',
      jobTitle: 'Testrolle',
      image: `${siteOrigin()}/api/media/file/author.webp`,
      sameAs: ['https://example.test/testa'],
    })
    expect((byType(data, 'FAQPage').mainEntity as Node[])[0]).toMatchObject({
      '@type': 'Question',
      name: 'Testfrage?',
    })
  })

  it('leaves out the FAQPage when the guide has no questions', () => {
    for (const faq of [[], null]) {
      const data = guideJsonLd('de', { ...guide, faq } as Guide, author, orderable)
      expect(nodes(data).map((node) => node['@type'])).toEqual([
        'Article',
        'BreadcrumbList',
        'Person',
      ])
    }
  })

  it('names the breadcrumb Home › Guides › guide', () => {
    const items = byType(guideJsonLd('de', guide, author, orderable), 'BreadcrumbList')
      .itemListElement as Node[]
    expect(items.map((item) => item.name)).toEqual(['Startseite', 'Ratgeber', 'Ein Test-Ratgeber'])
    expect(items.map((item) => item.item)).toEqual([
      abs('de', '/'),
      abs('de', '/guides'),
      abs('de', guidePath('test-ratgeber')),
    ])
  })

  it('points the article author at the Person node', () => {
    const data = guideJsonLd('en', guide, author, orderable)
    const person = byType(data, 'Person')
    expect(person['@id']).toBe(`${siteOrigin()}/#person-testa-autorin`)
    expect((byType(data, 'Article').author as Node)['@id']).toBe(person['@id'])
    expect(byType(data, 'Article').inLanguage).toBe('en')
  })

  it('uses a review date after publishing as dateModified, and updatedAt without one', () => {
    expect(byType(guideJsonLd('de', guide, author, orderable), 'Article').dateModified).toBe(
      '2026-02-03T08:00:00.000Z',
    )
    const unreviewed = { ...guide, reviewedAt: null } as Guide
    expect(byType(guideJsonLd('de', unreviewed, author, orderable), 'Article').dateModified).toBe(
      '2026-03-04T08:00:00.000Z',
    )
  })

  it('never dates the modification before publishing', () => {
    // Reviewed before the (edited) publish date: the review date is ignored.
    const early = { ...guide, reviewedAt: '2026-01-01T08:00:00.000Z' } as Guide
    const article = byType(guideJsonLd('de', early, author, orderable), 'Article')
    expect(Date.parse(article.dateModified as string)).toBeGreaterThanOrEqual(
      Date.parse(article.datePublished as string),
    )
    expect(article.dateModified).toBe('2026-03-04T08:00:00.000Z')
    // Last saved before the publish date as well: the publish date.
    const stale = { ...early, updatedAt: '2026-01-01T09:00:00.000Z' } as Guide
    expect(byType(guideJsonLd('de', stale, author, orderable), 'Article').dateModified).toBe(
      '2026-01-02T08:00:00.000Z',
    )
  })

  it('leaves out about when the service is not public', () => {
    expect(byType(guideJsonLd('de', guide, author, null), 'Article')).not.toHaveProperty('about')
  })
})

describe('guide dates', () => {
  const publishedAt = '2026-01-02T08:00:00.000Z'
  const updatedAt = '2026-03-04T08:00:00.000Z'
  const dates = (reviewedAt: string | null) => guideDates({ publishedAt, reviewedAt, updatedAt })

  it('shows the review date only when it is after publishing', () => {
    expect(dates('2026-02-03T08:00:00.000Z')).toEqual({
      published: publishedAt,
      updated: '2026-02-03T08:00:00.000Z',
      modified: '2026-02-03T08:00:00.000Z',
    })
    for (const reviewedAt of ['2026-01-01T08:00:00.000Z', publishedAt, null]) {
      expect(dates(reviewedAt)).toEqual({
        published: publishedAt,
        updated: null,
        modified: updatedAt,
      })
    }
  })

  it('keeps a review date when there is no publish date', () => {
    expect(guideDates({ publishedAt: null, reviewedAt: publishedAt, updatedAt })).toEqual({
      published: null,
      updated: publishedAt,
      modified: publishedAt,
    })
  })
})

describe('page metadata languages', () => {
  const path = guidePath('test-ratgeber')
  const meta = (languages?: ('de' | 'en')[]) =>
    seoMetadata({ path, seo: null, fallbackTitle: 'Test', locale: 'de', languages })

  it('lists only the languages a page exists in', () => {
    expect(meta(['de']).alternates?.languages).toEqual({
      de: abs('de', path),
      'x-default': abs('de', path),
    })
  })

  it('lists both languages by default', () => {
    expect(meta().alternates?.languages).toEqual({
      de: abs('de', path),
      en: abs('en', path),
      'x-default': abs('de', path),
    })
  })

  it('has no x-default without German', () => {
    expect(meta(['en']).alternates?.languages).toEqual({ en: abs('en', path) })
  })
})
