import { getTranslations } from 'next-intl/server'

import { buttonClass } from '@/components/site/cms-link'
import { isPublicMedia, ResponsiveImage } from '@/components/site/media-image'
import { DemoLink } from '@/components/site/product-page'
import { Link } from '@/i18n/navigation'
import { productEnquiryPath, productPath, type WebsiteLocale } from '@/lib/pages'
import { productOffer } from '@/lib/shop/product-packages'
import { loadShopSettings } from '@/lib/website/load'
import type { Product } from '@/payload-types'
import { productPriceLine } from './product-packages'

/**
 * Every published product, one below the other. An available one leads to its page; one in
 * preparation is a quieter row that only collects interest. Each card decides by its own width
 * whether the picture stands beside the text.
 */
export async function ProductList({
  products,
  locale,
}: {
  products: Product[]
  locale: WebsiteLocale
}) {
  const [t, settings] = await Promise.all([
    getTranslations({ locale, namespace: 'Products' }),
    loadShopSettings(locale),
  ])
  const prices = new Map(
    await Promise.all(
      products.map(async (product) => {
        const offer = productOffer(product, settings)
        return [product.id, offer && (await productPriceLine(offer, locale))] as const
      }),
    ),
  )
  if (!products.length)
    return <p className="pb-16 text-center text-muted">{t('empty')}</p>
  return (
    <section aria-labelledby="product-list" className="pb-12">
      <h2 id="product-list" className="sr-only">
        {t('listTitle')}
      </h2>
      <ul role="list" data-product-list="" className="grid gap-5">
        {products.map((product, index) => {
          const available = product.state === 'available'
          const image = available && isPublicMedia(product.image) ? product.image : null
          return (
            <li key={product.id} className="@container">
              <article
                data-product={product.state}
                className={`overflow-hidden rounded-[2rem] border border-border ${
                  available ? 'bg-surface shadow-card' : 'bg-tint'
                } ${image ? 'grid @3xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]' : ''}`}
              >
                {image && (
                  <ResponsiveImage
                    media={image}
                    sizes="(min-width: 860px) 352px, 100vw"
                    priority={index === 0}
                    // Below the button at the top of a screenshot, down to the chin.
                    className="aspect-square size-full object-cover object-[50%_20%] @3xl:aspect-auto @3xl:max-h-[26rem]"
                  />
                )}
                <div className="flex flex-col p-6 sm:p-9">
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                    {product.audience}
                    {!available && (
                      <span className="rounded-full border border-border px-2.5 py-1 tracking-normal text-muted normal-case">
                        {t('preparing')}
                      </span>
                    )}
                  </p>
                  <h3
                    className={`mt-3 font-semibold tracking-tight text-balance ${available ? 'text-3xl sm:text-4xl' : 'text-2xl'}`}
                  >
                    {available ? (
                      <Link
                        href={productPath(product.slug)}
                        className="underline-offset-4 hover:underline"
                      >
                        {product.title}
                      </Link>
                    ) : (
                      product.title
                    )}
                  </h3>
                  {available && product.headline?.trim() && (
                    <p className="mt-4 text-lg leading-snug font-medium text-pretty">
                      {product.headline}
                    </p>
                  )}
                  <p className="mt-3 max-w-2xl leading-relaxed text-pretty text-muted">
                    {product.summary}
                  </p>
                  {prices.get(product.id) && (
                    <p data-product-price="" className="mt-4 text-sm">
                      <span className="font-semibold">{prices.get(product.id)?.price}</span>
                      {prices.get(product.id)?.trial && (
                        <span className="text-muted"> · {prices.get(product.id)?.trial}</span>
                      )}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-7">
                    {available ? (
                      <>
                        <Link href={productPath(product.slug)} className={buttonClass('primary')}>
                          {t('readMore')}
                          <span className="sr-only"> · {product.title}</span>
                        </Link>
                        <DemoLink product={product} className={buttonClass('secondary')} />
                      </>
                    ) : (
                      <Link
                        href={productEnquiryPath(product.slug)}
                        className={buttonClass('secondary')}
                      >
                        {t('interest')}
                        <span className="sr-only"> · {product.title}</span>
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
