import { getTranslations } from 'next-intl/server'

import type { WebsiteLocale } from '@/lib/pages'
import { faqTopics } from '@/lib/website/faq'
import type { WebsitePage } from '@/lib/website/load'

/** Jump links to each FAQ topic, under the FAQ page heading. Hidden with fewer than three topics. */
export async function FaqTopics({
  sections,
  locale,
}: {
  sections: WebsitePage['sections']
  locale: WebsiteLocale
}) {
  const topics = faqTopics(sections)
  if (topics.length < 3) return null
  const t = await getTranslations({ locale, namespace: 'Content' })
  return (
    <nav aria-label={t('faqTopics')} data-faq-topics="" className="mx-auto -mt-4 mb-10 max-w-4xl sm:-mt-8 sm:mb-14">
      <ul className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
        {topics.map((topic) => (
          <li key={topic.id}>
            <a
              href={`#${topic.id}`}
              className="inline-flex rounded-full border border-border bg-surface px-3 py-1.5 text-[0.8125rem] font-medium sm:px-4 sm:py-2 sm:text-sm text-muted transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {topic.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
