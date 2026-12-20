import type { MigrateUpArgs } from '@payloadcms/db-postgres'

import { E_INVOICE_SLUG, eInvoiceContent, eInvoiceOrdering } from '../../scripts/seed/e-invoice'
import { withRowIds } from '../../scripts/seed/row-ids'
import type { Service } from '../payload-types'
import { isEmptyWebsite } from './data/empty-website'

const previousPriceCopy = {
  de: {
    title: 'Ein Angebot für Ihren Rechnungsablauf',
    subtitle:
      'Der Preis richtet sich nach Formaten, benötigten Funktionen, Schnittstellen und Betrieb. Im Angebot halten wir fest, was wir umsetzen.',
  },
  en: {
    title: 'A quote for your invoicing workflow',
    subtitle:
      'Pricing depends on the formats, features, integrations and hosting you need. We put the agreed scope in your quote.',
  },
}

function pricingSections(service: Service, locale: 'de' | 'en') {
  const previous = previousPriceCopy[locale]
  const { title, subtitle } = eInvoiceContent.price
  const index = locale === 'de' ? 0 : 1
  let changed = false
  const sections = service.sections?.map((section) => {
    if (
      section.blockType !== 'fullWidth' ||
      section.title !== previous.title ||
      section.subtitle !== previous.subtitle
    )
      return section
    changed = true
    return { ...section, title: title[index], subtitle: subtitle?.[index] }
  })
  return changed ? sections : undefined
}

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  const {
    docs: [service],
  } = await payload.find({
    collection: 'services',
    where: { slug: { equals: E_INVOICE_SLUG } },
    limit: 1,
    depth: 0,
    locale: 'de',
    req,
  })
  if (service?._status !== 'published' || service.ordering?.mode !== 'quote') return
  if (
    service.ordering.basePrice != null ||
    service.ordering.questions?.length ||
    service.ordering.extras?.length
  )
    return

  const options = { collection: 'services', id: service.id, depth: 0, req } as const
  const latest = await payload.findByID({ ...options, draft: true, locale: 'de' })
  if (latest._status === 'draft') {
    payload.logger.warn('Skipped E-Rechnung pricing because the service has an unpublished draft.')
    return
  }

  const english = await payload.findByID({ ...options, locale: 'en', fallbackLocale: false })
  const german = await payload.update({
    ...options,
    locale: 'de',
    data: {
      _status: 'published',
      ordering: eInvoiceOrdering('de'),
      sections: pricingSections(service, 'de'),
    },
  })
  await payload.update({
    ...options,
    locale: 'en',
    data: {
      _status: 'published',
      ordering: withRowIds(german.ordering, eInvoiceOrdering('en')) as Service['ordering'],
      sections: pricingSections(english, 'en'),
    },
  })
}

export async function down(): Promise<void> {
  // Keep the published offer and any later editorial pricing changes.
}
