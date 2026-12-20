import type { ContentItem } from '@/payload-types'
import { isSiteIcon } from '@/fields/icons'
import { BrandMarks } from './brand-marks'
import { Emphasis } from './emphasis'
import { SiteIcon } from './site-icon'

type Cards = NonNullable<NonNullable<ContentItem>[number]['cards']>

/**
 * Columns follow the width of the cards themselves (container query), so a title beside the cards
 * and a title above them both get roomy tiles: three across for 3, 6 or 9 cards, otherwise two.
 */
const columns = (count: number) => (count % 3 === 0 ? '@3xl:grid-cols-3' : '@xl:grid-cols-2')

/**
 * Cards for a page's key selling points: a filled icon chip, the tag as a badge beside it, a large
 * title and a soft glow. Meant once per page, so they stand out from the standard cards.
 */
export function HighlightCards({ cards, numbered }: { cards: Cards; numbered: boolean }) {
  return (
    <div className="@container">
      <ol data-content-cards="highlight" className={`grid gap-4 ${columns(cards.length)}`}>
        {cards.map((card, index) => {
          const icon = isSiteIcon(card.icon) ? card.icon : undefined
          const tag = card.tag?.trim()
          return (
            <li
              key={card.id ?? index}
              className="group relative isolate flex flex-col overflow-hidden rounded-3xl border border-border bg-surface p-6 shadow-card transition-[border-color,box-shadow] duration-300 hover:border-primary/40 hover:shadow-card-hover sm:p-8"
            >
              {/* Light along the top edge, a glow behind the chip and the icon again, large and faint. */}
              <span
                aria-hidden="true"
                className="absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-primary/70 to-transparent"
              />
              <span
                aria-hidden="true"
                className="absolute -top-24 -left-24 -z-10 size-64 rounded-full bg-primary/15 opacity-70 blur-3xl transition-opacity duration-300 group-hover:opacity-100"
              />
              {icon && (
                <span aria-hidden="true" className="absolute -right-8 -bottom-10 -z-10 -rotate-12 text-primary/[0.07]">
                  <SiteIcon name={icon} size={168} />
                </span>
              )}

              {(icon || numbered || tag) && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                  {(numbered || icon) && (
                    <span
                      aria-hidden="true"
                      className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-primary to-primary/75 font-semibold text-primary-foreground tabular-nums shadow-lg shadow-primary/20"
                    >
                      {numbered ? index + 1 : icon && <SiteIcon name={icon} size={24} />}
                    </span>
                  )}
                  {tag && (
                    <p className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs leading-snug font-medium text-primary">
                      {tag}
                    </p>
                  )}
                </div>
              )}
              <h3 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">{card.title}</h3>
              {card.text && (
                <p className="mt-3 leading-relaxed text-pretty text-muted">
                  <Emphasis text={card.text} />
                </p>
              )}
              <BrandMarks logos={card.logos} className="mt-auto pt-6" />
            </li>
          )
        })}
      </ol>
    </div>
  )
}
