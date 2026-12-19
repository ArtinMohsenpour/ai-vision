import { isSiteIcon } from '@/fields/icons'
import type { ContentItem } from '@/payload-types'
import { BrandMarks } from './brand-marks'
import { Emphasis } from './emphasis'
import styles from './open-cards.module.css'
import { SiteIcon } from './site-icon'

type Cards = NonNullable<NonNullable<ContentItem>[number]['cards']>

/** Columns on wide screens: three for 3, 6 or 9 items, otherwise up to four. */
const columns = (count: number) => (count % 3 === 0 ? 3 : Math.min(count, 4))

/**
 * Cards without the cards: a large title, one short line and an optional proof label (the tag) in
 * open columns divided by thin lines (rows on phones), with the icon as a large, faint mark in the
 * background. Logos, when set, show small under the text.
 */
export function OpenCards({ cards }: { cards: Cards }) {
  return (
    <ul role="list" data-open-cards="" data-columns={columns(cards.length)} className={styles.list}>
      {cards.map((card, index) => {
        const tag = card.tag?.trim()
        return (
          <li key={card.id ?? index} className={styles.item}>
            {/* The icon as a large, faint mark behind the text. */}
            {isSiteIcon(card.icon) && (
              <span className={styles.mark} aria-hidden="true">
                <SiteIcon name={card.icon} size={112} />
              </span>
            )}
            <div className={styles.body}>
              {tag && <p className={styles.tag}>{tag}</p>}
              <h3 className={styles.title}>{card.title}</h3>
              {card.text && (
                <p className={styles.text}>
                  <Emphasis text={card.text} />
                </p>
              )}
              <BrandMarks logos={card.logos} className={styles.logos} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
