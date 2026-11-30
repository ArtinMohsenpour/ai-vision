import type { WebsitePage } from '@/lib/website/load'
import { buttonClass, CmsLink } from './cms-link'

export function PageHeading({
  eyebrow,
  title,
  subtitle,
  actions,
  shortcut,
}: Pick<WebsitePage, 'eyebrow' | 'title' | 'subtitle' | 'actions'> & {
  shortcut?: { href: string; label: string }
}) {
  if (![eyebrow, title, subtitle].some((value) => value?.trim()) && !actions?.length && !shortcut) return null
  return (
    <header className="mx-auto max-w-3xl py-14 text-center sm:py-20">
      {eyebrow?.trim() && <p data-page-eyebrow="" className="mb-4 text-xs font-semibold tracking-[0.18em] text-primary uppercase">{eyebrow}</p>}
      {title?.trim() && (
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{title}</h1>
      )}
      {subtitle?.trim() && <p className="mt-5 text-lg leading-relaxed text-pretty text-muted">{subtitle}</p>}
      {shortcut || actions?.length ? (
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {shortcut && <a href={shortcut.href} className={buttonClass('primary')}>{shortcut.label}</a>}
          {actions?.map((action) => (
            <CmsLink key={action.id} link={action.link} className={buttonClass(action.appearance)}>
              {action.label}
            </CmsLink>
          ))}
        </div>
      ) : null}
    </header>
  )
}
