'use client'

import { useEffect, useState, type ComponentProps } from 'react'

import { Link } from '@/i18n/navigation'
import { buttonClass } from './cms-link'

/**
 * Order bar for phones and tablets on a service page: the price and the main button stay one tap
 * away once the heading's buttons (`[data-service-actions]`) have scrolled out of view. Hidden on
 * large screens and while the heading's buttons are visible. Body padding for it: globals.css.
 */
export function StickyCta({
  price,
  note,
  href,
  label,
}: {
  price: string
  note: string
  href: ComponentProps<typeof Link>['href']
  label: string
}) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const target = document.querySelector('[data-service-actions]')
    if (!target) return
    const observer = new IntersectionObserver(([entry]) =>
      setShow(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [])
  return (
    <div
      data-sticky-cta={show ? 'visible' : 'hidden'}
      aria-hidden={!show}
      inert={!show}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md transition-transform duration-300 motion-reduce:transition-none lg:hidden ${
        show ? 'translate-y-0' : 'translate-y-full'
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-semibold tracking-tight tabular-nums">{price}</p>
          {note && <p className="truncate text-xs text-muted">{note}</p>}
        </div>
        <Link href={href} className={`${buttonClass('primary')} shrink-0`}>
          {label}
        </Link>
      </div>
    </div>
  )
}
