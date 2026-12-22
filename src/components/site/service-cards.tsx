import Image from 'next/image'
import { getLocale, getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import { orderPath, quotePath, servicePath, type WebsiteLocale } from '@/lib/pages'
import { formatEuros } from '@/lib/shop/money'
import { offerView } from '@/lib/shop/offer'
import { loadShopSettings } from '@/lib/website/load'
import type { Service } from '@/payload-types'

import styles from './service-cards.module.css'

const illustratedServices = new Set([
  'ki-chat-assistenten',
  'ki-einstieg',
  'ki-automatisierung',
  'websites',
  'online-shop',
  'seo-und-ki-suche',
  'e-rechnung-ki',
  'software-und-apps',
])

export async function ServiceCards({
  services,
  showPrices,
}: {
  services: Service[]
  showPrices?: boolean | null
}) {
  if (!services.length) return null
  const locale = (await getLocale()) as WebsiteLocale
  const [t, shop, settings] = await Promise.all([
    getTranslations('Services'),
    getTranslations('Shop'),
    showPrices ? loadShopSettings(locale) : null,
  ])
  return (
    <ul data-service-cards="" className={styles.grid}>
      {services.map((service) => {
        const offer = settings ? offerView(service, settings) : null
        const packageInfo = offer && offer.kind !== 'quote' ? offer : null
        return (
          <li key={service.id}>
            <article className={styles.card}>
              {illustratedServices.has(service.slug) && (
                <div className={styles.artwork} aria-hidden="true">
                  <Image
                    src={`/service-icons/${service.slug}.webp`}
                    alt=""
                    width={320}
                    height={320}
                    unoptimized
                  />
                </div>
              )}
              <div className={styles.body}>
                <h3>{service.title}</h3>
                <p>{service.summary}</p>
                {offer && (
                  <div className={styles.package} data-service-package={offer.kind}>
                    {packageInfo ? (
                      <>
                        <strong>
                          {shop('from')} {formatEuros(packageInfo.base.price, locale)}
                        </strong>
                        <small>
                          {shop('oneOff')} ·{' '}
                          {packageInfo.vatRate === 0
                            ? shop('vatNone')
                            : shop('vatPlus', { rate: packageInfo.vatRate })}
                        </small>
                        <small>{shop('baseDays', { days: packageInfo.base.days })}</small>
                      </>
                    ) : (
                      <strong>{shop('priceOnRequest')}</strong>
                    )}
                  </div>
                )}
                <div className={styles.action}>
                  <Link href={servicePath(service.slug)} className={styles.detailLink}>
                    {t('readMore')}
                    <span className="sr-only"> · {service.title}</span>
                    <span aria-hidden="true" className={styles.arrow}>
                      →
                    </span>
                  </Link>
                  {offer && (
                    <Link
                      href={
                        offer.kind === 'order' ? orderPath(service.slug) : quotePath(service.slug)
                      }
                      className={styles.packageLink}
                    >
                      {offer.kind === 'order' ? shop('configure') : shop('requestQuote')}
                      <span className="sr-only"> · {service.title}</span>
                    </Link>
                  )}
                </div>
              </div>
            </article>
          </li>
        )
      })}
    </ul>
  )
}

/** The selected services in the chosen order, or all published services when none are selected. */
export function selectServices(selected: (number | Service)[] | null | undefined, all: Service[]) {
  if (!selected?.length) return all
  const ids = selected.map((entry) => (typeof entry === 'object' ? entry.id : entry))
  return ids
    .map((id) => all.find((service) => service.id === id))
    .filter((service): service is Service => Boolean(service))
}
