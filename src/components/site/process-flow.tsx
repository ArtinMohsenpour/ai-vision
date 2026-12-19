import type { CSSProperties } from 'react'

import { isSiteIcon } from '@/fields/icons'
import type { ContentItem } from '@/payload-types'
import { Emphasis } from './emphasis'
import styles from './process-flow.module.css'
import { SiteIcon } from './site-icon'

type Steps = NonNullable<NonNullable<ContentItem>[number]['steps']>

/**
 * Numbered process flow: open steps (no cards) joined by a line, each with a large outlined number,
 * a title, one short line and an optional note. Up to five steps sit side by side in a full-width
 * section on wide screens; otherwise they stack.
 */
export function ProcessFlow({ steps, wide }: { steps: Steps; wide: boolean }) {
  const across = wide && steps.length <= 5
  return (
    <div className={styles.flow}>
      <ol
        data-process-flow=""
        className={styles.list}
        data-across={across || undefined}
        style={{ '--count': steps.length } as CSSProperties}
      >
        {steps.map((step, index) => (
          <li key={step.id ?? index} className={styles.step} style={{ '--i': index } as CSSProperties}>
            <span className={styles.node} aria-hidden="true">
              {isSiteIcon(step.icon) ? <SiteIcon name={step.icon} size={18} /> : <i className={styles.dot} />}
            </span>
            <div className={styles.body}>
              <span className={styles.number} aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className={styles.title}>{step.title}</h3>
              {step.text && (
                <p className={styles.text}>
                  <Emphasis text={step.text} />
                </p>
              )}
              {step.note?.trim() && <p className={styles.note}>{step.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
