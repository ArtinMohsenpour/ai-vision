import { JsonLd } from '@/components/site/json-ld'
import { ProductList } from '@/components/site/product-list'
import {
  WebsitePageView,
  websitePageMetadata,
  type PageProps,
} from '@/components/site/website-page'
import type { WebsiteLocale } from '@/lib/pages'
import { loadProducts, loadShopSettings } from '@/lib/website/load'
import { productsJsonLd } from '@/lib/website/structured-data'

export function generateMetadata(props: PageProps) {
  return websitePageMetadata('products-overview', props)
}

/** The products overview: the page's heading, every published product, then the page's sections. */
export default async function ProductsPage(props: PageProps) {
  const locale = (await props.params).locale as WebsiteLocale
  const [products, settings] = await Promise.all([loadProducts(locale), loadShopSettings(locale)])
  return (
    <>
      <WebsitePageView
        slug="products-overview"
        {...props}
        afterHeading={<ProductList products={products} locale={locale} />}
      />
      <JsonLd data={productsJsonLd(locale, products, undefined, settings)} />
    </>
  )
}
