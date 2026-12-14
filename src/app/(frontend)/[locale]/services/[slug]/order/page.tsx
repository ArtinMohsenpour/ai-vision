import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'

import { OrderConfigurator } from '@/components/shop/order-configurator'
import { isSlug } from '@/fields/slug'
import { ClientMessages } from '@/i18n/client-messages'
import { localizedPath } from '@/i18n/routing'
import { orderPath, quotePath, type WebsiteLocale } from '@/lib/pages'
import { startCheckout } from '@/lib/shop/actions'
import { orderPageData } from '@/lib/shop/order-page'
import { quotePageData } from '@/lib/shop/quote-page'
import { loadService, loadShopSettings } from '@/lib/website/load'
import { SITE_NAME, seoMetadata } from '@/lib/website/metadata'

type Props = { params: Promise<{ locale: string; slug: string }> }

// Rendered on first visit, then cached until content is published (like the service page).
export function generateStaticParams() {
  return []
}

async function load(params: Props['params']) {
  const { locale, slug } = await params
  const lang = locale as WebsiteLocale
  if (!isSlug(slug)) return { locale: lang, data: null, quote: null }
  const [service, settings] = await Promise.all([loadService(slug, lang), loadShopSettings(lang)])
  const data = service && settings.orderingEnabled ? orderPageData(service, settings) : null
  // Not orderable online right now (a quote service, or ordering is closed): the quote form instead.
  const quote = !data && service ? quotePageData(service, settings) : null
  return { locale: lang, data, quote }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, data } = await load(params)
  if (!data) return {}
  const t = await getTranslations({ locale, namespace: 'Shop' })
  return seoMetadata({
    path: orderPath(data.slug),
    seo: null,
    fallbackTitle: `${data.title} – ${t('orderTitle')} | ${SITE_NAME}`,
    fallbackDescription: t('intro'),
    locale,
  })
}

export default async function OrderPage({ params }: Props) {
  const { locale, data, quote } = await load(params)
  setRequestLocale(locale)
  if (!data && quote) redirect(localizedPath(locale, quotePath(quote.slug)))
  if (!data) notFound()
  return (
    <ClientMessages namespaces={['Services', 'Shop']}>
      <OrderConfigurator data={data} action={startCheckout.bind(null, locale, data.slug)} />
    </ClientMessages>
  )
}
