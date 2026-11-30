import { getTranslations } from 'next-intl/server'
import { PricingTable } from '@/components/shop/pricing-table'
import {
  WebsitePageView,
  websitePageMetadata,
  type PageProps,
} from '@/components/site/website-page'
import type { WebsiteLocale } from '@/lib/pages'
import { loadPage, usesContentType } from '@/lib/website/load'

import styles from './pricing-page.module.css'

export function generateMetadata(props: PageProps) {
  return websitePageMetadata('pricing', props)
}

/**
 * The pricing page. Editors place the "Pricing table" content item where they want it; without
 * one, the table of every orderable service follows the heading, so prices are never missing.
 */
export default async function PricingPage(props: PageProps) {
  const locale = (await props.params).locale as WebsiteLocale
  const page = await loadPage('pricing', locale)
  const placed = usesContentType(page?.sections, 'pricing')
  const shop = await getTranslations({ locale, namespace: 'Shop' })
  const links = (page?.sections ?? []).flatMap((section, index) => {
    const label =
      section.eyebrow?.trim() || (usesContentType([section], 'pricing') ? shop('gridLabel') : null)
    return label ? [{ id: `section-${index + 1}`, label }] : []
  })
  if (!placed) links.unshift({ id: 'pricing-packages', label: shop('gridLabel') })
  return (
    <div data-pricing-page="" className={styles.page}>
      <WebsitePageView
        slug="pricing"
        {...props}
        afterHeading={
          <>
            {links.length > 1 && (
              <nav className={styles.jumpLinks} aria-label={shop('pricingNavigation')}>
                {links.map(({ id, label }) => (
                  <a key={id} href={`#${id}`}>
                    {label}
                  </a>
                ))}
              </nav>
            )}
            {!placed && (
              <div id="pricing-packages" className="pb-12">
                <PricingTable locale={locale} />
              </div>
            )}
          </>
        }
      />
    </div>
  )
}
