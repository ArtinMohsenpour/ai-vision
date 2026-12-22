'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

import { enableTracking, trackEvent, trackPage } from '@/lib/statistics/track'
import type { VisitEvent } from '@/lib/statistics/visit-events'

const CONTACT_LINKS: [string, VisitEvent][] = [
  ['https://wa.me/', 'whatsapp_click'],
  ['https://t.me/', 'telegram_click'],
  ['mailto:', 'email_click'],
  ['tel:', 'phone_click'],
]

/**
 * Our own small tracking message (docs/statistics.md): reports page views and clicks on contact
 * links to /api/visit. Reads nothing from the device and stores nothing in the browser.
 */
export function VisitTracker() {
  const pathname = usePathname()
  const last = useRef<string | null>(null)

  useEffect(() => {
    if (last.current === pathname) return
    const first = last.current === null
    last.current = pathname
    enableTracking()
    trackPage(first)
  }, [pathname])

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      const href = link?.getAttribute('href') ?? ''
      const match = CONTACT_LINKS.find(([start]) => href.startsWith(start))
      if (match) trackEvent(match[1])
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  return null
}
