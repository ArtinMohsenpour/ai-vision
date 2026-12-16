import { describe, expect, it } from 'vitest'

import { localizedPath } from '@/i18n/routing'
import { servicePath } from '@/lib/pages'
import { formatEuros } from '@/lib/shop/money'
import { llmsText } from '@/lib/website/llms'
import type { Service } from '@/payload-types'

const origin = 'https://example.test'
const settings = { vatRate: 0 as const, priceNote: 'Note', orderingEnabled: true }
const orderable = {
  id: 1,
  slug: 'fake-site',
  title: 'Fake Site',
  summary: 'A fake website service.',
  sortOrder: 1,
  ordering: {
    mode: 'order',
    baseName: 'Basic',
    basePrice: 120050,
    baseDays: 3,
    depositPercent: 20,
  },
} as unknown as Service
const quoteOnly = {
  ...orderable,
  id: 2,
  slug: 'fake-ai',
  title: 'Fake AI',
  summary: 'A fake AI service.',
  ordering: { mode: 'quote' },
} as unknown as Service
const url = (path: string) => origin + localizedPath('de', path)

describe('llmsText', () => {
  const text = llmsText({ origin, services: [orderable, quoteOnly], settings, guides: [] })

  it('starts with the name and a German summary', () => {
    expect(text.startsWith('# Rheino\n\n> ')).toBe(true)
    const summary = text.split('\n')[2]
    expect(summary).toContain('Köln')
    expect(summary).toContain('§14 BGB')
  })

  it('lists services with absolute German URLs and a starting price', () => {
    expect(text).toContain('## Leistungen\n')
    expect(text).toContain(
      `- [Fake Site](${url(servicePath('fake-site'))}): A fake website service. Ab ${formatEuros(120050, 'de')}.`,
    )
  })

  it('leaves out the price for a quote-only service', () => {
    expect(text).toContain(`- [Fake AI](${url(servicePath('fake-ai'))}): A fake AI service.\n`)
    expect(text).not.toMatch(/Fake AI.*Ab /)
  })

  it('has no Ratgeber section without guides and never links /en/', () => {
    expect(text).not.toContain('## Ratgeber')
    expect(text).not.toContain('/en/')
  })

  it('skips a guide without a title and never fails on empty fields', () => {
    const text = llmsText({
      origin,
      services: [],
      settings,
      guides: [
        { title: null, summary: null, path: '/guides/untitled' },
        { title: 'Fake Guide', summary: null, path: '/guides/fake' },
      ],
    })
    expect(text).not.toContain(url('/guides/untitled'))
    expect(text).toContain(`- [Fake Guide](${url('/guides/fake')})\n`)
  })

  it('lists guides when given', () => {
    const withGuides = llmsText({
      origin,
      services: [],
      settings,
      guides: [{ title: 'Fake Guide', summary: 'A fake guide.', path: '/guides/fake' }],
    })
    expect(withGuides).toContain(
      `## Ratgeber\n\n- [Fake Guide](${url('/guides/fake')}): A fake guide.`,
    )
    expect(withGuides).not.toContain('## Leistungen')
    expect(withGuides).not.toContain('/en/')
  })
})
