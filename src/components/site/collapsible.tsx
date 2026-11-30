'use client'

import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'

// Ease in and out: starts gently, glides, settles softly. Same timing for opening and closing.
const DURATION = 400
const EASING = 'cubic-bezier(0.65, 0, 0.35, 1)'

/**
 * A native <details> that slides open and shut with the panel height and a fade, in every
 * browser. Without JavaScript or with reduced motion it opens and closes at once. The content is
 * in the HTML either way, so search engines and find-in-page still see it.
 *
 * With an `id`, a link to #id opens it. Styles: `.collapsible` in globals.css; put
 * `collapsible-icon` on an icon in the summary to turn it while open (`--collapsible-turn`).
 */
export function Collapsible({
  id,
  className,
  summary,
  summaryClassName,
  children,
  ...data
}: {
  id?: string
  className?: string
  summary: ReactNode
  summaryClassName?: string
  children: ReactNode
} & { [key: `data-${string}`]: string | undefined }) {
  const details = useRef<HTMLDetailsElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const running = useRef<Animation | null>(null)

  useEffect(() => {
    const element = details.current
    if (!element?.id) return
    const openFromHash = () => {
      if (decodeURIComponent(window.location.hash.slice(1)) !== element.id || element.open) return
      element.open = true
      element.dataset.state = 'open'
    }
    openFromHash()
    window.addEventListener('hashchange', openFromHash)
    return () => window.removeEventListener('hashchange', openFromHash)
  }, [])

  function toggle(event: MouseEvent) {
    const element = details.current
    const body = panel.current
    if (!element || !body || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    event.preventDefault()

    const opening = element.dataset.state === 'closed' || !element.open
    // Start from where the panel is now, so a second click mid-way turns the motion around. A
    // closed panel counts as 0: browsers still report its full size while it is hidden.
    const from = element.open ? body.getBoundingClientRect().height : 0
    const fromOpacity = running.current ? getComputedStyle(body).opacity : opening ? '0' : '1'
    running.current?.cancel()
    element.dataset.state = opening ? 'open' : 'closed'
    if (opening) element.open = true
    const to = opening ? body.scrollHeight : 0

    body.style.overflow = 'hidden'
    const animation = body.animate(
      [
        { height: `${from}px`, opacity: fromOpacity },
        { height: `${to}px`, opacity: opening ? 1 : 0 },
      ],
      // Hold the last frame until the panel is closed, so the answer never flashes at full height.
      { duration: DURATION, easing: EASING, fill: 'forwards' },
    )
    running.current = animation
    animation.onfinish = () => {
      if (!opening) element.open = false
      running.current = null
      animation.cancel()
      body.style.overflow = ''
    }
  }

  return (
    <details
      ref={details}
      id={id}
      className={`collapsible ${className ?? ''}`}
      onToggle={(event) => {
        // Opened by find-in-page or closed without the animation: keep the icon in step.
        if (!running.current) event.currentTarget.dataset.state = event.currentTarget.open ? 'open' : 'closed'
      }}
      {...data}
    >
      <summary className={summaryClassName} onClick={toggle}>
        {summary}
      </summary>
      <div ref={panel} data-collapsible-panel="">
        {children}
      </div>
    </details>
  )
}
