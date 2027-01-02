import type { WebsiteLocale } from '@/lib/pages'
import { faqEntries, sectionId, type FaqEntry } from '@/lib/website/faq'
import type { ContentSection, WebsitePage } from '@/lib/website/load'
import type { ContentItem, Service } from '@/payload-types'
import { isSiteIcon } from '@/fields/icons'
import { PricingTable } from '@/components/shop/pricing-table'
import { BrandMarks } from './brand-marks'
import { buttonClass, CmsLink } from './cms-link'
import { Collapsible } from './collapsible'
import { ComparisonTable } from './comparison-table'
import { Emphasis } from './emphasis'
import { HighlightCards } from './highlight-cards'
import { MediaImage } from './media-image'
import { Offer } from './offer'
import { OpenCards } from './open-cards'
import { ProcessFlow } from './process-flow'
import { ProcessSteps } from './process-steps'
import { RichText } from './rich-text'
import { selectServices, ServiceCards } from './service-cards'
import { SiteIcon } from './site-icon'
import { Testimonials } from './testimonials'
import { UseCaseList } from './use-case-list'
import { UseCases } from './use-cases'

type Steps = NonNullable<NonNullable<ContentItem>[number]['steps']>
type Facts = NonNullable<NonNullable<ContentItem>[number]['facts']>

// Static class names, so Tailwind generates them: one timeline column per step on large screens.
const timelineColumns: Record<number, string> = {
  2: 'lg:grid-cols-2',
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-4',
  5: 'lg:grid-cols-5',
  6: 'lg:grid-cols-6',
}

/**
 * Process steps joined by a line: vertical on phones and in narrow columns, horizontal on large
 * screens in a full-width section (up to six steps).
 */
function Timeline({ steps, horizontal }: { steps: Steps; horizontal: boolean }) {
  const across = horizontal ? timelineColumns[steps.length] : undefined
  return (
    <ol data-timeline="" className={across ? `grid lg:gap-6 ${across}` : 'grid'}>
      {steps.map((step, index) => {
        const last = index === steps.length - 1
        return (
          <li
            key={step.id ?? index}
            className={`relative flex gap-4 pb-8 last:pb-0 ${across ? 'lg:flex-col lg:pb-0' : ''}`}
          >
            {!last && (
              <>
                <span
                  aria-hidden="true"
                  className={`absolute top-11 bottom-1 left-5 w-px -translate-x-1/2 bg-linear-to-b from-primary/60 to-border ${across ? 'lg:hidden' : ''}`}
                />
                {across && (
                  <span
                    aria-hidden="true"
                    className="absolute top-5 -right-3 left-13 hidden h-px bg-linear-to-r from-primary/60 to-border lg:block"
                  />
                )}
              </>
            )}
            <span
              aria-hidden="true"
              className="relative flex size-10 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-chip text-sm font-semibold text-primary tabular-nums shadow-card"
            >
              {isSiteIcon(step.icon) ? (
                <>
                  <SiteIcon name={step.icon} size={18} />
                  {/* The step number moves to a small badge on the circle. */}
                  <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-[0.625rem] font-bold text-primary-foreground">
                    {index + 1}
                  </span>
                </>
              ) : (
                index + 1
              )}
            </span>
            <div className={`min-w-0 pt-2 ${across ? 'lg:pt-0' : ''}`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="font-semibold tracking-tight">{step.title}</h3>
                {step.note && (
                  <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted">
                    {step.note}
                  </span>
                )}
              </div>
              {step.text && (
                <p className="mt-1.5 text-sm leading-relaxed text-pretty text-muted">
                  <Emphasis text={step.text} />
                </p>
              )}
              <BrandMarks logos={step.logos} className="mt-3" />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// Four or eight cards fill rows of four on large screens instead of leaving one card alone.
const cardColumns = (count: number) =>
  count > 0 && count % 4 === 0 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3'

// Static class names, so Tailwind generates them: one column per fact on wide screens (up to four).
const factColumns: Record<number, string> = {
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
}

/**
 * A row of short facts without boxes: a large sage value above its label, divided by thin lines.
 * In a narrow column the facts stack.
 */
function Facts({ facts, narrow }: { facts: Facts; narrow: boolean }) {
  const across = narrow ? '' : (factColumns[facts.length] ?? 'sm:grid-cols-2')
  return (
    <dl data-facts="" className={`grid border-y border-border ${across}`}>
      {facts.map((fact, index) => (
        <div
          key={fact.id ?? index}
          className={`flex flex-col-reverse justify-end gap-1.5 border-border py-6 ${index > 0 ? 'border-t' : ''} ${
            narrow ? '' : 'sm:border-t-0 sm:px-6 sm:first:pl-1 sm:[&+&]:border-l lg:py-8'
          } ${!narrow && facts.length === 4 ? 'sm:[&:nth-child(3)]:border-l-0 sm:[&:nth-child(n+3)]:border-t lg:[&:nth-child(3)]:border-l lg:[&:nth-child(n+3)]:border-t-0' : ''}`}
        >
          <dt className="text-sm leading-snug text-pretty text-muted">{fact.label}</dt>
          <dd className="text-3xl font-semibold tracking-tight text-balance text-primary sm:text-4xl">{fact.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function sectionColumns(section: ContentSection) {
  return [
    section.column1,
    ...('column2' in section ? [section.column2] : []),
    ...('column3' in section ? [section.column3] : []),
  ]
}

function Item({ item, locale, columns, services, anchors, anchorPrefix }: { item: NonNullable<ContentItem>[number]; locale: WebsiteLocale; columns: number; services: Service[]; anchors: ReadonlyMap<FaqEntry, string>; anchorPrefix: string }) {
  switch (item.type) {
    case 'text':
      return <RichText data={item.text} locale={locale} />
    case 'image':
      return <MediaImage media={item.image} fit={item.imageFit} caption={item.caption} sizes={columns > 1 ? `(min-width: 1024px) ${Math.round(100 / columns)}vw, 100vw` : '100vw'} />
    case 'cards':
      if (item.cardStyle === 'open') {
        return <OpenCards cards={item.cards ?? []} />
      }
      if (item.cardStyle === 'highlight') {
        return <HighlightCards cards={item.cards ?? []} numbered={Boolean(item.numbered)} />
      }
      return (
        <ol data-content-cards="" className={`grid gap-4 ${columns === 1 ? cardColumns(item.cards?.length ?? 0) : ''}`}>
          {item.cards?.map((card, index) => (
            <li key={card.id ?? index} className="flex flex-col rounded-2xl border border-border bg-surface p-6 shadow-card">
              {item.numbered ? (
                <span aria-hidden="true" className="mb-5 flex size-11 items-center justify-center rounded-xl border border-primary/20 bg-chip text-sm font-semibold text-primary tabular-nums">
                  {index + 1}
                </span>
              ) : (
                isSiteIcon(card.icon) && (
                  <span className="mb-5 flex size-11 items-center justify-center rounded-xl border border-primary/20 bg-chip text-primary">
                    <SiteIcon name={card.icon} size={22} />
                  </span>
                )
              )}
              <h3 className="font-semibold tracking-tight">{card.title}</h3>
              {card.text && (
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  <Emphasis text={card.text} />
                </p>
              )}
              {(card.tag?.trim() || Boolean(card.logos?.length)) && (
                <div data-card-meta="" className="mt-auto pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border pt-4">
                    {card.tag?.trim() && (
                      <p className="flex items-baseline gap-2 text-xs leading-snug font-medium text-primary">
                        <span aria-hidden="true" className="size-1.5 shrink-0 -translate-y-px rounded-full bg-primary" />
                        {card.tag}
                      </p>
                    )}
                    <BrandMarks logos={card.logos} />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
      )
    case 'steps':
      if (item.stepsLayout === 'flow') {
        return <ProcessFlow steps={item.steps ?? []} wide={columns === 1} />
      }
      return item.stepsLayout === 'detailed' ? (
        <ProcessSteps steps={item.steps ?? []} locale={locale} anchorPrefix={anchorPrefix} />
      ) : (
        <Timeline steps={item.steps ?? []} horizontal={columns === 1} />
      )
    case 'facts':
      return <Facts facts={item.facts ?? []} narrow={columns > 1} />
    case 'offer':
      return (
        <Offer
          service={item.offerService}
          layout={item.offerLayout ?? 'extras'}
          locale={locale}
          wide={columns === 1}
        />
      )
    case 'faq':
      return (
        <div data-content-faq="" className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-card">
          {item.faq?.map((entry, index) => (
            <Collapsible
              key={entry.id ?? index}
              id={anchors.get(entry)}
              className="px-6 py-4"
              summaryClassName="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden"
              summary={
                <>
                  {entry.question}
                  <span aria-hidden="true" className="collapsible-icon flex size-7 shrink-0 items-center justify-center rounded-full bg-chip text-lg leading-none text-primary [--collapsible-turn:45deg]">+</span>
                </>
              }
            >
              <div className="pt-3">
                <RichText data={entry.answer} locale={locale} />
              </div>
            </Collapsible>
          ))}
        </div>
      )
    case 'pricing':
      return <PricingTable selected={item.pricingServices} cards={item.pricingCards ?? []} locale={locale} />
    case 'comparison':
      return <ComparisonTable columns={item.tableColumns ?? []} rows={item.tableRows ?? []} locale={locale} />
    case 'testimonials':
      return <Testimonials testimonials={item.testimonials ?? []} wide={columns === 1} />
    case 'useCases':
      return item.useCasesLayout === 'list' ? (
        <UseCaseList useCases={item.useCases ?? []} />
      ) : (
        <UseCases useCases={item.useCases ?? []} wide={columns === 1} />
      )
    case 'services':
      return <ServiceCards services={selectServices(item.services, services)} showPrices={item.showServicePrices} />
    case 'buttons':
      return (
        <div data-content-actions="" className="flex flex-wrap gap-3">
          {item.buttons?.map((button) => (
            <CmsLink key={button.id} link={button.link} className={buttonClass(button.appearance)}>
              {button.label}
            </CmsLink>
          ))}
        </div>
      )
    default:
      return null
  }
}

/**
 * Section backgrounds, each one step from the page so the cards inside stand out. The classes after
 * the panel (section-dots, tone-accent, tone-strong) live in globals.css: the dot grid, and local
 * color tokens so every content item inside a lighter or olive panel adapts.
 */
const panel = 'relative isolate overflow-hidden rounded-[2rem] border p-6 sm:p-10'
const tones = {
  plain: 'py-8 sm:py-12',
  surface: `${panel} section-dots border-border bg-tint`,
  accent: `${panel} tone-accent border-border bg-accent`,
  strong: `${panel} tone-strong section-dots`,
} as const

export function Sections({ sections, locale, services = [], offset = 0 }: { sections: WebsitePage['sections']; locale: WebsiteLocale; services?: Service[]; /** Sections of the page before these, so anchors go on counting. */ offset?: number }) {
  if (!sections?.length) return null
  // Each FAQ answer gets an anchor from its question, so /faq#question links open it.
  const anchors = new Map(faqEntries(sections).map(({ entry, anchor }) => [entry, anchor]))
  return (
    <div className="space-y-8 pb-8 sm:space-y-12">
      {sections.map((section, index) => {
        const columns = sectionColumns(section)
        const id = sectionId(offset + index)
        const hasHeading = section.eyebrow?.trim() || section.title?.trim() || section.subtitle?.trim()
        // "Beside": the heading takes a narrow left column on wide screens (1280 px and up) and stays above otherwise.
        const beside = Boolean(hasHeading) && section.headingPosition === 'beside'
        return (
          <section
            key={section.id ?? index}
            id={id}
            data-section-tone={section.tone ?? 'plain'}
            aria-labelledby={section.title?.trim() ? `${id}-title` : undefined}
            data-heading={beside ? 'beside' : undefined}
            className={`${tones[section.tone ?? 'plain'] ?? tones.plain} ${beside ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] xl:gap-12' : ''}`}
          >
            {hasHeading && (
              <div data-section-heading="" className={`mb-8 max-w-2xl ${beside ? 'xl:sticky xl:top-28 xl:mb-0 xl:self-start xl:pt-2' : ''}`}>
                {section.eyebrow?.trim() && <p data-section-eyebrow="" className="mb-3 text-xs font-semibold tracking-[0.16em] text-primary uppercase">{section.eyebrow}</p>}
                {section.title?.trim() && (
                  <h2 id={`${id}-title`} className="text-2xl font-semibold tracking-tight text-balance sm:text-[2rem] sm:leading-tight">
                    {section.title}
                  </h2>
                )}
                {section.subtitle?.trim() && <p className="mt-4 leading-relaxed text-pretty text-muted">{section.subtitle}</p>}
              </div>
            )}
            <div
              className={`grid gap-8 ${columns.length === 2 ? 'md:grid-cols-2' : columns.length === 3 ? 'lg:grid-cols-3' : ''} ${section.alignment === 'center' ? 'items-center' : 'items-start'}`}
            >
              {columns.map((column, columnIndex) => (
                <div key={columnIndex} className="min-w-0 space-y-6">
                  {column?.content?.map((item, itemIndex) => (
                    <Item
                      key={item.id ?? itemIndex}
                      item={item}
                      locale={locale}
                      columns={columns.length}
                      services={services}
                      anchors={anchors}
                      // Links to detailed steps: #section-3-step-2 for the section's first item.
                      anchorPrefix={columnIndex === 0 && itemIndex === 0 ? id : `${id}-${columnIndex + 1}-${itemIndex + 1}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
