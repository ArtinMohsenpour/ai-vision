import type { VisitEvent } from './visit-events'

let enabled = false

/** Called by the VisitTracker, which is rendered only while statistics are on. */
export function enableTracking() {
  enabled = true
}

function send(data: Record<string, string>) {
  if (!enabled) return
  // keepalive: the message still goes out when the click leaves the page. No cookies are sent.
  void fetch('/api/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    credentials: 'omit',
    keepalive: true,
  }).catch(() => {})
}

/** Reports something a visitor did. Only the event name and the page, never what they typed. */
export function trackEvent(event: VisitEvent) {
  send({ path: window.location.pathname, event })
}

let quoteSubmitted = false

/** The quote form was submitted; whether it worked is known on the next page. */
export function quoteSubmitting() {
  quoteSubmitted = true
}

/** Counts a sent quote once: reloading or reopening the confirmation does not count again. */
export function trackQuoteSent() {
  if (!quoteSubmitted) return
  quoteSubmitted = false
  trackEvent('quote_sent')
}

/** `first`: the page was opened from outside, so where the visitor came from is known. */
export function trackPage(first: boolean) {
  const path = window.location.pathname
  if (!first) return send({ path })
  const query = new URLSearchParams(
    [...new URLSearchParams(window.location.search)].filter(([key]) => key.startsWith('utm_')),
  ).toString()
  send({
    path,
    ...(query ? { query: query.slice(0, 500) } : {}),
    ...(document.referrer ? { referrer: document.referrer.slice(0, 2000) } : {}),
  })
}
