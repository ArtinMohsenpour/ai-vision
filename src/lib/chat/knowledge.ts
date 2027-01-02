import { sql } from '@payloadcms/db-postgres'
import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import { unstable_cache } from 'next/cache'
import type { Payload } from 'payload'

import { localizedPath } from '@/i18n/routing'
import { isServicePagePath } from '@/lib/chat/service-page'
import {
  orderPath,
  productPath,
  quotePath,
  servicePath,
  websitePages,
  type WebsiteLocale,
} from '@/lib/pages'
import { offerView } from '@/lib/shop/offer'
import { productOffer } from '@/lib/shop/product-packages'
import { WEBSITE_CACHE_BUILD, WEBSITE_CACHE_SECONDS, WEBSITE_CACHE_TAG } from '@/lib/website/cache'
import { contactEmail, telegramUsername, telephoneHref, whatsappNumber } from '@/lib/website/contact'
import { faqEntries, sectionId } from '@/lib/website/faq'
import { guidePath } from '@/lib/website/guides'
import {
  loadFooter,
  loadGuideTexts,
  loadPage,
  loadProducts,
  loadServices,
  loadShopSettings,
  type ContentSection,
} from '@/lib/website/load'
import type { ContentItem, Guide } from '@/payload-types'

export type Passage = { title: string; href: string; body: string }
type Item = NonNullable<ContentItem>[number]

const plain = (value: unknown) =>
  value ? convertLexicalToPlaintext({ data: value as SerializedEditorState }) : ''

/** One passage per guide: its summary, body and FAQ as plain text, linking to the guide. */
export function guidePassages(
  guides: Pick<Guide, 'slug' | 'title' | 'summary' | 'body' | 'faq'>[],
  locale: WebsiteLocale,
): Passage[] {
  return guides.map((guide) => ({
    title: guide.title,
    href: localizedPath(locale, guidePath(guide.slug)),
    body: [
      guide.summary,
      plain(guide.body),
      ...(guide.faq ?? []).map(({ question, answer }) => `${question}\n${plain(answer)}`),
    ].join('\n'),
  }))
}

function itemText(item: Item): string[] {
  switch (item.type) {
    case 'text':
      return [plain(item.text)]
    case 'cards':
      return (item.cards ?? []).map(({ title, text }) => [title, text].filter(Boolean).join('. '))
    case 'steps':
      return (item.steps ?? []).map(({ title, text, yourPart, ourPart, result }) =>
        [title, text, yourPart, ourPart, result].filter(Boolean).join('. '),
      )
    case 'facts':
      return (item.facts ?? []).map(({ label, value }) => `${label}: ${value}`)
    case 'useCases':
      return (item.useCases ?? []).map(({ title, problem, solution }) =>
        [title, problem, solution].filter(Boolean).join('. '),
      )
    case 'image':
      return item.caption ? [item.caption] : []
    default:
      return []
  }
}

function pageSections(title: string, href: string, sections: ContentSection[] = []) {
  const result: Passage[] = []
  for (const [index, section] of sections.entries()) {
    const heading = section.title || section.eyebrow
    const label = heading ? `${title} · ${heading}` : title
    const columns = [
      section.column1,
      'column2' in section ? section.column2 : null,
      'column3' in section ? section.column3 : null,
    ]
    const body = columns.flatMap((column) => column?.content?.flatMap(itemText) ?? []).join('\n')
    result.push({ title: label, href: `${href}#${sectionId(index)}`, body })
  }
  const isFaqPage = href === '/faq' || href === '/en/faq'
  for (const { entry, anchor } of faqEntries(sections)) {
    result.push({
      title: `${title} · ${entry.question}`,
      href: isFaqPage ? `${href}#${anchor}` : href,
      body: plain(entry.answer),
    })
  }
  return result
}

const approvedPages = websitePages.filter(({ slug }) =>
  [
    'home',
    'services-overview',
    'products-overview',
    'pricing',
    'how-it-works',
    'about',
    'faq',
    'contact',
  ].includes(slug),
)

// Cache a small projection of the public CMS. It expires with normal website publishing.
const loadPassages = unstable_cache(
  async (locale: WebsiteLocale): Promise<Passage[]> => {
    const [pages, services, products, settings, { footer }, guides] = await Promise.all([
      Promise.all(approvedPages.map(({ slug }) => loadPage(slug, locale))),
      loadServices(locale),
      loadProducts(locale),
      loadShopSettings(locale),
      loadFooter(locale),
      // Full text, without guides hidden from search engines (seo.noIndex).
      loadGuideTexts(locale),
    ])
    const passages: Passage[] = []
    const href = (path: string) => localizedPath(locale, path)
    const de = locale === 'de'
    const currency = new Intl.NumberFormat(de ? 'de-DE' : 'en-IE', {
      style: 'currency',
      currency: 'EUR',
    })

    for (const [index, page] of pages.entries()) {
      if (!page || page.seo?.noIndex) continue
      const definition = approvedPages[index]
      const title = page.title || definition[locale]
      const path = href(definition.path)
      if (page.subtitle) passages.push({ title, href: path, body: page.subtitle })
      passages.push(...pageSections(title, path, page.sections ?? []))

      if (definition.slug === 'contact' && footer?.contact) {
        const { email, phone, address } = footer.contact
        const whatsapp = whatsappNumber()
        const telegram = telegramUsername()
        const body = [
          contactEmail(email),
          telephoneHref(phone) ? phone : null,
          address,
          whatsapp && `WhatsApp: ${whatsapp}`,
          telegram && `Telegram: @${telegram}`,
          telephoneHref(phone)
            ? null
            : de
              ? 'Rheino nimmt derzeit keine Anrufe an. Bitte schreiben Sie uns eine Nachricht.'
              : 'Rheino does not take phone calls at the moment. Please send a message.',
        ]
          .filter(Boolean)
          .join('\n')
        passages.push({ title: de ? 'Kontakt zu Rheino' : 'Contact Rheino', href: path, body })
      }
    }

    const publicServices = services.filter((service) => !service.seo?.noIndex)
    const overview = pages[approvedPages.findIndex(({ slug }) => slug === 'services-overview')]
    if (overview && !overview.seo?.noIndex) {
      passages.push({
        title: de ? 'Welche Leistungen bietet Rheino an?' : 'What services does Rheino offer?',
        href: href('/services'),
        body: publicServices.map(({ title, summary }) => `${title}: ${summary}`).join('\n'),
      })
    }

    for (const service of publicServices) {
      const path = href(servicePath(service.slug))
      passages.push({
        title: service.title,
        href: path,
        body: [
          service.summary,
          ...(service.heroFeatures ?? []).map(({ label }) => label),
          ...(service.keyPoints ?? []).map(({ text }) => text),
        ].join('\n'),
      })
      passages.push(...pageSections(service.title, path, service.sections ?? []))

      const offer = offerView(service, settings)
      if (!offer) continue
      const title = `${service.title} · ${de ? 'Preise und Angebot' : 'Pricing and quotes'}`
      if (offer.kind === 'quote') {
        passages.push({
          title,
          href: href(quotePath(service.slug)),
          body: de
            ? 'Preis auf Anfrage. Für dieses Projekt erstellt Rheino ein individuelles Angebot.'
            : 'Price on request. Rheino prepares an individual quote for this project.',
        })
        continue
      }

      const { base, vatRate, priceNote } = offer
      const price = currency.format(base.price / 100)
      const body = [
        base.name,
        base.description,
        ...base.includes,
        de
          ? `Grundpaket: ${price}${vatRate ? ' netto' : ''}. Lieferzeit des Grundpakets: ${base.days} Tage. ${offer.kind === 'order' ? 'Online bestellbar.' : 'Derzeit nur per Anfrage verfügbar.'}`
          : `Base package: ${price}${vatRate ? ' excluding VAT' : ''}. Base delivery time: ${base.days} days. ${offer.kind === 'order' ? 'Available to order online.' : 'Currently available by enquiry.'}`,
        priceNote,
      ]
        .filter(Boolean)
        .join('\n')
      passages.push({
        title,
        href: href(offer.kind === 'order' ? orderPath(service.slug) : quotePath(service.slug)),
        body,
      })
    }

    for (const product of products.filter(({ seo }) => !seo?.noIndex)) {
      const available = product.state === 'available'
      const path = href(available ? productPath(product.slug) : '/products')
      const offer = productOffer(product, settings)
      const prices = offer?.packages.map(({ name, description, price, billing }) =>
        [
          `${name}: ${currency.format(price / 100)}${offer.vatRate ? (de ? ' netto' : ' excluding VAT') : ''} ${billing === 'monthly' ? (de ? 'pro Monat' : 'per month') : de ? 'einmalig' : 'one-off'}`,
          description,
        ]
          .filter(Boolean)
          .join('. '),
      )
      passages.push({
        title: `${de ? 'Produkt' : 'Product'} · ${product.title}`,
        href: path,
        body: [
          product.audience,
          product.headline,
          product.summary,
          ...(prices ?? []),
          offer?.trialMonths
            ? de
              ? `Kostenlos testen: ${offer.trialMonths} ${offer.trialMonths === 1 ? 'Monat' : 'Monate'}. Danach monatlich kündbar.`
              : `Free trial: ${offer.trialMonths} ${offer.trialMonths === 1 ? 'month' : 'months'}. Cancel any month after that.`
            : null,
          offer
            ? offer.contactNote
            : available
            ? de
              ? 'Preis auf Anfrage über das Kontaktformular.'
              : 'Price on request through the contact form.'
            : de
              ? 'Dieses Produkt ist in Vorbereitung und noch nicht erhältlich.'
              : 'This product is in preparation and not available yet.',
        ]
          .filter(Boolean)
          .join('\n'),
      })
      if (available) passages.push(...pageSections(product.title, path, product.sections ?? []))
    }

    passages.push(...guidePassages(guides, locale))

    return passages.flatMap(({ title, href, body }) =>
      (
        body
          .replace(/\*\*/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .match(/.{1,1100}(?:\s|$)|.{1,1100}/gu) ?? []
      ).map((chunk) => ({ title, href, body: chunk.trim() })),
    )
  },
  ['chat-knowledge', WEBSITE_CACHE_BUILD],
  { tags: [WEBSITE_CACHE_TAG], revalidate: WEBSITE_CACHE_SECONDS },
)

export async function findPassages(
  payload: Payload,
  locale: WebsiteLocale,
  question: string,
  previousQuestion: string,
  path: string,
) {
  const passages = await loadPassages(locale)
  const language = locale === 'de' ? 'german' : 'english'
  const refersToService =
    isServicePagePath(path) &&
    /\b(?:this (?:service|package)|dies(?:e|er|es) (?:leistung|paket))\b/i.test(question)
  const asksAboutPrice =
    /\b(?:prices?|pricing|costs?|quotes?|preise?n?|kosten|kostet|angebot(?:e|en)?)\b/i.test(
      question,
    )
  // Partial matches retain useful evidence even when the visitor writes a whole sentence.
  const result = await payload.db.drizzle.execute(sql`
    WITH query AS (
      SELECT ${language}::regconfig AS language,
        tsvector_to_array(to_tsvector(${language}::regconfig, ${question})) AS terms,
        tsvector_to_array(to_tsvector(${language}::regconfig, ${previousQuestion})) AS previous_terms
    ), documents AS (
      SELECT title, href, body,
        tsvector_to_array(to_tsvector(language, title)) AS heading,
        tsvector_to_array(to_tsvector(language, body)) AS words,
        terms, previous_terms
      FROM jsonb_to_recordset(${JSON.stringify(passages)}::jsonb)
        AS passage(title text, href text, body text)
      CROSS JOIN query
    ), ranked AS (
      SELECT title, href, body,
        words && terms OR heading && terms OR
          (${refersToService} AND split_part(href, '#', 1) = ${path}) OR
          (${asksAboutPrice} AND href ~ '/(order|quote)$'
            AND regexp_replace(href, '/(order|quote)$', '') = ${path}) AS matches,
        (SELECT count(*) FROM unnest(terms) AS term WHERE term = ANY(heading)) * 3
        + (SELECT count(*) FROM unnest(terms) AS term WHERE term = ANY(words)) * 2
        + (SELECT count(*) FROM unnest(previous_terms) AS term WHERE term = ANY(heading)) * 0.20
        + CASE WHEN ${path} <> '' AND ${path} <> '/'
          AND split_part(href, '#', 1) = ${path}
          THEN CASE WHEN ${refersToService} THEN 12.0 ELSE 2.0 END ELSE 0 END
        + CASE WHEN ${asksAboutPrice} AND href ~ '/(order|quote)$'
          AND (regexp_replace(href, '/(order|quote)$', '') = ${path}
            OR (SELECT count(*) FROM unnest(terms) AS term WHERE term = ANY(heading)) > 1)
          THEN 9.0 ELSE 0 END AS score
      FROM documents
    )
    SELECT title, href, body FROM ranked WHERE matches ORDER BY score DESC, href, title LIMIT 5
  `)
  return result.rows as Passage[]
}
