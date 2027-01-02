import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter, SetStepNav } from '@payloadcms/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { AdminViewServerProps, Where } from 'payload'
import { formatAdminURL } from 'payload/shared'
import { Suspense, type CSSProperties } from 'react'

import { formatEuros } from '@/lib/shop/money'
import {
  loadBusinessStatistics,
  OPEN_WORK,
  type BusinessStatistics,
  type MonthStatistics,
} from '@/lib/statistics/business'
import { rangeOf, umamiConnection } from '@/lib/statistics/website'
import { RangeLinks, UmamiLink, WebsiteNumbers } from './statistics-website'

const money = (cents: number) => formatEuros(cents, 'de')

const monthName = (month: string, style: 'short' | 'long') =>
  new Intl.DateTimeFormat('en-US', { month: style, year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  )

/** The list's own filter in the URL, so a number opens exactly the records it counts. */
function listQuery(where: Where): string {
  const query = new URLSearchParams()
  Object.entries(where).forEach(([field, condition], index) => {
    for (const [operator, value] of Object.entries(condition as Record<string, unknown>))
      query.set(`where[or][0][and][${index}][${field}][${operator}]`, String(value))
  })
  return query.toString()
}

/** Admin page /admin/statistics: business numbers from our own database, website numbers from Umami. */
export default async function StatisticsView({
  initPageResult,
  params,
  searchParams,
}: AdminViewServerProps) {
  const { req, permissions, locale, visibleEntities } = initPageResult
  const { payload, user } = req
  const adminRoute = payload.config.routes.admin

  // Payload does not protect custom views: everyone gets here, signed in or not.
  if (user?.collection !== 'users')
    redirect(
      `${formatAdminURL({ adminRoute, path: '/login' })}?redirect=${encodeURIComponent(
        formatAdminURL({ adminRoute, path: '/statistics' }),
      )}`,
    )

  const statistics = await loadBusinessStatistics(payload, user)
  const days = rangeOf(searchParams?.days)
  const umami = umamiConnection()

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={locale}
      params={params}
      payload={payload}
      permissions={permissions}
      req={req}
      searchParams={searchParams}
      user={user}
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: 'Statistics' }]} />
      <Gutter className="statistics">
        <header>
          <h1>Statistics</h1>
          <p className="statistics__intro">
            Live business numbers from your own records, visitor numbers from Umami. Months follow
            German time.
          </p>
        </header>
        {statistics.testMode && (
          <p className="statistics__notice">
            <strong>Test mode:</strong> Stripe is not live yet, so the amounts include test
            payments.
          </p>
        )}
        <OpenWork open={statistics.open} adminRoute={adminRoute} />
        <ThisMonth statistics={statistics} />
        <Payments months={statistics.months} />
        <MonthTable months={statistics.months} />
        <section aria-labelledby="statistics-website">
          <div className="statistics__section-header">
            <h2 id="statistics-website">Website visitors</h2>
            <div className="statistics__section-actions">
              {umami.readable && (
                <RangeLinks
                  current={days}
                  href={formatAdminURL({ adminRoute, path: '/statistics' })}
                />
              )}
              <UmamiLink href={umami.dashboardUrl} />
            </div>
          </div>
          <Suspense key={days} fallback={<p className="statistics__empty">Loading from Umami …</p>}>
            <WebsiteNumbers user={user} days={days} />
          </Suspense>
          <p className="statistics__note statistics__footnote">
            Estimates, without visitors who asked not to be tracked. With few visits, look at the
            counts and not at percentages.
          </p>
        </section>
      </Gutter>
    </DefaultTemplate>
  )
}

function OpenWork({ open, adminRoute }: { open: BusinessStatistics['open']; adminRoute: string }) {
  const items = [
    {
      label: 'Contact enquiries to answer',
      count: open.enquiries,
      collection: 'form-submissions',
      where: OPEN_WORK.enquiries,
    },
    {
      label: 'Quote requests to answer',
      count: open.quoteRequests,
      collection: 'quote-requests',
      where: OPEN_WORK.quoteRequests,
    },
    {
      label: 'Paid orders to start',
      count: open.orders,
      collection: 'orders',
      where: OPEN_WORK.orders,
    },
    {
      label: 'Bills waiting for payment',
      count: open.bills,
      note: open.bills ? `${money(open.billsAmount)} due` : undefined,
      collection: 'bills',
      where: OPEN_WORK.bills,
    },
    {
      label: 'Ordered products to set up',
      count: open.productSetups,
      collection: 'product-subscriptions',
      where: OPEN_WORK.productSetups,
    },
  ] as const
  return (
    <section aria-labelledby="statistics-open">
      <h2 id="statistics-open">To do now</h2>
      <ul className="statistics__tiles">
        {items.map((item) => (
          <li key={item.collection}>
            <Link
              className={`statistics__tile statistics__tile--link${item.count ? ' statistics__tile--open' : ''}`}
              href={`${formatAdminURL({ adminRoute, path: `/collections/${item.collection}` })}?${listQuery(item.where)}`}
              prefetch={false}
            >
              <span className="statistics__label">{item.label}</span>
              <span className="statistics__value">{item.count}</span>
              <span className="statistics__note">
                {'note' in item && item.note
                  ? item.note
                  : item.count
                    ? 'Open the list'
                    : 'All done'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ThisMonth({
  statistics: { months, maintenance, products },
}: {
  statistics: BusinessStatistics
}) {
  const [last, current] = months.slice(-2)
  const tiles = [
    { label: 'Payments received', value: money(current.payments), last: money(last.payments) },
    { label: 'Paid orders', value: current.orders, last: last.orders },
    { label: 'Quote requests', value: current.quoteRequests, last: last.quoteRequests },
    { label: 'Contact enquiries', value: current.enquiries, last: last.enquiries },
    { label: 'New customers', value: current.customers, last: last.customers },
  ]
  return (
    <section aria-labelledby="statistics-month">
      <h2 id="statistics-month">{monthName(current.month, 'long')} so far</h2>
      <ul className="statistics__tiles">
        {tiles.map((tile) => (
          <li key={tile.label} className="statistics__tile">
            <span className="statistics__label">{tile.label}</span>
            <span className="statistics__value">{tile.value}</span>
            <span className="statistics__note">Last month: {tile.last}</span>
          </li>
        ))}
        <li className="statistics__tile">
          <span className="statistics__label">Maintenance per month (net)</span>
          <span className="statistics__value">{money(maintenance.monthlyNet)}</span>
          <span className="statistics__note">
            {maintenance.subscriptions} running{' '}
            {maintenance.subscriptions === 1 ? 'subscription' : 'subscriptions'}
          </span>
        </li>
        <li className="statistics__tile">
          <span className="statistics__label">Products per month (net)</span>
          <span className="statistics__value">{money(products.monthlyNet)}</span>
          <span className="statistics__note">
            {products.subscriptions} running, {products.trials} of them free for now
          </span>
        </li>
      </ul>
    </section>
  )
}

/** The next round number (1, 2 or 5 × a power of ten, in whole euros) at or above the largest bar. */
function axisTop(cents: number): number {
  const euros = Math.max(cents / 100, 2)
  const power = 10 ** Math.floor(Math.log10(euros))
  return [1, 2, 5, 10].map((step) => step * power).find((top) => top >= euros)! * 100
}

function Payments({ months }: { months: MonthStatistics[] }) {
  const largest = Math.max(...months.map((month) => month.payments))
  const top = axisTop(largest)
  return (
    <section aria-labelledby="statistics-payments" className="statistics__payments">
      <h2 id="statistics-payments">Payments received, last 12 months</h2>
      <p className="statistics__note">
        Including VAT, minus refunds. Orders and bills only: maintenance subscriptions are collected
        by Stripe and not included.
      </p>
      {largest <= 0 ? (
        <p className="statistics__empty">No payments in the last 12 months.</p>
      ) : (
        <div className="statistics__chart">
          <div className="statistics__axis" aria-hidden="true">
            {[top, top / 2, 0].map((value) => (
              <span key={value}>{money(value)}</span>
            ))}
          </div>
          <ol className="statistics__plot">
            {months.map(({ month, payments }) => (
              <li
                key={month}
                className="statistics__column"
                tabIndex={0}
                aria-label={`${monthName(month, 'long')}: ${money(payments)}`}
                style={{ '--share': Math.max(payments, 0) / top } as CSSProperties}
              >
                <span className="statistics__bar" />
                <span className="statistics__tick" aria-hidden="true">
                  {monthName(month, 'short').slice(0, 3)}
                </span>
                <span className="statistics__tooltip" aria-hidden="true">
                  <strong>{money(payments)}</strong> {monthName(month, 'short')}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}

function MonthTable({ months }: { months: MonthStatistics[] }) {
  return (
    <section aria-labelledby="statistics-table">
      <h2 id="statistics-table">Month by month</h2>
      <div
        className="statistics__table table"
        tabIndex={0}
        role="group"
        aria-labelledby="statistics-table"
      >
        <table>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Payments</th>
              <th scope="col">Paid orders</th>
              <th scope="col">Quote requests</th>
              <th scope="col">Enquiries</th>
              <th scope="col">New customers</th>
            </tr>
          </thead>
          <tbody>
            {[...months].reverse().map((month) => (
              <tr key={month.month}>
                <th scope="row">{monthName(month.month, 'short')}</th>
                <td>{money(month.payments)}</td>
                <td>{month.orders}</td>
                <td>{month.quoteRequests}</td>
                <td>{month.enquiries}</td>
                <td>{month.customers}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="statistics__note">
        Paid orders count on the day they were placed. New customers count once their email address
        is verified.
      </p>
    </section>
  )
}
