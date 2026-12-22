import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Link } from '@/i18n/navigation'
import { AI_START_SLUG, aiStartHighlights } from '@/lib/website/ai-start-highlights'
import { CHAT_ASSISTANT_SLUG, chatAssistantHighlights } from '@/lib/website/chat-assistant-highlights'
import { E_INVOICE_SLUG, eInvoiceHighlights } from '@/lib/website/e-invoice-highlights'
import { onlineShopHighlights } from '@/lib/website/online-shop-highlights'
import type { Service } from '@/payload-types'
import { AnimatedServiceHighlight } from './animated-service-highlight'
import { isPublicMedia, ResponsiveImage } from './media-image'
import { PageBand } from './page-band'
import styles from './service-hero.module.css'

// Static class names, so Tailwind generates them. Two per row on phones; on large screens three or
// six highlights fill rows of three, other counts rows of four.
const highlightColumns = (count: number) =>
  count % 3 === 0 && count % 4 !== 0 ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'

// Match the actual illustration so the loop follows it when an editor reorders the cards.
const animatedHighlightStills = new Map([
  [AI_START_SLUG, new Set(aiStartHighlights.map(({ filename }) => filename))],
  [CHAT_ASSISTANT_SLUG, new Set(chatAssistantHighlights.map(({ filename }) => filename))],
  [
    'websites',
    new Set([
      'rheino-highlight-fast-loading.webp',
      'rheino-highlight-built-for-phones.webp',
      'rheino-highlight-search-friendly.webp',
      'rheino-highlight-privacy-friendly.webp',
      'rheino-highlight-readable-for-everyone.webp',
      'rheino-highlight-grows-with-you.webp',
    ]),
  ],
  [E_INVOICE_SLUG, new Set(eInvoiceHighlights.map(({ filename }) => filename))],
  ['online-shop', new Set(onlineShopHighlights.map(({ filename }) => filename))],
  [
    'software-und-apps',
    new Set([
      'rheino-highlight-custom-web-apps.webp',
      'rheino-highlight-internal-tools.webp',
      'rheino-highlight-integrations.webp',
      'rheino-highlight-clear-project-scope.webp',
      'rheino-highlight-delivery-in-stages.webp',
      'rheino-highlight-maintenance-after-launch.webp',
    ]),
  ],
  [
    'seo-und-ki-suche',
    new Set([
      'rheino-highlight-technical-seo-review.webp',
      'rheino-highlight-google-visibility.webp',
      'rheino-highlight-local-search.webp',
      'rheino-highlight-map-listings.webp',
      'rheino-highlight-answers-real-questions.webp',
      'rheino-highlight-ai-search-visibility.webp',
    ]),
  ],
  [
    'ki-automatisierung',
    new Set([
      'rheino-highlight-less-repetitive-work.webp',
      'rheino-highlight-connects-tools.webp',
      'rheino-highlight-data-transfers.webp',
      'rheino-highlight-invoice-workflows.webp',
      'rheino-highlight-self-hosting.webp',
      'rheino-highlight-documented-workflows.webp',
    ]),
  ],
])

/**
 * Service page heading: the faint Rhine still behind the navbar (like the other marketing pages),
 * the service name centred in the Rheino display face, the summary and actions, and the service's
 * highlights ("Highlights" in the admin) as a grid of small cards. The animated service map
 * stays on the home page only.
 */
export async function ServiceHero({
  slug,
  title,
  summary,
  heroFeatures,
  facts = [],
  actions,
}: Pick<Service, 'slug' | 'title' | 'summary' | 'heroFeatures'> & {
  /** Live price and delivery facts from the package, the price first ("from €200", ...). */
  facts?: string[]
  actions: ReactNode
}) {
  const t = await getTranslations('Services')
  const highlights = (heroFeatures ?? []).filter((feature) => feature.label?.trim())

  return (
    <>
      <PageBand />
      <section
        data-service-hero=""
        aria-labelledby="service-hero-title"
        className="pt-8 pb-10 sm:pt-14 sm:pb-14"
      >
        <div className="mx-auto max-w-4xl text-center">
          <nav aria-label={t('breadcrumb')} className="text-sm text-muted">
            <Link href="/services" className="hover:text-foreground">
              {t('overview')}
            </Link>
            <span aria-hidden="true" className="px-2 text-primary/70">
              /
            </span>
            <span aria-current="page" className="text-foreground/80">
              {title}
            </span>
          </nav>
          <h1 id="service-hero-title" className={`mt-6 text-balance ${styles.title}`}>
            {title}
          </h1>
          <span aria-hidden="true" className={styles.rule} />
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-pretty text-muted">
            {summary}
          </p>
          {facts.length > 0 && (
            <ul
              role="list"
              aria-label={t('priceFacts')}
              data-price-facts=""
              className="mt-7 flex flex-wrap justify-center gap-2 text-[0.8125rem]"
            >
              {facts.map((fact, index) => (
                <li
                  key={index}
                  className={`rounded-full border px-3 py-1.5 ${
                    index === 0
                      ? 'border-primary/40 bg-chip font-semibold text-foreground tabular-nums'
                      : 'border-border bg-surface/60 text-muted'
                  }`}
                >
                  {fact}
                </li>
              ))}
            </ul>
          )}
          <div
            data-service-actions=""
            className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-3"
          >
            {actions}
          </div>
        </div>

        {highlights.length > 0 && (
          <ul
            role="list"
            aria-label={t('heroFeatures')}
            className={`mx-auto mt-12 grid max-w-5xl gap-3 sm:mt-14 ${highlightColumns(highlights.length)}`}
          >
            {highlights.map(({ id, label, image }, index) => {
              const media = isPublicMedia(image) ? image : null
              const filename = media?.filename
              const clip =
                filename && animatedHighlightStills.get(slug)?.has(filename)
                  ? `/service-highlights/${filename.replace(/\.webp$/, '.mp4')}`
                  : undefined
              const studioFilm = clip && slug === 'software-und-apps'
              const contents = (
                <>
                  {studioFilm ? (
                    <Image
                      src={`/service-highlights/${filename}`}
                      width={768}
                      height={512}
                      alt=""
                      unoptimized
                      className={styles.highlightImage}
                    />
                  ) : (
                    media && (
                      <ResponsiveImage
                        media={media}
                        alt=""
                        sizes="(min-width: 1024px) 340px, 50vw"
                        className={styles.highlightImage}
                      />
                    )
                  )}
                  <span className={styles.highlightLabel}>{label}</span>
                </>
              )

              return clip ? (
                <AnimatedServiceHighlight
                  key={id ?? index}
                  src={clip}
                  preload={studioFilm ? 'metadata' : slug === 'websites' ? 'none' : 'auto'}
                >
                  {contents}
                </AnimatedServiceHighlight>
              ) : (
                <li key={id ?? index} className={styles.highlight}>
                  {contents}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}
