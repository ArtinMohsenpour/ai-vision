import { getTranslations } from 'next-intl/server'

import { JsonLd } from '@/components/site/json-ld'
import { sectionColumns } from '@/components/site/sections'
import { selectServices } from '@/components/site/service-cards'
import {
  WebsitePageView,
  websitePageMetadata,
  type PageProps,
} from '@/components/site/website-page'
import type { WebsiteLocale } from '@/lib/pages'
import { loadPage, loadServices, loadShopSettings } from '@/lib/website/load'
import { servicesOverviewJsonLd } from '@/lib/website/structured-data'

import styles from './services-overview.module.css'

export function generateMetadata(props: PageProps) {
  return websitePageMetadata('services-overview', props)
}

export default async function ServicesPage(props: PageProps) {
  const { locale } = (await props.params) as { locale: WebsiteLocale }
  const [page, t] = await Promise.all([
    loadPage('services-overview', locale),
    getTranslations({ locale, namespace: 'Services' }),
  ])
  const groups =
    page?.sections?.map((section) =>
      sectionColumns(section).flatMap(
        (column) => column?.content?.filter((item) => item.type === 'services') ?? [],
      ),
    ) ?? []
  const items = groups.flat()
  const [services, settings] = await Promise.all([
    items.length ? loadServices(locale) : [],
    items.some((item) => item.showServicePrices) ? loadShopSettings(locale) : null,
  ])
  // Multiple grids may share a service. Its visible price is represented once.
  const entries = new Map<number, { service: (typeof services)[number]; showPrice: boolean }>()
  let firstGrid = -1
  for (const [sectionIndex, grids] of groups.entries()) {
    for (const item of grids) {
      for (const service of selectServices(item.services, services)) {
        if (firstGrid === -1) firstGrid = sectionIndex
        entries.set(service.id, {
          service,
          showPrice: Boolean(item.showServicePrices || entries.get(service.id)?.showPrice),
        })
      }
    }
  }
  return (
    <div className={styles.overview} data-services-overview="">
      <WebsitePageView
        slug="services-overview"
        {...props}
        headingShortcut={
          firstGrid < 0
            ? undefined
            : {
                href: `#section-${firstGrid + 1}`,
                label: t('compareServices'),
              }
        }
      />
      <JsonLd data={servicesOverviewJsonLd(locale, Array.from(entries.values()), settings)} />
    </div>
  )
}
