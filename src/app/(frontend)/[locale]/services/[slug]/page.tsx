import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { ServicePageView } from '@/components/site/service-page'
import { isSlug } from '@/fields/slug'
import { servicePath, type WebsiteLocale } from '@/lib/pages'
import { loadService } from '@/lib/website/load'
import { SITE_NAME, defaultShareImage, seoMetadata } from '@/lib/website/metadata'

type Props = { params: Promise<{ locale: string; slug: string }> }

// Rendered on first visit, then cached until content is published (see the locale layout).
export function generateStaticParams() {
  return []
}

async function serviceFor(params: Props['params']) {
  const { locale, slug } = await params
  if (!isSlug(slug)) return { locale: locale as WebsiteLocale, service: null }
  return {
    locale: locale as WebsiteLocale,
    service: await loadService(slug, locale as WebsiteLocale),
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, service } = await serviceFor(params)
  if (!service) return {}
  const t = await getTranslations({ locale, namespace: 'Meta' })
  return seoMetadata({
    path: servicePath(service.slug),
    seo: service.seo,
    fallbackTitle: `${service.title} | ${SITE_NAME}`,
    fallbackDescription: service.summary,
    fallbackImage: defaultShareImage(t('sharingAlt')),
    locale,
  })
}

export default async function ServicePage({ params }: Props) {
  const { locale, service } = await serviceFor(params)
  setRequestLocale(locale)
  if (!service) notFound()
  return <ServicePageView service={service} locale={locale} />
}
