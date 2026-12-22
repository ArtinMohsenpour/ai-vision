import Link from 'next/link'
import type { PayloadRequest } from 'payload'

import type { VisitEvent } from '@/lib/statistics/visit-events'
import {
  loadWebsiteStatistics,
  RANGES,
  umamiConnection,
  type Range,
  type Ranking,
} from '@/lib/statistics/website'

const EVENT_LABELS: Record<VisitEvent, string> = {
  contact_sent: 'Contact form sent',
  whatsapp_click: 'WhatsApp clicked',
  telegram_click: 'Telegram clicked',
  email_click: 'Email address clicked',
  phone_click: 'Phone number clicked',
  chat_opened: 'Chat opened',
  signup: 'Account created',
  checkout_started: 'Checkout started',
  quote_sent: 'Quote request sent',
  portfolio_opened: 'Portfolio project enlarged',
}

/** Period links; the page keeps the choice in its address. */
export function RangeLinks({ current, href }: { current: Range; href: string }) {
  return (
    <nav className="statistics__ranges" aria-label="Period">
      {RANGES.map((days) => (
        <Link
          key={days}
          href={`${href}?days=${days}`}
          aria-current={days === current ? 'true' : undefined}
          prefetch={false}
          scroll={false}
        >
          {days} days
        </Link>
      ))}
    </nav>
  )
}

/** Opens Umami's own dashboard. A plain link, so it works without client code. */
export function UmamiLink({ href }: { href: string }) {
  return (
    <a
      className="btn btn--style-secondary btn--size-small statistics__umami"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      Open Umami
      <span aria-hidden="true"> ↗</span>
      <span className="statistics__sr"> (opens in a new tab)</span>
    </a>
  )
}

/** Website numbers from Umami. Loads on its own, so the business numbers never wait for it. */
export async function WebsiteNumbers({
  user,
  days,
}: {
  user: PayloadRequest['user']
  days: Range
}) {
  const website = await loadWebsiteStatistics(user, days)
  if (website.status === 'off')
    return (
      <p className="statistics__empty">
        {umamiConnection().counting
          ? 'Visits are being counted. Open Umami to see visitors, pages, sources and events.'
          : 'Visits are not being counted yet: UMAMI_WEBSITE_ID is not set on this server.'}
      </p>
    )
  if (website.status === 'unavailable')
    return (
      <p className="statistics__empty">
        Umami did not answer. The other numbers on this page are not affected. Try again later, or
        check the API key.
      </p>
    )
  const { previous } = website
  const tiles = [
    { label: 'Visitors', value: website.visitors, before: previous?.visitors },
    { label: 'Page views', value: website.pageviews, before: previous?.pageviews },
  ]
  return (
    <>
      <ul className="statistics__tiles">
        {tiles.map((tile) => (
          <li key={tile.label} className="statistics__tile">
            <span className="statistics__label">{tile.label}</span>
            <span className="statistics__value">{tile.value}</span>
            {tile.before !== undefined && (
              <span className="statistics__note">
                {days} days before: {tile.before}
              </span>
            )}
          </li>
        ))}
      </ul>
      <div className="statistics__rankings">
        <RankingList title="Most viewed pages" rows={website.pages} />
        <RankingList title="Where visitors come from" rows={website.sources} />
        <RankingList
          title="What visitors do"
          rows={Object.entries(website.events)
            .map(([event, count]) => ({ name: EVENT_LABELS[event as VisitEvent], count }))
            .sort((a, b) => b.count - a.count)}
        />
      </div>
    </>
  )
}

function RankingList({ title, rows }: { title: string; rows: Ranking }) {
  return (
    <div className="statistics__ranking">
      <h3>{title}</h3>
      {rows.length ? (
        <ol>
          {rows.map((row) => (
            <li key={row.name}>
              <span>{row.name}</span>
              <span>{row.count}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="statistics__note">Nothing recorded yet.</p>
      )}
    </div>
  )
}
