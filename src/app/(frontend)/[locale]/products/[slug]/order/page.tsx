import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'

import { ProductOrder } from '@/components/shop/product-order'
import { isSlug } from '@/fields/slug'
import { ClientMessages } from '@/i18n/client-messages'
import { localizedPath } from '@/i18n/routing'
import { productEnquiryPath, productOrderPath, type WebsiteLocale } from '@/lib/pages'
import { orderProduct } from '@/lib/shop/product-actions'
import { productOffer } from '@/lib/shop/product-packages'
import { loadProduct, loadShopSettings } from '@/lib/website/load'
import { SITE_NAME, seoMetadata } from '@/lib/website/metadata'

type Props = { params: Promise<{ locale: string; slug: string }> }

// Rendered on first visit, then cached until content is published (like the product page).
export function generateStaticParams() {
  return []
}

async function load(params: Props['params']) {
  const { locale: rawLocale, slug } = await params
  const locale = rawLocale as WebsiteLocale
  const [product, settings] = await Promise.all([
    isSlug(slug) ? loadProduct(slug, locale) : null,
    loadShopSettings(locale),
  ])
  return { locale, product, offer: product && productOffer(product, settings) }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, offer } = await load(params)
  if (!offer) return {}
  const t = await getTranslations({ locale, namespace: 'ProductOrder' })
  return seoMetadata({
    path: productOrderPath(offer.slug),
    seo: null,
    fallbackTitle: `${t('heading', { product: offer.title })} | ${SITE_NAME}`,
    fallbackDescription: t('intro'),
    locale,
  })
}

export default async function ProductOrderPage({ params }: Props) {
  const { locale, product, offer } = await load(params)
  setRequestLocale(locale)
  if (!product) notFound()
  // On request only, or ordering is closed right now: the contact form with the product instead.
  if (!offer?.open) redirect(localizedPath(locale, productEnquiryPath(product.slug)))
  return (
    <ClientMessages namespaces={['ProductOrder', 'Products']}>
      <ProductOrder offer={offer} action={orderProduct.bind(null, locale, offer.slug)} />
    </ClientMessages>
  )
}
