import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { buttonClass, CmsLink } from '@/components/site/cms-link'
import { ContactDetails } from '@/components/site/contact-details'
import { ContactForm } from '@/components/site/contact-form'
import { JsonLd } from '@/components/site/json-ld'
import { PageBand } from '@/components/site/page-band'
import { Sections } from '@/components/site/sections'
import { websitePageMetadata, type PageProps } from '@/components/site/website-page'
import { ClientMessages } from '@/i18n/client-messages'
import type { WebsiteLocale } from '@/lib/pages'
import {
  loadFooter,
  loadPage,
  loadProducts,
  loadServices,
  usesServiceCards,
  type WebsitePage,
} from '@/lib/website/load'
import { faqJsonLd } from '@/lib/website/structured-data'

export function generateMetadata(props: PageProps) {
  return websitePageMetadata('contact', props)
}

const retiredCopy = new Set([
  'Platzhalter: Kontaktdaten und Anfrageformular werden hier ergänzt.',
  'Placeholder: Contact details and the enquiry form will be added here.',
])

function contactSections(sections: WebsitePage['sections']) {
  return sections?.map((section) => {
    if (section.blockType !== 'twoColumns' || section.column2?.content?.length !== 1) return section
    const item = section.column2.content[0]
    const paragraph = item.text?.root.children
    if (item.type !== 'text' || paragraph?.length !== 1 || paragraph[0].type !== 'paragraph')
      return section
    const nodes = paragraph[0].children
    if (!Array.isArray(nodes) || !nodes.every((node) => node.type === 'text')) return section
    if (!retiredCopy.has(nodes.map((node) => node.text).join(''))) return section
    const { column2: _placeholder, ...content } = section
    return { ...content, blockType: 'fullWidth' as const }
  })
}

export default async function ContactPage({ params }: PageProps) {
  const locale = (await params).locale as WebsiteLocale
  setRequestLocale(locale)
  const [page, { footer }, products, t] = await Promise.all([
    loadPage('contact', locale),
    loadFooter(locale),
    loadProducts(locale),
    getTranslations('Contact'),
  ])
  if (!page) notFound()
  const sections = contactSections(page.sections)
  const services = usesServiceCards(sections) ? await loadServices(locale) : []
  return (
    <>
      <PageBand />
      <header className="max-w-3xl pt-10 pb-8 sm:pt-16 sm:pb-11">
        <p
          data-page-eyebrow=""
          className="mb-4 text-xs font-semibold tracking-[0.18em] text-primary uppercase"
        >
          {page.eyebrow?.trim() || t('eyebrow')}
        </p>
        <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
          {page.title?.trim() || t('title')}
        </h1>
        {page.subtitle?.trim() && (
          <p className="mt-4 max-w-xl text-base leading-relaxed text-pretty text-muted sm:text-lg">
            {page.subtitle}
          </p>
        )}
        {page.actions?.length ? (
          <div className="mt-5 flex flex-wrap gap-3">
            {page.actions.map((action) => (
              <CmsLink
                key={action.id}
                link={action.link}
                className={buttonClass(action.appearance)}
              >
                {action.label}
              </CmsLink>
            ))}
          </div>
        ) : null}
      </header>
      <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-[minmax(0,0.83fr)_minmax(0,1.5fr)]">
        <ContactDetails contact={footer?.contact} />
        <ClientMessages namespaces={['Contact']}>
          <ContactForm products={products.map(({ slug, title }) => ({ slug, title }))} />
        </ClientMessages>
      </div>
      <Sections sections={sections} locale={locale} services={services} />
      <JsonLd data={faqJsonLd(sections)} />
    </>
  )
}
