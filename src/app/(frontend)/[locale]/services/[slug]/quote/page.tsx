import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { QuoteForm } from '@/components/shop/quote-form'
import { isSlug } from '@/fields/slug'
import { ClientMessages } from '@/i18n/client-messages'
import { quotePath, type WebsiteLocale } from '@/lib/pages'
import { sendQuoteRequest } from '@/lib/shop/quote-actions'
import { quotePageData } from '@/lib/shop/quote-page'
import { loadService, loadShopSettings } from '@/lib/website/load'
import { SITE_NAME, seoMetadata } from '@/lib/website/metadata'

type Props = { params: Promise<{ locale: string; slug: string }> }

// Rendered on first visit, then cached until content is published (like the order page).
export function generateStaticParams() {
  return []
}

async function load(params: Props['params']) {
  const { locale, slug } = await params
  const lang = locale as WebsiteLocale
  if (!isSlug(slug)) return { locale: lang, data: null }
  const [service, settings] = await Promise.all([loadService(slug, lang), loadShopSettings(lang)])
  return { locale: lang, data: service ? quotePageData(service, settings) : null }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, data } = await load(params)
  if (!data) return {}
  const t = await getTranslations({ locale, namespace: 'Quote' })
  return seoMetadata({
    path: quotePath(data.slug),
    seo: null,
    fallbackTitle: `${data.title} – ${t('title')} | ${SITE_NAME}`,
    fallbackDescription: t('intro'),
    locale,
  })
}

export default async function QuotePage({ params }: Props) {
  const { locale, data } = await load(params)
  setRequestLocale(locale)
  if (!data) notFound()
  return (
    <ClientMessages namespaces={['Quote', 'Services', 'Shop']}>
      <QuoteForm data={data} action={sendQuoteRequest.bind(null, locale, data.slug)} />
    </ClientMessages>
  )
}
