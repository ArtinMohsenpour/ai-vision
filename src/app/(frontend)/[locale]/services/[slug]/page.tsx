import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { buttonClass } from '@/components/site/cms-link'
import { Emphasis } from '@/components/site/emphasis'
import { GuideList } from '@/components/site/guide-list'
import { JsonLd } from '@/components/site/json-ld'
import { isPublicMedia, MediaImage } from '@/components/site/media-image'
import { Sections } from '@/components/site/sections'
import { ServiceHero } from '@/components/site/service-hero'
import { StickyCta } from '@/components/site/sticky-cta'
import { isSlug } from '@/fields/slug'
import { Link } from '@/i18n/navigation'
import { orderPath, quotePath, servicePath, type WebsiteLocale } from '@/lib/pages'
import { orderingConfig } from '@/lib/shop/config'
import { formatEuros } from '@/lib/shop/money'
import { offerView } from '@/lib/shop/offer'
import {
  loadGuidesForService,
  loadService,
  loadServices,
  loadShopSettings,
  usesServiceCards,
} from '@/lib/website/load'
import { SITE_NAME, seoMetadata } from '@/lib/website/metadata'
import { faqJsonLd, serviceJsonLd } from '@/lib/website/structured-data'

type Props = { params: Promise<{ locale: string; slug: string }> }

// Rendered on first visit, then cached until content is published (see the locale layout).
export function generateStaticParams() {
  return []
}

async function serviceFor(params: Props['params']) {
  const { locale, slug } = await params
  if (!isSlug(slug)) return { locale: locale as WebsiteLocale, service: null }
  return {
    locale: locale as WebsiteLocale,
    service: await loadService(slug, locale as WebsiteLocale),
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, service } = await serviceFor(params)
  if (!service) return {}
  return seoMetadata({
    path: servicePath(service.slug),
    seo: service.seo,
    fallbackTitle: `${service.title} | ${SITE_NAME}`,
    fallbackDescription: service.summary,
    locale,
  })
}

export default async function ServicePage({ params }: Props) {
  const { locale, service } = await serviceFor(params)
  setRequestLocale(locale)
  if (!service) notFound()
  const [t, shop, services, settings, guides, guidesT] = await Promise.all([
    getTranslations({ locale, namespace: 'Services' }),
    getTranslations({ locale, namespace: 'Shop' }),
    usesServiceCards(service.sections) ? loadServices(locale) : Promise.resolve([]),
    loadShopSettings(locale),
    loadGuidesForService(service.id, locale),
    getTranslations({ locale, namespace: 'Guides' }),
  ])
  const orderable = settings.orderingEnabled && orderingConfig(service).mode === 'order'
  const image = isPublicMedia(service.image) ? service.image : null
  // Key points repeat what the heading's highlights already say, so they only show for a
  // service without highlights.
  const hasHighlights = (service.heroFeatures ?? []).some((feature) => feature.label?.trim())
  const keyPoints = hasHighlights ? [] : (service.keyPoints ?? [])
  // Live price and delivery facts from the package (never typed into the page).
  const view = offerView(service, settings)
  const priced = view && view.kind !== 'quote' ? view : null
  const price = priced ? `${shop('from')} ${formatEuros(priced.base.price, locale)}` : null
  const vat = settings.vatRate === 0 ? shop('vatNone') : shop('vatPlus', { rate: settings.vatRate })
  const facts = priced
    ? [
        price!,
        `${shop('oneOff')} · ${vat}`,
        shop('baseDays', { days: priced.base.days }),
        ...(priced.depositPercent > 0
          ? [shop('depositShort', { percent: priced.depositPercent })]
          : []),
      ]
    : view?.kind === 'quote'
      ? [shop('priceOnRequest')]
      : []
  // A service that sells anything but can't be ordered online right now gets the quote form.
  const mainHref = orderable
    ? orderPath(service.slug)
    : view
      ? quotePath(service.slug)
      : { pathname: '/contact', query: { service: service.slug } }
  const mainLabel = orderable
    ? shop('configureAndOrder')
    : view?.kind === 'quote'
      ? shop('requestQuote')
      : t('cta')
  return (
    <>
      <ServiceHero
        slug={service.slug}
        title={service.title}
        summary={service.summary}
        heroFeatures={service.heroFeatures}
        facts={facts}
        actions={
          <>
            <Link href={mainHref} className={buttonClass('primary')}>
              {mainLabel}
            </Link>
            {orderable && (
              <Link
                href={quotePath(service.slug)}
                className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
              >
                {t('offerCustom')}
              </Link>
            )}
          </>
        }
      />
      {keyPoints.length > 0 || image ? (
        <section
          className={`grid items-center gap-8 pb-8 sm:pb-12 ${image ? 'lg:grid-cols-2' : ''}`}
        >
          {keyPoints.length > 0 && (
            <div
              data-key-points=""
              className="section-dots relative isolate overflow-hidden rounded-[2rem] border border-border bg-tint p-6 sm:p-10"
            >
              <h2 className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                {t('atAGlance')}
              </h2>
              <ul className={`mt-6 grid gap-x-10 gap-y-5 ${image ? '' : 'sm:grid-cols-2'}`}>
                {keyPoints.map((point) => (
                  <li key={point.id} className="flex gap-3.5 leading-relaxed">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-chip text-primary"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="14"
                        height="14"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m5 12 4 4 10-10" />
                      </svg>
                    </span>
                    <span className="text-muted">
                      <Emphasis text={point.text} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <MediaImage media={image} fit="landscape" />
        </section>
      ) : null}
      <Sections sections={service.sections} locale={locale} services={services} />
      {guides.length > 0 && (
        <section data-related-guides="" className="pb-12">
          <h2 className="mb-8 text-2xl font-semibold tracking-tight text-balance">
            {guidesT('relatedTitle')}
          </h2>
          <GuideList guides={guides} locale={locale} grouped={false} />
        </section>
      )}
      <JsonLd data={serviceJsonLd(locale, service, settings)} />
      <JsonLd data={faqJsonLd(service.sections)} />
      {(price || view?.kind === 'quote') && (
        <StickyCta
          price={price ?? shop('priceOnRequest')}
          note={priced ? shop('oneOff') : service.title}
          href={mainHref}
          label={mainLabel}
        />
      )}
    </>
  )
}
