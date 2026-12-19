import { isSiteIcon } from '@/fields/icons'
import { Link } from '@/i18n/navigation'
import { servicePath } from '@/lib/pages'
import type { ContentItem } from '@/payload-types'
import { BrandMarks } from './brand-marks'
import { Emphasis } from './emphasis'
import { SiteIcon } from './site-icon'

type UseCase = NonNullable<NonNullable<ContentItem>[number]['useCases']>[number]

// Static class names, so Tailwind generates them: rows of four for four or eight cards, else three.
const columns = (count: number, wide: boolean) =>
  !wide ? '' : count % 4 === 0 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3'

/**
 * "Who we help": one card per kind of business, from its typical problem to what we build, with a
 * link to the matching service page. The link only appears while that service is published (the
 * public read leaves drafts unpopulated).
 */
export function UseCases({ useCases, wide }: { useCases: UseCase[]; wide: boolean }) {
  return (
    <ul role="list" data-use-cases="" className={`grid gap-4 ${columns(useCases.length, wide)}`}>
      {useCases.map((entry, index) => {
        const service = typeof entry.service === 'object' && entry.service?.slug ? entry.service : null
        return (
          <li
            key={entry.id ?? index}
            className="flex flex-col rounded-2xl border border-border bg-surface p-6 shadow-card"
          >
            {isSiteIcon(entry.icon) && (
              <span className="mb-5 flex size-11 items-center justify-center rounded-xl border border-primary/20 bg-chip text-primary">
                <SiteIcon name={entry.icon} size={22} />
              </span>
            )}
            <h3 className="font-semibold tracking-tight">{entry.title}</h3>
            {entry.problem && (
              <p className="mt-2 text-sm leading-relaxed text-pretty text-muted">
                <Emphasis text={entry.problem} />
              </p>
            )}
            <p className="mt-3 flex flex-1 gap-2 text-sm leading-relaxed text-pretty">
              <span aria-hidden="true" className="text-primary">
                →
              </span>
              <span>
                <Emphasis text={entry.solution} />
              </span>
            </p>
            <BrandMarks logos={entry.logos} className="mt-4" />
            {service && (
              <div className="mt-5 border-t border-border pt-4">
                <Link
                  href={servicePath(service.slug)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline"
                >
                  {service.title}
                  <span aria-hidden="true">›</span>
                </Link>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
