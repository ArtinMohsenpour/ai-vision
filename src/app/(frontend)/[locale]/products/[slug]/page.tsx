import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { ProductPageView } from '@/components/site/product-page'
import { isSlug } from '@/fields/slug'
import { productPath, type WebsiteLocale } from '@/lib/pages'
import { loadProduct } from '@/lib/website/load'
import { SITE_NAME, defaultShareImage, seoMetadata } from '@/lib/website/metadata'

type Props = { params: Promise<{ locale: string; slug: string }> }

// Rendered on first visit, then cached until content is published (see the locale layout).
export function generateStaticParams() {
  return []
}

async function productFor(params: Props['params']) {
  const { locale: rawLocale, slug } = await params
  const locale = rawLocale as WebsiteLocale
  return { locale, product: isSlug(slug) ? await loadProduct(slug, locale) : null }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, product } = await productFor(params)
  if (!product) return {}
  const t = await getTranslations({ locale, namespace: 'Meta' })
  return seoMetadata({
    path: productPath(product.slug),
    seo: product.seo,
    fallbackTitle: `${product.title} | ${SITE_NAME}`,
    fallbackDescription: product.summary,
    fallbackImage: defaultShareImage(t('sharingAlt')),
    locale,
  })
}

export default async function ProductPage({ params }: Props) {
  const { locale, product } = await productFor(params)
  setRequestLocale(locale)
  if (!product) notFound()
  return <ProductPageView product={product} locale={locale} />
}
