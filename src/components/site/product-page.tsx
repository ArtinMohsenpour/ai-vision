import { getTranslations } from 'next-intl/server'

import { buttonClass } from '@/components/site/cms-link'
import { JsonLd } from '@/components/site/json-ld'
import { isPublicMedia, ResponsiveImage } from '@/components/site/media-image'
import { PageBand } from '@/components/site/page-band'
import { ProductPackages, productPriceLine } from '@/components/site/product-packages'
import { Sections } from '@/components/site/sections'
import { StickyCta } from '@/components/site/sticky-cta'
import { Link } from '@/i18n/navigation'
import { externalHref } from '@/lib/links'
import { productEnquiryPath, productOrderPath, type WebsiteLocale } from '@/lib/pages'
import { productOffer } from '@/lib/shop/product-packages'
import { faqEntries } from '@/lib/website/faq'
import { loadServices, loadShopSettings, usesServiceCards } from '@/lib/website/load'
import { faqJsonLd, productsJsonLd } from '@/lib/website/structured-data'
import type { Product } from '@/payload-types'

import styles from './product-page.module.css'

/** "Try it live": opens the product's demo in a new tab. Renders nothing without a demo. */
export async function DemoLink({
  product,
  className,
}: {
  product: Pick<Product, 'title' | 'demoUrl'>
  className: string
}) {
  const href = externalHref(product.demoUrl)
  if (!href) return null
  const t = await getTranslations('Products')
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {t('demo')}
      <span className="sr-only">
        {' '}
        · {product.title} ({t('newTab')})
      </span>
    </a>
  )
}

/**
 * The body of a product page, shared by the public route (published content, cached) and the live
 * preview route (the admin's draft), so the two cannot drift.
 */
export async function ProductPageView({
  product,
  locale,
}: {
  product: Product
  locale: WebsiteLocale
}) {
  const [t, settings, services] = await Promise.all([
    getTranslations({ locale, namespace: 'Products' }),
    loadShopSettings(locale),
    usesServiceCards(product.sections) ? loadServices(locale) : Promise.resolve([]),
  ])
  const image = isPublicMedia(product.image) ? product.image : null
  const enquire = productEnquiryPath(product.slug)
  const hasDemo = Boolean(externalHref(product.demoUrl))
  const offer = productOffer(product, settings)
  const price = offer && (await productPriceLine(offer, locale))
  const state = t(product.state === 'available' ? 'onRequest' : 'preparing')
  // The main way on: order when that is possible, otherwise try it or ask.
  const order = offer?.open ? productOrderPath(product.slug) : null
  const main = order
    ? { href: order, label: t('order') }
    : { href: enquire, label: t('enquire') }
  const actions = (
    <>
      {order && (
        <Link href={order} className={buttonClass('primary')}>
          {t('order')}
        </Link>
      )}
      <DemoLink product={product} className={buttonClass(order ? 'secondary' : 'primary')} />
      <Link
        href={enquire}
        className={
          order
            ? 'px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline'
            : buttonClass(hasDemo ? 'secondary' : 'primary')
        }
      >
        {t('enquire')}
      </Link>
    </>
  )
  // Prices belong before the questions, which usually come last.
  const sections = product.sections ?? []
  const questions = offer ? sections.findIndex((section) => faqEntries([section]).length > 0) : -1
  const split = questions < 0 ? sections.length : questions
  return (
    <>
      <PageBand />
      <section
        data-product-hero=""
        aria-labelledby="product-title"
        className={`grid items-center gap-x-12 gap-y-12 pt-8 pb-12 sm:pt-14 sm:pb-16 ${image ? 'lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]' : ''}`}
      >
        <div className="min-w-0">
          <nav aria-label={t('breadcrumb')} className="text-sm text-muted">
            <Link href="/products" className="hover:text-foreground">
              {t('overview')}
            </Link>
            <span aria-hidden="true" className="px-2 text-primary/70">
              /
            </span>
            <span aria-current="page" className="text-foreground/80">
              {product.title}
            </span>
          </nav>
          {product.audience?.trim() && (
            <p className="mt-8 text-xs font-semibold tracking-[0.18em] text-primary uppercase">
              {product.audience}
            </p>
          )}
          <h1 id="product-title" className={`mt-3 text-balance ${styles.title}`}>
            {product.title}
          </h1>
          {product.headline?.trim() && (
            <p className="mt-6 max-w-xl text-2xl leading-snug font-semibold tracking-tight text-balance sm:text-[1.75rem]">
              {product.headline}
            </p>
          )}
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-pretty text-muted">
            {product.summary}
          </p>
          <div data-service-actions="" className="mt-8 flex flex-wrap items-center gap-3">
            {actions}
          </div>
          {price?.trial && (
            <p
              data-free-trial=""
              className="mt-6 w-fit rounded-full border border-primary bg-accent px-4 py-1.5 font-semibold"
            >
              <span aria-hidden="true" className="mr-2 text-primary">
                ✓
              </span>
              {price.trial}
            </p>
          )}
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted">
            {price?.price ?? state}
            {hasDemo && product.demoNote?.trim() ? ` · ${product.demoNote}` : ''}
          </p>
        </div>
        {image && (
          <figure className="flex min-w-0 flex-col items-center gap-4">
            <div className={styles.phone}>
              <ResponsiveImage media={image} sizes="278px" priority className={styles.screen} />
            </div>
            {product.imageNote?.trim() && (
              <figcaption className="max-w-[18.5rem] text-center text-xs leading-relaxed text-muted">
                {product.imageNote}
              </figcaption>
            )}
          </figure>
        )}
      </section>
      <Sections sections={sections.slice(0, split)} locale={locale} services={services} />
      {offer && <ProductPackages offer={offer} locale={locale} />}
      <Sections
        sections={sections.slice(split)}
        locale={locale}
        services={services}
        offset={split}
      />
      <section
        aria-labelledby="product-closing"
        className="tone-strong section-dots relative isolate mb-8 overflow-hidden rounded-[2rem] border p-6 sm:p-10"
      >
        <h2 id="product-closing" className="text-2xl font-semibold tracking-tight text-balance sm:text-[2rem] sm:leading-tight">
          {t('closingTitle')}
        </h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-pretty text-muted">{t('closingText')}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={main.href} className={buttonClass('primary')}>
            {main.label}
          </Link>
          <DemoLink product={product} className={buttonClass('secondary')} />
        </div>
      </section>
      <JsonLd data={productsJsonLd(locale, [], product, settings)} />
      <JsonLd data={faqJsonLd(product.sections)} />
      <StickyCta
        price={price?.price ?? product.title}
        note={price ? (price.trial ?? price.vat) : state}
        href={main.href}
        label={main.label}
      />
    </>
  )
}
