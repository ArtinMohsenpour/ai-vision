'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type MouseEvent } from 'react'

import { mediaPath } from '@/lib/media-url'
import type { Media } from '@/payload-types'
import { trackEvent } from '@/lib/statistics/track'
import { ResponsiveImage } from './media-image'
import styles from './project-showcase.module.css'
import { usePrefersReducedMotion } from './use-prefers-reduced-motion'

/** Muted preview that plays only while on screen, the tab is visible and nothing paused it. */
function FrameFilm({ src, play }: { src: string; play: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const film = ref.current
    if (!film) return
    let visible = false
    const sync = () => {
      const onScreen = visible && !document.hidden
      if (onScreen && play && !film.hasAttribute('src')) film.src = src
      if (onScreen && play) void film.play().catch(() => {})
      else film.pause()
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(film)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      film.pause()
    }
  }, [src, play])

  return (
    <video
      ref={ref}
      className={styles.film}
      aria-hidden="true"
      tabIndex={-1}
      muted
      loop
      playsInline
      preload="none"
      onLoadedData={({ currentTarget }) => {
        currentTarget.dataset.ready = ''
      }}
    />
  )
}

/**
 * The project's screenshot (or muted screen recording) in a browser frame. Clicking it opens the
 * full screenshot, or the recording with controls, in a modal dialog.
 */
export function ProjectFrame({
  title,
  address,
  image,
  video,
}: {
  title: string
  /** Shown in the address bar: the site's host, or the project name without a link. */
  address: string
  image: Media | null
  video: string | null
}) {
  const t = useTranslations('Portfolio')
  const dialog = useRef<HTMLDialogElement>(null)
  const [paused, setPaused] = useState(false)
  const [failed, setFailed] = useState(false)
  const reducedMotion = usePrefersReducedMotion()
  const showFilm = Boolean(video) && !reducedMotion

  // Light dismiss: `closedby="any"` where supported; this covers browsers without it (Safari).
  function onBackdrop(event: MouseEvent<HTMLDialogElement>) {
    const box = event.currentTarget
    if (event.target !== box) return
    const rect = box.getBoundingClientRect()
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.bottom &&
      rect.left <= event.clientX &&
      event.clientX <= rect.right
    if (!inside) box.close()
  }

  return (
    <>
      <div className={styles.frame}>
        <div className={styles.toolbar} aria-hidden="true">
          <span className={styles.dots}>
            <i />
            <i />
            <i />
          </span>
          <span className={styles.address}>
            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            <span>{address}</span>
          </span>
        </div>
        <button
          type="button"
          className={styles.screen}
          aria-haspopup="dialog"
          aria-label={t('enlarge', { title })}
          onClick={() => {
            dialog.current?.showModal()
            trackEvent('portfolio_opened')
          }}
        >
          {image && (
            <ResponsiveImage
              media={image}
              alt=""
              className={styles.shot}
              sizes="(min-width: 1152px) 640px, (min-width: 1024px) 56vw, 94vw"
            />
          )}
          {showFilm && video && <FrameFilm src={video} play={!paused} />}
          <span className={styles.hint} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
            {t('enlargeHint')}
          </span>
        </button>
        {showFilm && (
          <button
            type="button"
            className={styles.pause}
            aria-label={t(paused ? 'play' : 'pause')}
            title={t(paused ? 'play' : 'pause')}
            onClick={() => setPaused(!paused)}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
              <path d={paused ? 'M8 5v14l11-7z' : 'M7 5h4v14H7zM13 5h4v14h-4z'} />
            </svg>
          </button>
        )}
      </div>

      <dialog
        ref={dialog}
        className={styles.lightbox}
        aria-label={t('screenshot', { title })}
        {...{ closedby: 'any' }}
        onClick={onBackdrop}
      >
        <button type="button" className={styles.close} aria-label={t('close')} onClick={() => dialog.current?.close()}>
          <span aria-hidden="true">×</span>
        </button>
        {video && !failed ? (
          <video
            aria-label={t('videoLabel', { title })}
            src={video}
            poster={image ? (mediaPath(image.url) ?? undefined) : undefined}
            controls
            muted
            playsInline
            preload="none"
            onError={() => setFailed(true)}
          />
        ) : (
          image && <ResponsiveImage media={image} sizes="min(94vw, 1400px)" />
        )}
        {failed && (
          <p className={styles.playbackError} role="status">
            {t('videoUnavailable')}
          </p>
        )}
      </dialog>
    </>
  )
}
