import { getFormatter, getTranslations } from 'next-intl/server'

import { buttonClass } from '@/components/site/cms-link'
import { Link } from '@/i18n/navigation'
import { productOrderPath } from '@/lib/pages'
import { maintenanceIsOpen, standaloneOffer } from '@/lib/shop/maintenance'
import { submitMaintenance } from '@/lib/shop/maintenance-actions'
import { formatEuros } from '@/lib/shop/money'
import { changePackage } from '@/lib/shop/product-actions'
import { productPackages } from '@/lib/shop/product-packages'
import { productStatus } from '@/lib/shop/product-status'
import type { Product, ProductSubscription } from '@/payload-types'
import { MaintenanceForm } from './maintenance-form'
import { MaintenanceStatusRefresh } from './maintenance-interactions'
import { PackageForm } from './package-form'

export async function PortalProducts({
  subscriptions,
  products,
  locale,
  returning,
  changed,
}: {
  subscriptions: ProductSubscription[]
  products: Product[]
  locale: 'de' | 'en'
  returning?: string
  changed?: string
}) {
  const t = await getTranslations('ProductAccount')
  // Given-up attempts are only worth showing while they can be continued.
  const shown = subscriptions.filter((record) => productStatus(record) !== 'expired')
  return (
    <section className="space-y-4" aria-labelledby="products-heading">
      <h2 id="products-heading" className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {shown.length === 0 && (
        <div className="rounded-2xl border border-border bg-surface p-6">
          <p className="text-muted">{t('empty')}</p>
          <Link href="/products" className={`${buttonClass('secondary')} mt-4`}>
            {t('browse')}
          </Link>
        </div>
      )}
      {shown.map((record) => (
        <ProductCard
          key={record.id}
          record={record}
          product={products.find(({ id }) => id === record.product)}
          locale={locale}
          returning={returning === String(record.id)}
          changed={changed === String(record.id)}
        />
      ))}
    </section>
  )
}

async function ProductCard({
  record,
  product,
  locale,
  returning,
  changed,
}: {
  record: ProductSubscription
  /** Undefined once the product is no longer published; the subscription goes on. */
  product?: Product
  locale: 'de' | 'en'
  returning: boolean
  changed: boolean
}) {
  const [t, format] = await Promise.all([getTranslations('ProductAccount'), getFormatter()])
  const status = productStatus(record)
  const billing = record.maintenanceBilling
  const amount = formatEuros(
    standaloneOffer(record.monthlyNet, record.vatRate)?.total ?? record.monthlyNet,
    locale,
  )
  const date = (value: string) =>
    format.dateTime(new Date(value), { dateStyle: 'long', timeZone: 'Europe/Berlin' })
  const open = maintenanceIsOpen(billing?.status)
  const trial = billing?.status === 'trialing'
  const nextSteps = product?.ordering?.nextSteps?.trim()
  const others = product
    ? productPackages(product).flatMap((entry) => {
        const offer = standaloneOffer(entry.price, record.vatRate)
        return entry.billing === 'monthly' && offer
          ? [
              {
                id: entry.id,
                name: entry.name,
                price: offer.total,
                label: t('monthly', { amount: formatEuros(offer.total, locale) }),
              },
            ]
          : []
      })
    : []
  const canChange = (status === 'setup' || status === 'trialing' || status === 'active') && others.length > 1

  return (
    <article
      data-product-status={status}
      aria-label={record.title}
      className="rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{record.title}</h3>
          <p className="text-sm text-muted">{record.packageName}</p>
        </div>
        <span className="rounded-full bg-chip px-3 py-1 text-xs">{t(`status.${status}`)}</span>
      </div>
      <p className="mt-3 font-semibold">{t('monthly', { amount })}</p>
      {Boolean(record.vatRate) && (
        <p className="text-xs text-muted">{t('vat', { rate: record.vatRate! })}</p>
      )}

      <div className="mt-3 space-y-2 text-sm">
        {returning && status !== 'checkout' && open && (
          <p role="status" className="font-semibold text-primary">
            {t('ordered')}
          </p>
        )}
        {returning && status === 'checkout' && (
          <MaintenanceStatusRefresh>{t('returning')}</MaintenanceStatusRefresh>
        )}
        {changed && (
          <p role="status" className="font-semibold text-primary">
            {t('changed')}
          </p>
        )}
        {status === 'setup' && (
          <p className="text-muted">{t(record.trialMonths ? 'setupNote' : 'setupNotePaid')}</p>
        )}
        {status === 'trialing' && billing?.renewsAt && (
          <p>{t('freeUntil', { date: date(billing.renewsAt), amount })}</p>
        )}
        {status === 'active' && billing?.renewsAt && (
          <p className="text-muted">{t('renews', { date: date(billing.renewsAt) })}</p>
        )}
        {status === 'ending' && billing?.endsAt && (
          <p>{t('ends', { date: date(billing.endsAt) })}</p>
        )}
        {status === 'problem' && <p className="text-[var(--error-text)]">{t('problemNote')}</p>}
      </div>

      {status === 'setup' && nextSteps && (
        <div className="mt-4 rounded-xl bg-tint p-4 text-sm">
          <h4 className="font-semibold">{t('nextTitle')}</h4>
          <p className="mt-1 leading-relaxed whitespace-pre-line text-muted">{nextSteps}</p>
        </div>
      )}

      {status === 'checkout' && !returning && product && (
        <Link
          href={productOrderPath(product.slug, { package: record.packageId })}
          className={`${buttonClass('secondary')} mt-4`}
        >
          {t('resume')}
        </Link>
      )}

      {open && (
        <div className="mt-5 space-y-3">
          {canChange && (
            <details className="rounded-xl border border-border p-3 text-sm">
              <summary className="cursor-pointer font-medium">{t('change')}</summary>
              <p className="my-3 text-muted">{t(trial ? 'changeNoteTrial' : 'changeNote')}</p>
              <PackageForm
                action={changePackage.bind(null, locale, record.id)}
                packages={others}
                current={record.packageId ?? ''}
              />
            </details>
          )}
          {status !== 'ending' && billing?.renewsAt && (
            <details className="rounded-xl border border-border p-3 text-sm">
              <summary className="cursor-pointer font-medium">{t('cancel')}</summary>
              <p className="my-3">
                {t('cancelNote', { product: record.title, date: date(billing.renewsAt) })}
              </p>
              <MaintenanceForm
                operation="cancel"
                action={submitMaintenance.bind(null, locale, record.id, 'cancel', 'product')}
                ends={new Date(billing.renewsAt).toISOString()}
              />
            </details>
          )}
          <MaintenanceForm
            operation="portal"
            action={submitMaintenance.bind(null, locale, record.id, 'portal', 'product')}
          />
        </div>
      )}
    </article>
  )
}
