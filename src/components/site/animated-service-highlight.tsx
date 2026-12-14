'use client'

import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

import { afterPageLoad, prefersLessData } from './after-page-load'
import styles from './service-hero.module.css'

const hoverMotion = '(any-hover: hover) and (prefers-reduced-motion: no-preference)'

export function AnimatedServiceHighlight({
  children,
  src,
  preload = 'none',
}: {
  children: ReactNode
  src: string
  preload?: 'none' | 'metadata' | 'auto'
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)

  const stop = useCallback(() => {
    setPlaying(false)
    const video = videoRef.current
    if (!video) return
    video.pause()
    if (video.readyState > 0) video.currentTime = 0
  }, [])

  useEffect(() => {
    const preference = window.matchMedia(hoverMotion)
    const stopWhenUnavailable = () => {
      if (!preference.matches) stop()
    }
    preference.addEventListener('change', stopWhenUnavailable)
    return () => preference.removeEventListener('change', stopWhenUnavailable)
  }, [stop])

  useEffect(() => {
    const video = videoRef.current
    if (preload === 'none' || !video || !('IntersectionObserver' in window) || prefersLessData())
      return

    const preference = window.matchMedia(hoverMotion)
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || !preference.matches) return
        // Prepare the first frame while the card is nearby, without starting playback.
        if (!video.hasAttribute('src')) video.src = src
        observer.unobserve(video)
      },
      { rootMargin: '100px' },
    )
    const update = () => {
      if (preference.matches && !video.hasAttribute('src')) observer.observe(video)
      else observer.unobserve(video)
    }
    // Warm up only after the page has loaded; a hover before then loads the clip itself (start).
    const cancel = afterPageLoad(() => {
      update()
      preference.addEventListener('change', update)
    })
    return () => {
      cancel()
      observer.disconnect()
      preference.removeEventListener('change', update)
    }
  }, [src, preload])

  function start(event: PointerEvent<HTMLLIElement>) {
    const video = videoRef.current
    if (!video || event.pointerType !== 'mouse' || !window.matchMedia(hoverMotion).matches) return

    // Also handle a pointer arriving before the observer or after a failed request.
    if (video.getAttribute('src') !== src || video.error) video.src = src
    void video.play().catch(() => {
      if (video.error) stop()
    })
  }

  return (
    <li
      className={styles.highlight}
      onPointerEnter={start}
      onPointerLeave={stop}
      onPointerCancel={stop}
    >
      {children}
      {/* The adjacent service label also describes the silent animation. */}
      <video
        ref={videoRef}
        className={styles.highlightVideo}
        aria-hidden="true"
        data-playing={playing || undefined}
        loop
        muted
        playsInline
        preload={preload}
        onPlaying={({ currentTarget }) => setPlaying(!currentTarget.paused)}
        onPause={() => setPlaying(false)}
        onError={stop}
      />
    </li>
  )
}
