'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { externalHref } from '@/lib/links'
import { isVideoMimeType } from '@/lib/media'
import { mediaPath } from '@/lib/media-url'
import type { Home } from '@/payload-types'
import { isPublicMedia, ResponsiveImage } from './media-image'
import { usePrefersReducedMotion } from './use-prefers-reduced-motion'
import { PortfolioWater } from './portfolio-water'
import styles from './project-portfolio.module.css'

type Project = NonNullable<Home['projects']>[number]

function filmSource(project: Project) {
  const file = project.video
  return isPublicMedia(file) && isVideoMimeType(file.mimeType) ? mediaPath(file.url) : null
}

function BubbleFilm({
  src,
  play,
  hasPoster,
}: {
  src: string
  play: boolean
  hasPoster: boolean
}) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const film = ref.current
    if (!film) return
    let visible = false
    const sync = () => {
      const onScreen = visible && !document.hidden
      if (onScreen && (play || !hasPoster) && !film.hasAttribute('src')) film.src = src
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
  }, [src, play, hasPoster])

  return (
    <video
      ref={ref}
      className={styles.bubbleFilm}
      aria-hidden="true"
      tabIndex={-1}
      muted
      loop
      playsInline
      preload={hasPoster ? 'none' : 'metadata'}
      onLoadedData={({ currentTarget }) => {
        currentTarget.dataset.ready = ''
      }}
      onError={({ currentTarget }) => {
        delete currentTarget.dataset.ready
      }}
    />
  )
}

function ProjectDetailMedia({ project, play }: { project: Project; play: boolean }) {
  const t = useTranslations('Portfolio')
  const [failed, setFailed] = useState(false)
  const src = filmSource(project)
  const cover = isPublicMedia(project.image) ? project.image : null
  if (src && !failed) {
    return (
      <video
        className={styles.detailFilm}
        aria-label={t('videoLabel', { title: project.title })}
        src={src}
        poster={cover ? (mediaPath(cover.url) ?? undefined) : undefined}
        onError={() => setFailed(true)}
        controls
        muted
        playsInline
        autoPlay={play}
        preload="metadata"
      />
    )
  }
  return (
    <>
      {cover && (
        <ResponsiveImage
          media={cover}
          alt=""
          className={styles.detailImage}
          sizes="(max-width: 600px) 94vw, 540px"
        />
      )}
      {failed && (
        <p className={styles.playbackError} role="status">
          {t('videoUnavailable')}
        </p>
      )}
    </>
  )
}

// Left position (%), diameter (px), rise height (%), duration (s).
const air = [
  [4, 18, 68, 13],
  [11, 40, 35, 18],
  [22, 12, 88, 12],
  [30, 28, 62, 16],
  [36, 11, 31, 11],
  [42, 48, 82, 21],
  [54, 18, 39, 14],
  [62, 32, 57, 19],
  [70, 13, 94, 15],
  [77, 42, 36, 23],
  [88, 17, 74, 15],
  [95, 29, 48, 17],
]

export function ProjectPortfolio({ projects }: { projects: Project[] }) {
  const t = useTranslations('Portfolio')
  const pool = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [started, setStarted] = useState(false)
  const [settled, setSettled] = useState(false)
  const [inView, setInView] = useState(false)
  const [paused, setPaused] = useState(false)
  const [selected, setSelected] = useState<Project | null>(null)
  const reducedMotion = usePrefersReducedMotion()
  const projectUrl = externalHref(selected?.url)

  useEffect(() => {
    const field = pool.current
    if (!field) return
    let entered = false
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting)
      if (!entry.isIntersecting || entered) return
      entered = true
      const originY = field.querySelector<HTMLElement>(`.${styles.air}`)?.offsetHeight ?? field.clientHeight
      const originX = field.clientWidth / 2
      for (const slot of field.querySelectorAll<HTMLElement>('li')) {
        slot.style.setProperty('--entry-x', `${originX - slot.offsetLeft - slot.offsetWidth / 2}px`)
        slot.style.setProperty('--entry-y', `${originY - slot.offsetTop - slot.offsetHeight / 2}px`)
      }
      setStarted(true)
    })
    observer.observe(field)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (selected && !dialog.current?.open) dialog.current?.showModal()
  }, [selected])

  function closeProject() {
    dialog.current?.close()
    setSelected(null)
  }

  return (
    <section
      id="portfolio"
      aria-labelledby="portfolio-heading"
      className={styles.section}
      data-started={started || undefined}
      data-entering={(started && !settled) || undefined}
      onFocusCapture={() => setSettled(true)}
      data-rest={paused || !inView || Boolean(selected) || undefined}
      data-paused={paused || undefined}
    >
      <div className={styles.inner}>
        <header className={styles.header}>
          <div>
            <h2 id="portfolio-heading">{t.rich('heading', { em: (text) => <em>{text}</em> })}</h2>
            <p>{t('instruction')}</p>
          </div>
          <button
            type="button"
            className={styles.pause}
            onClick={() => setPaused(!paused)}
            aria-label={t(paused ? 'play' : 'pause')}
            title={t(paused ? 'play' : 'pause')}
          >
            <span aria-hidden="true" className={paused ? styles.playIcon : styles.pauseIcon} />
          </button>
        </header>
        <div ref={pool} className={styles.pool}>
          <div className={styles.air} aria-hidden="true">
            {air.map(([left, size, travel, duration], index) => (
              <i
                key={left}
                style={
                  {
                    '--source-x': `${(50 - left) * 0.86}cqw`,
                    '--left': `${left}%`,
                    '--diameter': `${size}px`,
                    '--travel': `${travel}cqh`,
                    '--rest-height': `${(travel * ((index % 4) + 1)) / 5}%`,
                    '--time': `${duration}s`,
                    '--delay': `${-(duration * ((left % 9) + 1)) / 11}s`,
                    '--sway': `${index % 2 ? -26 : 23}px`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <ul className={styles.fleet} data-count={projects.length} aria-label={t('projects')}>
            {projects.map((project, index) => {
              const src = filmSource(project)
              return (
                <li className={styles.slot} key={project.id ?? index}>
                  <button
                    type="button"
                    className={styles.bubble}
                    aria-haspopup="dialog"
                    aria-label={t('open', { title: project.title })}
                    onClick={() => setSelected(project)}
                  >
                    <span className={styles.globe}>
                      {isPublicMedia(project.image) && (
                        <ResponsiveImage
                          media={project.image}
                          alt=""
                          sizes="(max-width: 736px) 44vw, (max-width: 1024px) 30vw, 288px"
                          className={styles.cover}
                        />
                      )}
                      {src && (
                        <BubbleFilm
                          key={src}
                          src={src}
                          hasPoster={isPublicMedia(project.image)}
                          play={!reducedMotion && !paused && !selected}
                        />
                      )}
                      <span className={styles.glass} />
                      <span className={styles.caption}>
                        {project.category && (
                          <span className={styles.category}>{project.category}</span>
                        )}
                        <strong>{project.title}</strong>
                      </span>
                      <span aria-hidden="true" className={styles.plus}>
                        +
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <PortfolioWater still={paused || reducedMotion || Boolean(selected)} />
        </div>
      </div>
      {selected && (
        <dialog
          key={selected.id ?? selected.title}
          ref={dialog}
          className={styles.detail}
          aria-labelledby="portfolio-detail-title"
          onCancel={(event) => {
            event.preventDefault()
            closeProject()
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeProject()
          }}
        >
          <article>
            <ProjectDetailMedia project={selected} play={!reducedMotion && !paused} />
            <button
              type="button"
              className={styles.close}
              aria-label={t('close')}
              onClick={closeProject}
            >
              ×
            </button>
            <div className={styles.detailText}>
              {selected.category && <p className={styles.detailCategory}>{selected.category}</p>}
              <h3 id="portfolio-detail-title">{selected.title}</h3>
              {selected.description && <p>{selected.description}</p>}
              {projectUrl && (
                <a href={projectUrl}>
                  {t('visit')} <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>
          </article>
        </dialog>
      )}
    </section>
  )
}
