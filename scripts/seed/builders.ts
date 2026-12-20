import type { WebsitePageSlug } from '../../src/lib/pages'
import { richText } from './lexical'
import type { BrandName } from '../../src/fields/brands'
import type { SiteIconName } from '../../src/fields/icons'

type Link =
  | { type: 'internal'; page: WebsitePageSlug }
  | { type: 'internal'; service: number }
  | { type: 'external'; url: string }

export const page = (slug: WebsitePageSlug): Link => ({ type: 'internal', page: slug })
export const service = (id: number): Link => ({ type: 'internal', service: id })

type Item = Record<string, unknown> & { type: string }
type SectionHeading = {
  eyebrow?: string
  title?: string
  subtitle?: string
  tone?: 'plain' | 'surface' | 'accent' | 'strong'
  alignment?: 'top' | 'center'
  headingPosition?: 'above' | 'beside'
}

export const text = (source: string): Item => ({ type: 'text', text: richText(source) })

/** Cards: title, text, then an optional icon, tag and logos. `highlight` is for key selling points. */
export const cards = (
  entries: [string, string, SiteIconName?, string?, BrandName[]?][],
  { numbered = false, style = 'standard' }: { numbered?: boolean; style?: 'standard' | 'highlight' | 'open' } = {},
): Item => ({
  type: 'cards',
  numbered,
  cardStyle: style,
  cards: entries.map(([title, body, icon, tag, logos]) => ({
    title,
    text: body,
    ...(icon ? { icon } : {}),
    ...(tag ? { tag } : {}),
    ...(logos ? { logos } : {}),
  })),
})

/** Timeline steps: title, text, then an optional icon and logos. */
export const steps = (entries: [string, string, SiteIconName?, BrandName[]?][]): Item => ({
  type: 'steps',
  steps: entries.map(([title, body, icon, logos]) => ({
    title,
    text: body,
    ...(icon ? { icon } : {}),
    ...(logos ? { logos } : {}),
  })),
})

/** Numbered flow: open steps with a large number, a title, one short line and an icon. */
export const processFlow = (entries: { title: string; text: string; icon: SiteIconName }[]): Item => ({
  type: 'steps',
  stepsLayout: 'flow',
  steps: entries.map(({ title, text, icon }) => ({ title, text, icon })),
})

type DetailedStep = {
  title: string
  text: string
  icon: SiteIconName
  note?: string
  yourPart: string
  ourPart: string
  result: string
}

/** Detailed steps: one card per step with what the customer does, what we do and the result. */
export const detailedSteps = (entries: DetailedStep[]): Item => ({
  type: 'steps',
  stepsLayout: 'detailed',
  steps: entries,
})

/** Key facts: a short value above its label. */
export const facts = (entries: [value: string, label: string][]): Item => ({
  type: 'facts',
  facts: entries.map(([value, label]) => ({ value, label })),
})

/** Customer quotes: quote, name and role or business. */
export const testimonials = (entries: [string, string, string][]): Item => ({
  type: 'testimonials',
  testimonials: entries.map(([quote, name, role]) => ({ quote, name, role })),
})

/** "Who we help" cards: business type, problem, solution, icon and the matching service id. */
export const whoWeHelp = (
  entries: [string, string, string, SiteIconName, number | undefined, BrandName[]?][],
): Item => ({
  type: 'useCases',
  useCases: entries.map(([title, problem, solution, icon, serviceId, logos]) => ({
    title,
    problem,
    solution,
    icon,
    ...(logos ? { logos } : {}),
    ...(serviceId ? { service: serviceId } : {}),
  })),
})

/** "Who we build for" as a highlighted list: business, one line of what we build, icon, service. */
export const whoWeHelpList = (
  entries: { title: string; solution: string; icon: SiteIconName; serviceId?: number }[],
): Item => ({
  type: 'useCases',
  useCasesLayout: 'list',
  useCases: entries.map(({ title, solution, icon, serviceId }) => ({
    title,
    solution,
    icon,
    ...(serviceId ? { service: serviceId } : {}),
  })),
})

export const faq = (entries: [string, string][]): Item => ({
  type: 'faq',
  faq: entries.map(([question, answer]) => ({ question, answer: richText(answer) })),
})

export const serviceCards = (showServicePrices = false): Item => ({
  type: 'services',
  services: [],
  showServicePrices,
})

export const buttons = (entries: [string, Link, ('primary' | 'secondary')?][]): Item => ({
  type: 'buttons',
  buttons: entries.map(([label, link, appearance = 'primary']) => ({
    label,
    appearance,
    link: { ...link, newTab: false },
  })),
})

export const fullWidth = (heading: SectionHeading, content: Item[]) => ({
  blockType: 'fullWidth',
  tone: 'plain',
  alignment: 'top',
  ...heading,
  column1: { content },
})

export const twoColumns = (heading: SectionHeading, left: Item[], right: Item[]) => ({
  blockType: 'twoColumns',
  tone: 'plain',
  alignment: 'top',
  ...heading,
  column1: { content: left },
  column2: { content: right },
})

export const action = (
  label: string,
  link: Link,
  appearance: 'primary' | 'secondary' = 'primary',
) => ({
  label,
  appearance,
  link: { ...link, newTab: false },
})

export const navLink = (label: string, link: Link) => ({ label, link: { ...link, newTab: false } })

type CardButton = { label: string; link: Link }

/** Pricing table: live service prices plus editor cards (title, price text, text, points, button). */
export const pricingTable = (
  entries: [string, string, string, string[], CardButton][] = [],
): Item => ({
  type: 'pricing',
  pricingServices: [],
  pricingCards: entries.map(([title, price, body, features, button]) => ({
    title,
    price,
    text: body,
    features: features.map((text) => ({ text })),
    button: { label: button.label, link: { ...button.link, newTab: false } },
  })),
})

type ComparisonCell = string | true | false

/** Comparison table: column labels (a leading "*" marks the recommended one), rows of cells. */
export const comparison = (columns: string[], rows: [string, ComparisonCell[]][]): Item => ({
  type: 'comparison',
  tableColumns: columns.map((label) => ({
    label: label.replace(/^\*/, ''),
    highlight: label.startsWith('*'),
  })),
  tableRows: rows.map(([label, cells]) => ({
    label,
    cells: cells.map((cell) =>
      cell === true
        ? { value: 'yes' }
        : cell === false
          ? { value: 'no' }
          : { value: 'text', text: cell },
    ),
  })),
})

/** "Package and price" for one service; its prices come live from that service's Ordering tab. */
export const offer = (
  serviceId: number,
  layout: 'extras' | 'package' | 'compact' = 'extras',
): Item => ({
  type: 'offer',
  offerService: serviceId,
  offerLayout: layout,
})
