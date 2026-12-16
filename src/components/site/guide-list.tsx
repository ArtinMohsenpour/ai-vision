import { getFormatter, getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import type { WebsiteLocale } from '@/lib/pages'
import { guidePath } from '@/lib/website/guides'
import { loadServices, type GuideCard } from '@/lib/website/load'
import { isPublicMedia, ResponsiveImage } from './media-image'

/**
 * Guide cards grouped by their service, in the services' order; guides keep their order (newest
 * first) inside a group. Service names come from the published services (with the German
 * fallback, as English guides load without it). Guides whose service isn't public come last.
 * `grouped={false}` renders one plain grid without group headings or bottom padding, for a page
 * that already has its own heading for the list (the service page).
 */
export async function GuideList({
  guides,
  locale,
  grouped = true,
}: {
  guides: GuideCard[]
  locale: WebsiteLocale
  grouped?: boolean
}) {
  const t = await getTranslations({ locale, namespace: 'Guides' })
  if (!guides.length) {
    return (
      <p data-guide-list="" className="pb-12 text-center text-muted">
        {t('empty')}
      </p>
    )
  }
  const format = await getFormatter({ locale })
  const cards = (items: GuideCard[], className = '') => (
    <ul className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>
      {items.map((guide) => {
        const cover = isPublicMedia(guide.cover) ? guide.cover : null
        return (
          <li
            key={guide.id}
            className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition-shadow hover:shadow-card-hover motion-reduce:transition-none"
          >
            {cover && (
              <ResponsiveImage
                media={cover}
                // The title next to it says what the guide is about.
                alt=""
                sizes="(min-width: 1024px) 22rem, (min-width: 640px) 50vw, 100vw"
                className="aspect-video h-auto w-full object-cover"
              />
            )}
            <div className="flex flex-1 flex-col p-6">
              <h3 className="font-semibold tracking-tight text-balance">
                {/* The link covers the whole card. */}
                <Link
                  href={guidePath(guide.slug)}
                  // Inset ring, so the card's overflow clipping can't hide it.
                  className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
                >
                  {guide.title}
                </Link>
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-pretty text-muted">{guide.summary}</p>
              {guide.publishedAt && (
                <p className="mt-auto pt-5 text-xs text-muted">
                  <time dateTime={guide.publishedAt}>
                    {format.dateTime(new Date(guide.publishedAt), {
                      dateStyle: 'long',
                      timeZone: 'Europe/Berlin',
                    })}
                  </time>
                </p>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
  if (!grouped) return <div data-guide-list="">{cards(guides)}</div>

  const services = await loadServices(locale)
  const groups = [
    ...services.map((service) => ({
      key: String(service.id),
      title: service.title,
      guides: guides.filter((guide) => guide.service === service.id),
    })),
    {
      key: 'other',
      title: t('otherGuides'),
      guides: guides.filter((guide) => !services.some(({ id }) => id === guide.service)),
    },
  ].filter((group) => group.guides.length)

  return (
    <div data-guide-list="" className="space-y-12 pb-12 sm:space-y-16">
      {groups.map((group) => (
        <section
          key={group.key}
          data-guide-group=""
          aria-labelledby={`guides-${group.key}`}
          className="min-w-0"
        >
          <h2
            id={`guides-${group.key}`}
            className="text-2xl font-semibold tracking-tight text-balance"
          >
            {group.title}
          </h2>
          {cards(group.guides, 'mt-6')}
        </section>
      ))}
    </div>
  )
}
