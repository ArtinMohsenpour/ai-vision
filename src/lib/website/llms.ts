import { localizedPath } from '@/i18n/routing'
import { productPath, servicePath } from '@/lib/pages'
import { formatEuros } from '@/lib/shop/money'
import { offerView } from '@/lib/shop/offer'
import { productOffer } from '@/lib/shop/product-packages'
import type { Product, Service } from '@/payload-types'

type Guide = { title?: string | null; summary?: string | null; path: string }

/** One line of text; an empty field becomes ''. */
const line = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()
/** ': summary', or nothing when the summary is empty. */
const after = (summary: string | null | undefined) => (line(summary) ? `: ${line(summary)}` : '')

/** The German Markdown summary for AI tools, served at /llms.txt. German URLs only. */
export function llmsText({
  origin,
  services,
  products = [],
  settings,
  guides,
}: {
  origin: string
  services: Service[]
  products?: Product[]
  settings: Parameters<typeof offerView>[1]
  guides: Guide[]
}): string {
  const url = (path: string) => origin + localizedPath('de', path)
  const sections = [
    '# Rheino\n\n> Rheino ist ein Software- und KI-Studio aus Köln für Geschäftskunden (§14 BGB) in ganz Deutschland.',
  ]
  if (services.length) {
    const bullets = services.map((service) => {
      const offer = offerView(service, settings)
      const price =
        offer && offer.kind !== 'quote' ? ` Ab ${formatEuros(offer.base.price, 'de')}.` : ''
      return `- [${line(service.title)}](${url(servicePath(service.slug))})${after(service.summary)}${price}`
    })
    sections.push(`## Leistungen\n\n${bullets.join('\n')}`)
  }
  const available = products.filter(({ state, seo }) => state === 'available' && !seo?.noIndex)
  if (available.length) {
    const bullets = available.map((product) => {
      const packages = (productOffer(product, settings)?.packages ?? []).map(
        ({ name, price, billing }) =>
          `${name} ${formatEuros(price, 'de')}${billing === 'monthly' ? ' im Monat' : ''}`,
      )
      return `- [${line(product.title)}](${url(productPath(product.slug))})${after(product.summary)}${packages.length ? ` Preise: ${packages.join(', ')}.` : ''}`
    })
    sections.push(`## Produkte\n\n${bullets.join('\n')}`)
  }
  const titled = guides.filter((guide) => line(guide.title))
  if (titled.length) {
    const bullets = titled.map(
      (guide) => `- [${line(guide.title)}](${url(guide.path)})${after(guide.summary)}`,
    )
    sections.push(`## Ratgeber\n\n${bullets.join('\n')}`)
  }
  return sections.join('\n\n') + '\n'
}
