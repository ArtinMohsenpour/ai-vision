import { sql, type MigrateUpArgs } from '@payloadcms/db-postgres'

import {
  invoiceUseCase,
  servicesOverviewDescription,
} from '../../../scripts/seed/services-overview'
import type { WebsiteLocale } from '../../lib/pages'
import type { ContentItem, Service } from '../../payload-types'

type Item = NonNullable<ContentItem>[number]
type CopyRow = {
  id: number
  locale: WebsiteLocale
  sections: Service['sections']
  description: string | null
}
const seoPath = '/services/seo-und-ki-suche'

const seoDescription = {
  de: 'Websites, individuelle Software, KI-Assistenten und SEO für kleine Unternehmen. Leistungen und Festpreise vergleichen oder ein Angebot bei Rheino anfragen.',
  en: 'Compare websites, custom software, AI assistants, automation and SEO for small businesses. See package prices or request a custom quote from Rheino in Cologne.',
}

const oldSeoUseCase = {
  de: [
    'Läden vor Ort',
    'Wer in der Nähe nach Ihren Produkten sucht, soll Standort und Sortiment finden können.',
    'Ein SEO-Check zeigt, welche Angaben auf Ihrer Website und in Ihrem Google-Unternehmensprofil fehlen oder voneinander abweichen.',
  ],
  en: [
    'Local shops',
    'People searching nearby should be able to find your location and what you sell.',
    'An SEO check identifies missing or inconsistent information on your website and Google Business Profile.',
  ],
}

type LexicalNode = {
  type: string
  text?: string
  fields?: { url?: string }
  children?: LexicalNode[]
}

/** Remove the exact offer referral without rewriting the rest of the answer or any older versions. */
function removeSeoReferral(item: Item) {
  if (item.type !== 'faq') return
  for (const entry of item.faq ?? []) {
    const root = entry.answer?.root as LexicalNode | undefined
    for (const { children } of root?.children ?? []) {
      if (!children || children.length < 3) continue
      const [lead, link, tail] = children.slice(-3)
      if (
        link.fields?.url !== seoPath ||
        !lead.text ||
        !['.', ' service.'].includes(tail.text ?? '')
      )
        continue
      const text = lead.text
        .replace(
          / Wer gezielt sichtbarer werden möchte, etwa vor Ort oder in KI-Suchen, nutzt unser Angebot $/,
          '',
        )
        .replace(
          / If you want to become more visible on purpose, for example locally or in AI search, see our $/,
          '',
        )
        .replace(/, und für mehr hilft unser Angebot $/, '.')
        .replace(/, and for more, see our $/, '.')
      if (text !== lead.text) children.splice(-3, 3, { ...lead, text })
    }
  }
}

function addToSelection<T extends { id: number }>(
  list: (number | T)[] | null | undefined,
  seoId: number,
  invoiceId: number,
) {
  const id = (entry: number | T) => (typeof entry === 'object' ? entry.id : entry)
  if (!list || list.some((entry) => id(entry) === invoiceId)) return
  const index = list.findIndex((entry) => id(entry) === seoId)
  if (index >= 0) list.splice(index, 0, invoiceId)
}

export async function updateInvoiceCatalogCopy(
  db: MigrateUpArgs['db'],
  invoiceId: number,
  seoId: number,
) {
  for (const table of ['services_overview', 'pricing', 'faq', 'services']) {
    for (const versioned of [false, true]) {
      const parent = sql.identifier(versioned ? `_${table}_v` : table)
      const locales = sql.identifier(versioned ? `_${table}_v_locales` : `${table}_locales`)
      const sectionsField = sql.identifier(versioned ? 'version_sections' : 'sections')
      const descriptionField = sql.identifier(
        versioned ? 'version_seo_description' : 'seo_description',
      )
      const slugField = sql.identifier(versioned ? 'version_slug' : 'slug')
      const latest = versioned ? sql`AND parent.latest` : sql``
      const shop = table === 'services' ? sql`AND parent.${slugField} = 'online-shop'` : sql``
      const { rows } = await db.execute<CopyRow>(sql`
        SELECT copy.id, copy._locale AS locale, copy.${sectionsField} AS sections, copy.${descriptionField} AS description
        FROM ${locales} copy
        JOIN ${parent} parent ON parent.id = copy._parent_id ${latest} ${shop};
      `)

      for (const { id, locale, sections, description } of rows) {
        const before = JSON.stringify(sections)
        for (const section of sections ?? []) {
          const columns = [
            section.column1,
            'column2' in section && section.column2,
            'column3' in section && section.column3,
          ]
          for (const column of columns) {
            if (!column) continue
            for (const item of column.content ?? []) {
              if (item.type === 'services') addToSelection(item.services, seoId, invoiceId)
              if (item.type === 'pricing') addToSelection(item.pricingServices, seoId, invoiceId)
              // Keep edited cards in place. Replace the starter SEO example with an invoice example.
              if (table === 'services_overview' && item.type === 'useCases') {
                const [oldTitle, oldProblem, oldSolution] = oldSeoUseCase[locale]
                const [title, problem, solution, icon] = invoiceUseCase(locale, invoiceId)
                const card = item.useCases?.find(
                  (entry) =>
                    entry.service === seoId &&
                    entry.title === oldTitle &&
                    entry.problem === oldProblem &&
                    entry.solution === oldSolution,
                )
                if (card)
                  Object.assign(card, { title, problem, solution, icon, service: invoiceId })
              }
              removeSeoReferral(item)
            }
          }
        }
        const next = JSON.stringify(sections)
        const nextDescription =
          table === 'services_overview' && description === seoDescription[locale]
            ? servicesOverviewDescription[locale]
            : description
        if (next === before && nextDescription === description) continue
        await db.execute(sql`
          UPDATE ${locales}
          SET ${sectionsField} = ${next}::jsonb, ${descriptionField} = ${nextDescription}
          WHERE id = ${id};
        `)
      }
    }
  }
}
