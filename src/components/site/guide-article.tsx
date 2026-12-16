import { getFormatter, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Link } from '@/i18n/navigation'
import { servicePath, type WebsiteLocale } from '@/lib/pages'
import { offerView } from '@/lib/shop/offer'
import { guideDates } from '@/lib/website/guides'
import { loadShopSettings } from '@/lib/website/load'
import type { Author, Guide, Service } from '@/payload-types'
import { Collapsible } from './collapsible'
import { isPublicMedia, MediaImage, ResponsiveImage } from './media-image'
import { Offer } from './offer'
import { RichText } from './rich-text'
import { SiteIcon } from './site-icon'

const sectionTitle = 'text-2xl font-semibold tracking-tight text-balance'

/**
 * A guide page: heading (breadcrumb, title, summary, author, dates), cover, body, n8n template
 * card, FAQ, the related service's live package and price, numbered sources and the author box.
 * `author` and `service` are read for display with the German fallback (src/lib/website/load.ts);
 * `service` is null when it isn't public, and then the closing offer is left out.
 */
export async function GuideArticle({
  guide,
  author,
  service,
  locale,
}: {
  guide: Guide
  author: Author | null
  service: Service | null
  locale: WebsiteLocale
}) {
  const [t, format, settings] = await Promise.all([
    getTranslations({ locale, namespace: 'Guides' }),
    getFormatter({ locale }),
    loadShopSettings(locale),
  ])
  const date = (value: string) => ({
    date: format.dateTime(new Date(value), { dateStyle: 'long', timeZone: 'Europe/Berlin' }),
    time: (chunks: ReactNode) => <time dateTime={value}>{chunks}</time>,
  })
  // "Aktualisiert am" shows only for a review after publishing.
  const dates = guideDates(guide)
  const cover = isPublicMedia(guide.cover) ? guide.cover : null
  const photo = isPublicMedia(author?.photo) ? author.photo : null
  const faq = guide.faq ?? []
  const sources = guide.sources ?? []
  // The same check Offer makes, so the heading above it never stands alone.
  const offered = service && offerView(service, settings) ? service : null

  return (
    <article data-guide="" className="pb-12 sm:pb-16">
      <header className="mx-auto max-w-3xl py-14 text-center sm:py-20">
        <nav aria-label={t('breadcrumb')} className="text-sm text-muted">
          <Link href="/guides" className="hover:text-foreground">
            {t('overview')}
          </Link>
          <span aria-hidden="true" className="px-2 text-primary/70">
            /
          </span>
          <span aria-current="page" className="text-foreground/80">
            {guide.title}
          </span>
        </nav>
        <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          {guide.title}
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-pretty text-muted">{guide.summary}</p>
        <p className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-muted">
          {author && <span>{t('byAuthor', { name: author.name })}</span>}
          {dates.published && <span>{t.rich('published', date(dates.published))}</span>}
          {dates.updated && <span>{t.rich('updated', date(dates.updated))}</span>}
        </p>
      </header>

      {cover && (
        <div className="mx-auto mb-10 max-w-4xl sm:mb-14">
          <MediaImage media={cover} priority sizes="(min-width: 896px) 896px, 100vw" />
        </div>
      )}

      <div className="mx-auto max-w-[70ch] space-y-12 sm:space-y-16">
        <RichText data={guide.body} locale={locale} />

        {guide.templateUrl && (
          <aside
            data-guide-template=""
            className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6"
          >
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-chip text-primary"
            >
              <SiteIcon name="automation" size={22} />
            </span>
            <div className="min-w-0">
              <a
                href={guide.templateUrl}
                target="_blank"
                rel="noopener"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                {t('templateTitle')}
                <span className="sr-only"> ({t('newTab')})</span>
              </a>
              <p className="mt-1 text-sm leading-relaxed text-muted">{t('templateText')}</p>
            </div>
          </aside>
        )}

        {faq.length > 0 && (
          <section data-guide-faq="" aria-labelledby="guide-faq">
            <h2 id="guide-faq" className={sectionTitle}>
              {t('faqTitle')}
            </h2>
            <div className="mt-6 divide-y divide-border rounded-2xl border border-border bg-surface shadow-card">
              {faq.map((entry, index) => (
                <Collapsible
                  key={entry.id ?? index}
                  className="px-6 py-4"
                  summaryClassName="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden"
                  summary={
                    <>
                      {entry.question}
                      <span
                        aria-hidden="true"
                        className="collapsible-icon flex size-7 shrink-0 items-center justify-center rounded-full bg-chip text-lg leading-none text-primary [--collapsible-turn:45deg]"
                      >
                        +
                      </span>
                    </>
                  }
                >
                  <div className="pt-3">
                    <RichText data={entry.answer} locale={locale} />
                  </div>
                </Collapsible>
              ))}
            </div>
          </section>
        )}

        {offered && (
          <section data-guide-offer="" aria-labelledby="guide-offer">
            <h2 id="guide-offer" className={sectionTitle}>
              {t('offerTitle')}
            </h2>
            <p className="mt-2 text-muted">
              <Link
                href={servicePath(offered.slug)}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {t('offerService', { service: offered.title })}
              </Link>
            </p>
            <div className="mt-6">
              <Offer service={offered.id} layout="compact" locale={locale} wide={false} />
            </div>
          </section>
        )}

        {sources.length > 0 && (
          <section data-guide-sources="" aria-labelledby="guide-sources">
            <h2 id="guide-sources" className={sectionTitle}>
              {t('sourcesTitle')}
            </h2>
            <ol className="mt-4 list-decimal space-y-2 pl-6 text-sm leading-relaxed text-muted marker:text-primary">
              {sources.map((source, index) => (
                <li key={source.id ?? index} className="pl-1 break-words">
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-foreground underline underline-offset-3 hover:text-primary"
                  >
                    {source.title}
                    <span className="sr-only"> ({t('newTab')})</span>
                  </a>
                </li>
              ))}
            </ol>
          </section>
        )}

        {author && (
          <aside
            data-guide-author=""
            aria-labelledby="guide-author"
            className="flex flex-col gap-5 rounded-2xl border border-border bg-tint p-6 sm:flex-row sm:p-8"
          >
            {photo && (
              <ResponsiveImage
                media={photo}
                sizes="5rem"
                className="size-20 shrink-0 rounded-full object-cover"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                {t('authorTitle')}
              </p>
              <h2 id="guide-author" className="mt-2 text-xl font-semibold tracking-tight">
                {author.name}
              </h2>
              <p className="text-sm text-muted">{author.role}</p>
              <p className="mt-3 leading-relaxed text-pretty text-muted">{author.bio}</p>
              <Link
                href="/about"
                className="mt-4 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline"
              >
                {t('aboutLink')}
              </Link>
            </div>
          </aside>
        )}
      </div>
    </article>
  )
}
