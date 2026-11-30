import type { ContentItem } from '@/payload-types'
import { isPublicMedia, ResponsiveImage } from './media-image'

type Testimonial = NonNullable<NonNullable<ContentItem>[number]['testimonials']>[number]

// Static class names, so Tailwind generates them. One or two quotes never stretch into a row of three.
const columns = (count: number, wide: boolean) =>
  !wide || count === 1 ? 'max-w-2xl' : count % 2 === 0 && count % 3 !== 0 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

/** Customer quotes on cards: the quote, then the person with their photo or initials. */
export function Testimonials({ testimonials, wide }: { testimonials: Testimonial[]; wide: boolean }) {
  return (
    <ul role="list" data-testimonials="" className={`grid gap-4 ${columns(testimonials.length, wide)}`}>
      {testimonials.map((entry, index) => (
        <li key={entry.id ?? index}>
          <figure className="flex h-full flex-col rounded-2xl border border-border bg-surface p-6 shadow-card">
            <span aria-hidden="true" className="h-6 font-[Didot,'Bodoni_MT',Georgia,serif] text-6xl leading-none text-primary italic">
              “
            </span>
            <blockquote className="mt-2 flex-1 leading-relaxed text-pretty">
              <p>{entry.quote}</p>
            </blockquote>
            <figcaption className="mt-6 flex items-center gap-3 border-t border-border pt-4">
              {isPublicMedia(entry.photo) ? (
                <ResponsiveImage
                  media={entry.photo}
                  sizes="40px"
                  alt=""
                  className="size-10 shrink-0 rounded-full border border-border object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-chip text-xs font-semibold text-primary"
                >
                  {initials(entry.name)}
                </span>
              )}
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{entry.name}</span>
                {entry.role && <span className="block text-sm text-muted">{entry.role}</span>}
              </span>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  )
}
