import { getTranslations } from 'next-intl/server'

import { ExtraIcon } from './extra-icons'
import styles from './pricing-table.module.css'

import { buttonClass, CmsLink } from '@/components/site/cms-link'
import { Collapsible } from '@/components/site/collapsible'
import { Emphasis } from '@/components/site/emphasis'
import { SiteIcon } from '@/components/site/site-icon'
import { Link } from '@/i18n/navigation'
import { orderPath, quotePath, servicePath, type WebsiteLocale } from '@/lib/pages'
import { orderingConfig } from '@/lib/shop/config'
import { formatEuros } from '@/lib/shop/money'
import { offerView, type OfferView } from '@/lib/shop/offer'
import { maintenancePriceOf } from '@/lib/shop/order-page'
import type { VatRate } from '@/lib/shop/types'
import { loadServices, loadShopSettings } from '@/lib/website/load'
import type { ContentItem, Service } from '@/payload-types'

type PricingCard = NonNullable<NonNullable<ContentItem>[number]['pricingCards']>[number]
type Shop = Awaited<ReturnType<typeof getTranslations<'Shop'>>>
type Orderable = Extract<OfferView, { kind: 'order' | 'inquiry' }>

function Check({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      className={`mt-0.5 shrink-0 text-primary ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5 12 4 4 10-10" />
    </svg>
  )
}

function ServiceTab({ id, title }: { id: string; title: string }) {
  return (
    <p id={id} className={styles.tab}>
      {title}
    </p>
  )
}

/** "one-off · no VAT added (§19 UStG)", following the live shop VAT setting. */
const priceTerms = (shop: Shop, vatRate: VatRate) =>
  `${shop('oneOff')} · ${vatRate === 0 ? shop('vatNone') : shop('vatPlus', { rate: vatRate })}`

function Price({ view, shop, locale }: { view: Orderable; shop: Shop; locale: WebsiteLocale }) {
  return (
    <div className={styles.price}>
      <p className="flex flex-wrap items-baseline justify-center gap-x-2 tabular-nums">
        <span className="text-sm font-medium text-muted">{shop('from')}</span>{' '}
        <strong>{formatEuros(view.base.price, locale)}</strong>
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">{priceTerms(shop, view.vatRate)}</p>
    </div>
  )
}

function Facts({ view, shop, locale }: { view: Orderable; shop: Shop; locale: WebsiteLocale }) {
  return (
    <ul className="space-y-2.5 text-sm">
      <li className="flex items-center gap-2.5">
        <span className="text-primary">
          <SiteIcon name="clock" size={18} />
        </span>
        {shop('baseDays', { days: view.base.days })}
      </li>
      {view.depositPercent > 0 && (
        <li className="flex items-center gap-2.5">
          <span className="text-primary">
            <SiteIcon name="payment" size={18} />
          </span>
          {shop('depositStart', { percent: view.depositPercent })}
        </li>
      )}
      {view.maintenancePrice && (
        <li className="flex items-center gap-2.5">
          <span className="text-primary">
            <SiteIcon name="support" size={18} />
          </span>
          {shop('maintenanceFrom', { price: formatEuros(view.maintenancePrice, locale) })}
        </li>
      )}
    </ul>
  )
}

function Actions({
  view,
  shop,
  detailsLabel,
}: {
  view: Orderable
  shop: Shop
  detailsLabel: string
}) {
  return (
    <div className={styles.actions}>
      <Link
        href={view.kind === 'order' ? orderPath(view.slug) : quotePath(view.slug)}
        className={buttonClass('primary')}
      >
        {view.kind === 'order' ? shop('configureAndOrder') : shop('requestQuote')}
        <span aria-hidden="true">→</span>
      </Link>
      <Link
        href={servicePath(view.slug)}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-sm text-sm font-medium text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-primary"
      >
        {detailsLabel} <span aria-hidden="true">›</span>
      </Link>
    </div>
  )
}

/**
 * "Included in every order", collapsed by default: a summary row with the number of points that
 * slides open (src/components/site/collapsible.tsx). Native <details>, so it works without
 * JavaScript and keyboard users open it with Enter or Space.
 */
function Includes({
  items,
  title,
  countLabel,
}: {
  items: string[]
  title: string
  countLabel: string
}) {
  if (!items.length) return null
  return (
    <Collapsible
      data-includes=""
      className="group"
      summaryClassName="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl border border-border bg-chip/45 px-3 py-3 text-sm font-semibold transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary group-open:border-primary/30 [&::-webkit-details-marker]:hidden"
      summary={
        <>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {title}
            <span className="rounded-full bg-chip px-2 py-0.5 text-xs font-medium text-primary tabular-nums">
              {countLabel}
            </span>
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="collapsible-icon shrink-0 text-primary"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </>
      }
    >
      <ul className="space-y-2.5 px-1 pt-4 text-sm leading-relaxed">
        {items.map((text, index) => (
          <li key={index} className="flex gap-2.5">
            <Check />
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </Collapsible>
  )
}

function Extras({
  view,
  shop,
  locale,
  title,
  limit,
}: {
  view: Orderable
  shop: Shop
  locale: WebsiteLocale
  title: string
  limit: number
}) {
  if (!view.extras.length) return null
  const rows = view.extras.map((extra) => (
    <li key={extra.id} className={styles.extraRow}>
      <span className={styles.extraIcon}>
        <ExtraIcon name={extra.icon} size={17} />
      </span>
      <span>{extra.title}</span>
      <strong>{shop('extraPrice', { price: formatEuros(extra.price, locale) })}</strong>
    </li>
  ))
  return (
    <section className={styles.extras} aria-label={title}>
      <h3>{title}</h3>
      <ul>{rows.slice(0, limit)}</ul>
      {rows.length > limit && (
        <details className={styles.more}>
          <summary>
            <span className={styles.closedLabel}>
              {shop('moreExtras', { count: rows.length - limit })}
            </span>
            <span className={styles.openLabel}>{shop('fewerExtras')}</span>
            <span className={styles.chevron} aria-hidden="true" />
          </summary>
          <ul>{rows.slice(limit)}</ul>
        </details>
      )}
    </section>
  )
}

function ServiceCard({
  view,
  shop,
  locale,
  labels,
  featured = false,
}: {
  view: Orderable
  shop: Shop
  locale: WebsiteLocale
  labels: Labels
  featured?: boolean
}) {
  const titleId = `price-${view.slug}`
  return (
    <article
      aria-labelledby={`${titleId}-service ${titleId}`}
      data-pricing-card={featured ? 'featured' : 'service'}
      className={styles.card}
    >
      <ServiceTab id={`${titleId}-service`} title={view.title} />
      <header className={styles.header}>
        {featured && view.kind === 'order' && (
          <p className="mb-2 text-xs font-medium text-primary">{shop('orderOnline')}</p>
        )}
        <h2 id={titleId} className={styles.packageName}>
          {view.base.name}
        </h2>
        {featured && view.base.description && (
          <p className="mx-auto mt-2 max-w-md text-sm text-pretty text-muted">
            {view.base.description}
          </p>
        )}
        <Price view={view} shop={shop} locale={locale} />
      </header>
      <div className={styles.contents}>
        <div className="space-y-4">
          <Facts view={view} shop={shop} locale={locale} />
          <Includes
            items={view.base.includes}
            title={labels.included}
            countLabel={shop('includedCount', { count: view.base.includes.length })}
          />
        </div>
        <Extras
          view={view}
          shop={shop}
          locale={locale}
          title={labels.extras}
          limit={featured ? 6 : 3}
        />
      </div>
      <Actions view={view} shop={shop} detailsLabel={shop('serviceDetails')} />
    </article>
  )
}

/** A service with "price on request". */
function QuoteCard({
  service,
  shop,
  locale,
}: {
  service: Service
  shop: Shop
  locale: WebsiteLocale
}) {
  const maintenance = maintenancePriceOf(service)
  const titleId = `price-${service.slug}`
  return (
    <article aria-labelledby={titleId} data-pricing-card="quote" className={styles.card}>
      <h2 id={titleId} className={styles.tab}>
        {service.title}
      </h2>
      <div className={styles.header}>
        <p className={styles.packageName}>{shop('priceOnRequest')}</p>
      </div>
      <div className={styles.contents}>
        <p className="text-sm leading-relaxed text-pretty text-muted">{service.summary}</p>
        {maintenance && (
          <p className="mt-3 flex items-center gap-2.5 text-sm">
            <span className="text-primary">
              <SiteIcon name="support" size={18} />
            </span>
            {shop('maintenanceFrom', { price: formatEuros(maintenance, locale) })}
          </p>
        )}
      </div>
      <div className={styles.actions}>
        <Link href={quotePath(service.slug)} className={buttonClass('secondary')}>
          {shop('requestQuote')}
        </Link>
      </div>
    </article>
  )
}

/** An editor card for an offer without an online price (maintenance, custom projects). */
function EditorCard({ entry, index }: { entry: PricingCard; index: number }) {
  const titleId = `price-card-${index}`
  return (
    <article
      aria-labelledby={titleId}
      data-pricing-card="custom"
      className={`${styles.card} p-6 sm:p-8`}
    >
      <h2 id={titleId} className="text-xl font-semibold tracking-tight">
        {entry.title}
      </h2>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-primary">{entry.price}</p>
      {entry.text && (
        <p className="mt-3 text-sm leading-relaxed text-pretty text-muted">
          <Emphasis text={entry.text} />
        </p>
      )}
      {entry.features?.length ? (
        <ul className="mt-5 space-y-2.5 border-t border-border pt-5 text-sm leading-relaxed">
          {entry.features.map((feature, featureIndex) => (
            <li key={feature.id ?? featureIndex} className="flex gap-2.5">
              <Check />
              <span>
                <Emphasis text={feature.text} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {entry.button?.label && (
        <div className="mt-auto pt-8">
          <CmsLink link={entry.button.link} className={buttonClass('secondary')}>
            {entry.button.label}
          </CmsLink>
        </div>
      )}
    </article>
  )
}

type Labels = { included: string; extras: string }

// Static class names, so Tailwind generates them.
const serviceColumns = (count: number) =>
  count === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'
const cardColumns = (count: number) =>
  count === 1 ? '' : count === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'

/**
 * Pricing table: services with online prices (one alone becomes a wide featured card) and quote
 * services, then optional editor cards, then what applies to every price. All prices, extras and
 * the VAT wording are read live from the published services and the shop settings.
 */
export async function PricingTable({
  selected,
  cards = [],
  locale,
}: {
  selected?: (number | Service)[] | null
  cards?: PricingCard[]
  locale: WebsiteLocale
}) {
  const [services, settings, shop, servicesText] = await Promise.all([
    loadServices(locale),
    loadShopSettings(locale),
    getTranslations({ locale, namespace: 'Shop' }),
    getTranslations({ locale, namespace: 'Services' }),
  ])
  const ids = selected?.length
    ? selected.map((entry) => (typeof entry === 'object' ? entry.id : entry))
    : null
  const chosen = ids
    ? ids
        .map((id) => services.find((service) => service.id === id))
        .filter((service): service is Service => Boolean(service))
    : services
  const listed = chosen.flatMap((service): { service: Service; view: Orderable | null }[] => {
    const mode = orderingConfig(service).mode
    if (mode === 'quote') return [{ service, view: null }]
    if (mode !== 'order' || !settings.orderingEnabled) return []
    const view = offerView(service, settings)
    return view && view.kind !== 'quote' ? [{ service, view }] : []
  })
  const extraCards = cards.filter((entry) => entry.title?.trim())
  if (!listed.length && !extraCards.length) return null

  const labels: Labels = { included: shop('includedTitle'), extras: servicesText('offerExtras') }
  const featured = listed.length === 1 && Boolean(listed[0].view)
  const assurances = [
    shop('assureFixed'),
    settings.vatRate === 0
      ? shop('assureVatNone')
      : shop('assureVatPlus', { rate: settings.vatRate }),
    shop('assureStripe'),
    shop('assureExtras'),
  ]

  return (
    <section aria-label={shop('gridLabel')} data-pricing-table="" className="space-y-5">
      {listed.length > 0 && (
        <div
          className={`grid gap-x-5 gap-y-8 pt-2 ${listed.length > 1 ? serviceColumns(listed.length) : ''}`}
        >
          {listed.map(({ service, view }) =>
            view ? (
              <ServiceCard
                key={service.id}
                view={view}
                shop={shop}
                locale={locale}
                labels={labels}
                featured={featured}
              />
            ) : (
              <QuoteCard key={service.id} service={service} shop={shop} locale={locale} />
            ),
          )}
        </div>
      )}
      {extraCards.length > 0 && (
        <div className={`grid gap-5 ${cardColumns(extraCards.length)}`}>
          {extraCards.map((entry, index) => (
            <EditorCard key={entry.id ?? index} entry={entry} index={index} />
          ))}
        </div>
      )}
      <div data-price-assurances="" className="pt-4">
        <ul
          aria-label={shop('assuranceLabel')}
          className="flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm text-muted"
        >
          {assurances.map((text, index) => (
            <li key={index} className="flex items-center gap-2">
              <Check className="mt-0" />
              {text}
            </li>
          ))}
        </ul>
        {settings.priceNote && (
          <p className="mt-4 text-center text-xs text-muted">{settings.priceNote}</p>
        )}
      </div>
    </section>
  )
}
