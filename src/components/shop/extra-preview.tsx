'use client'

import { useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'

import type { OrderPageExtra, PreviewMedia } from '@/lib/shop/order-page'
import { ExtraIcon } from './extra-icons'

function Check() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      className="mt-1 shrink-0 text-primary"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5 12 4 4 10-10" />
    </svg>
  )
}

const reducedMotion = '(prefers-reduced-motion: reduce)'
const subscribeMotion = (onChange: () => void) => {
  const query = window.matchMedia(reducedMotion)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** True when the visitor asked for less motion (false while rendering on the server). */
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(reducedMotion).matches,
    () => false,
  )
}

/**
 * The extra's picture on top of the preview, in a rounded frame: an image, or a short video that
 * plays muted in a loop (with controls instead of autoplay when the visitor prefers less motion).
 */
function Media({ media, icon }: { media: PreviewMedia | null; icon: OrderPageExtra['icon'] }) {
  const calm = usePrefersReducedMotion()
  const frame =
    'relative overflow-hidden rounded-2xl border border-border bg-accent shadow-card ring-1 ring-white/5'
  if (!media)
    return (
      <div className={`${frame} flex h-32 items-center justify-center text-primary`}>
        <ExtraIcon name={icon} size={44} />
      </div>
    )
  if (media.kind === 'video')
    return (
      <div className={`${frame} aspect-video`}>
        <video
          key={`${media.src}-${calm}`}
          className="h-full w-full object-cover"
          aria-label={media.alt || undefined}
          autoPlay={!calm}
          controls={calm}
          muted
          loop
          playsInline
          preload="metadata"
        >
          <source src={media.src} type={media.type} />
        </video>
      </div>
    )
  return (
    <div className={`${frame} aspect-video`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- sizes are pre-generated WebP files */}
      <img
        src={media.src}
        srcSet={media.srcSet}
        sizes="(min-width: 1024px) 420px, 100vw"
        width={media.width}
        height={media.height}
        alt={media.alt}
        className="h-full w-full object-cover"
        loading="lazy"
        decoding="async"
      />
    </div>
  )
}

/** What the customer gets with one extra: picture or video on top, then text and "what you get". */
export function ExtraPreview({ extra }: { extra: OrderPageExtra | undefined }) {
  const t = useTranslations('Shop')
  if (!extra) return <p className="p-5 text-sm text-muted">{t('previewHint')}</p>
  return (
    <div className="p-3 sm:p-4">
      <Media media={extra.media} icon={extra.icon} />
      <div className="px-2 pt-5 pb-2">
        <h3 className="text-lg font-semibold tracking-tight">{extra.title}</h3>
        {extra.description && (
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{extra.description}</p>
        )}
        {extra.includes.length > 0 && (
          <>
            <p className="mt-4 text-xs font-semibold tracking-wide text-muted uppercase">
              {t('whatYouGet')}
            </p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {extra.includes.map((item) => (
                <li key={item} className="flex gap-2">
                  <Check />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
