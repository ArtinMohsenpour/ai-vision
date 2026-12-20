import { getTranslations } from 'next-intl/server'

import { GuideList } from '@/components/site/guide-list'
import {
  WebsitePageView,
  websitePageMetadata,
  type PageProps,
} from '@/components/site/website-page'
import type { WebsiteLocale } from '@/lib/pages'
import { loadGuides } from '@/lib/website/load'

/**
 * The heading while the Guides overview page is unpublished. An existing install gets that page
 * global empty from its migration, and the index should not answer 404 until it is published.
 */
async function fallbackHeading(locale: string) {
  const t = await getTranslations({ locale, namespace: 'Guides' })
  return { title: t('overview'), subtitle: t('overviewSubtitle') }
}

export async function generateMetadata(props: PageProps) {
  const { title, subtitle } = await fallbackHeading((await props.params).locale)
  return websitePageMetadata('guides-overview', props, { title, description: subtitle })
}

/** The guides index (Ratgeber): the page's heading, then the published guides by service. */
export default async function GuidesPage(props: PageProps) {
  const locale = (await props.params).locale as WebsiteLocale
  return (
    <WebsitePageView
      slug="guides-overview"
      {...props}
      fallback={await fallbackHeading(locale)}
      afterHeading={<GuideList guides={await loadGuides(locale)} locale={locale} />}
    />
  )
}
