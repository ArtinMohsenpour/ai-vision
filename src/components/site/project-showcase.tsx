import { getTranslations } from 'next-intl/server'

import { externalHref } from '@/lib/links'
import { isVideoMimeType } from '@/lib/media'
import { mediaPath } from '@/lib/media-url'
import type { WebsiteLocale } from '@/lib/pages'
import type { Home } from '@/payload-types'
import { isPublicMedia } from './media-image'
import { ProjectFrame } from './project-frame'
import styles from './project-showcase.module.css'
import { SiteIcon } from './site-icon'

type Project = NonNullable<Home['projects']>[number]

const twoDigits = (value: number) => String(value).padStart(2, '0')

function filmSource(project: Project) {
  const file = project.video
  return isPublicMedia(file) && isVideoMimeType(file.mimeType) ? mediaPath(file.url) : null
}

/**
 * The home portfolio: one case study per project, the screenshot in a browser frame beside what
 * the project is, its highlights, our role and the technology. Rows alternate sides on wide screens.
 */
export async function ProjectShowcase({ projects, locale }: { projects: Project[]; locale: WebsiteLocale }) {
  const t = await getTranslations({ locale, namespace: 'Portfolio' })
  return (
    <section id="portfolio" aria-labelledby="portfolio-heading" className={styles.section}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>{t('eyebrow')}</p>
            <h2 id="portfolio-heading" className={styles.title}>
              {t.rich('heading', { em: (text) => <em>{text}</em> })}
            </h2>
            <p className={styles.intro}>{t('intro')}</p>
          </div>
          <p className={styles.count}>
            <strong>{twoDigits(projects.length)}</strong> {t('count', { count: projects.length })}
          </p>
        </header>

        <ol className={styles.list} aria-label={t('projects')}>
          {projects.map((project, index) => {
            const href = externalHref(project.url)
            const headingId = `project-${index + 1}-title`
            const features = project.features?.filter((feature) => feature.text?.trim()) ?? []
            const stack = (project.stack ?? '').split(',').map((tag) => tag.trim()).filter(Boolean)
            return (
              <li key={project.id ?? index} className={styles.project} data-flip={index % 2 === 1 || undefined}>
                <div className={styles.media}>
                  <ProjectFrame
                    title={project.title}
                    address={href ? new URL(href).host.replace(/^www\./, '') : project.title}
                    image={isPublicMedia(project.image) ? project.image : null}
                    video={filmSource(project)}
                  />
                </div>
                <article className={styles.text} aria-labelledby={headingId}>
                  <div className={styles.meta}>
                    <span className={styles.index} aria-hidden="true">
                      {twoDigits(index + 1)}
                    </span>
                    {project.category && <span className={styles.category}>{project.category}</span>}
                    {project.status && (
                      <span className={styles.status}>
                        <i aria-hidden="true" />
                        {project.status}
                      </span>
                    )}
                  </div>
                  <h3 id={headingId} className={styles.name}>
                    {project.title}
                  </h3>
                  {project.role && (
                    <p className={styles.role}>
                      <SiteIcon name="people" size={17} />
                      <span>
                        <strong>{t('role')}:</strong> {project.role}
                      </span>
                    </p>
                  )}
                  {project.description && <p className={styles.description}>{project.description}</p>}
                  {features.length > 0 && (
                    <ul className={styles.features} aria-label={t('features')}>
                      {features.map((feature, position) => (
                        <li key={feature.id ?? position}>
                          <span className={styles.check} aria-hidden="true">
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                              <path d="m5 12.5 4.5 4.5L19 7.5" />
                            </svg>
                          </span>
                          {feature.text}
                        </li>
                      ))}
                    </ul>
                  )}
                  {(stack.length > 0 || href) && (
                    <div className={styles.foot}>
                      {stack.length > 0 && (
                        <ul className={styles.stack} aria-label={t('stack')}>
                          {stack.map((tag) => (
                            <li key={tag}>{tag}</li>
                          ))}
                        </ul>
                      )}
                      {href && (
                        <a className={styles.visit} href={href} target="_blank" rel="noopener noreferrer">
                          {t('visit')}
                          <span aria-hidden="true" className={styles.arrow}>
                            ↗
                          </span>
                          <span className="sr-only"> {t('newTab', { title: project.title })}</span>
                        </a>
                      )}
                    </div>
                  )}
                </article>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
