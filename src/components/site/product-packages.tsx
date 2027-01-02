import { getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import { productEnquiryPath, productOrderPath, type WebsiteLocale } from '@/lib/pages'
import { formatEuros } from '@/lib/shop/money'
import type { ProductOffer } from '@/lib/shop/product-packages'
import { buttonClass } from './cms-link'
import { FreeTrial } from './free-trial'

/** "Ab 10 € im Monat · 1 Monat kostenlos testen": the shortest true line about the price. */
export async function productPriceLine(offer: ProductOffer, locale: WebsiteLocale) {
  const t = await getTranslations({ locale, namespace: 'Products' })
  const lowest = offer.packages.reduce((a, b) => (b.price < a.price ? b : a))
  const price = formatEuros(lowest.price, locale)
  return {
    price: t(lowest.billing === 'monthly' ? 'fromMonthly' : 'fromOnce', { price }),
    trial: offer.trialMonths ? t('trialShort', { months: offer.trialMonths }) : null,
    vat: offer.vatRate ? t('vatPlus', { rate: offer.vatRate }) : t('vatNone'),
  }
}

// Static class names, so Tailwind generates them.
const columns: Record<number, string> = {
  1: 'max-w-md',
  2: 'sm:grid-cols-2',
  3: 'lg:grid-cols-3',
  4: 'sm:grid-cols-2 xl:grid-cols-4',
}

/** The packages of a product side by side, each with its own order button. */
export async function ProductPackages({
  offer,
  locale,
}: {
  offer: ProductOffer
  locale: WebsiteLocale
}) {
  const t = await getTranslations({ locale, namespace: 'Products' })
  const { trialMonths: months } = offer
  return (
    <section id="pakete" aria-labelledby="product-packages" className="scroll-mt-24 py-8 sm:py-12">
      <div className="mb-8">
        <h2
          id="product-packages"
          className="text-2xl font-semibold tracking-tight text-balance sm:text-[2rem] sm:leading-tight"
        >
          {t('packagesTitle')}
        </h2>
        {months ? (
          <div className="mt-6">
            <FreeTrial title={t('trialShort', { months })}>
              {t(offer.needsSetup ? 'packagesTrialSetup' : 'packagesTrial')}
            </FreeTrial>
          </div>
        ) : (
          <p className="mt-4 max-w-2xl leading-relaxed text-pretty text-muted">
            {t('packagesIntro')}
          </p>
        )}
      </div>
      <ul
        role="list"
        data-product-packages=""
        className={`grid gap-4 ${columns[offer.packages.length] ?? 'sm:grid-cols-2 lg:grid-cols-3'}`}
      >
        {offer.packages.map((entry) => (
          <li key={entry.id}>
            <article
              className={`flex h-full flex-col rounded-3xl border p-6 shadow-card sm:p-7 ${
                entry.highlighted ? 'border-primary bg-accent' : 'border-border bg-surface'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold tracking-tight">{entry.name}</h3>
                {entry.highlighted && (
                  <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">
                    {t('recommended')}
                  </span>
                )}
              </div>
              <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
                <span className="text-4xl font-semibold tracking-tight tabular-nums">
                  {formatEuros(entry.price, locale)}
                </span>
                <span className="text-sm text-muted">
                  {t(entry.billing === 'monthly' ? 'perMonth' : 'once')}
                </span>
              </p>
              {months > 0 && entry.billing === 'monthly' && (
                <p className="mt-2 text-sm font-semibold text-primary">
                  {t('trialCard', { months })}
                </p>
              )}
              {entry.description && (
                <p className="mt-3 text-sm leading-relaxed text-pretty text-muted">
                  {entry.description}
                </p>
              )}
              {entry.days > 0 && (
                <p className="mt-2 text-sm text-muted">{t('ready', { days: entry.days })}</p>
              )}
              {entry.includes.length > 0 && (
                <ul className="mt-5 space-y-2 text-sm">
                  {entry.includes.map((point) => (
                    <li key={point} className="flex gap-2.5">
                      <span aria-hidden="true" className="text-primary">
                        ✓
                      </span>
                      {point}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-auto pt-7">
                <Link
                  href={
                    offer.open
                      ? productOrderPath(offer.slug, { package: entry.id })
                      : productEnquiryPath(offer.slug)
                  }
                  className={`${buttonClass(entry.highlighted ? 'primary' : 'secondary')} w-full py-3`}
                >
                  {!offer.open
                    ? t('enquire')
                    : entry.billing === 'monthly' && months
                      ? t('tryFree')
                      : t('orderPackage')}
                  <span className="sr-only"> · {entry.name}</span>
                </Link>
              </div>
            </article>
          </li>
        ))}
      </ul>
      <div className="mt-5 space-y-2 text-sm leading-relaxed text-muted">
        {offer.contactNote && (
          <p>
            <Link
              href={productEnquiryPath(offer.slug)}
              className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
            >
              {offer.contactNote}
            </Link>
          </p>
        )}
        {!offer.open && <p>{t('orderingClosed')}</p>}
        <p className="text-xs">
          {offer.priceNote || (offer.vatRate ? t('vatPlus', { rate: offer.vatRate }) : t('vatNone'))}
        </p>
      </div>
    </section>
  )
}
