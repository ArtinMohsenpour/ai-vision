import { describe, expect, it } from 'vitest'

import { quotePageData } from '@/lib/shop/quote-page'
import type { Service } from '@/payload-types'

type Ordering = NonNullable<Service['ordering']>

const service = (ordering: Ordering | undefined) =>
  ({ id: 1, slug: 'websites', title: 'Websites', summary: '', sortOrder: 1, ordering }) as Service

const questions: Ordering['questions'] = [
  {
    id: 'design',
    question: 'Design',
    help: 'How should it look?',
    answers: [
      { id: 'simple', label: 'Simple design' },
      { id: 'custom', label: 'Custom design', description: 'From scratch.', price: 90000, days: 5 },
    ],
  },
  {
    id: 'hosting',
    question: 'Hosting',
    answers: [{ id: 'yearly', label: 'Yearly', recurringPrice: 15000, interval: 'year' }],
  },
  { id: 'old', question: 'Old question', active: false, answers: [{ id: 'a', label: 'A' }] },
]

const orderable: Ordering = {
  mode: 'order',
  baseName: 'Simple website',
  basePrice: 20000,
  baseDays: 7,
  questions,
}

describe('quote page data', () => {
  it('asks the active questions without prices, days or recurring prices', () => {
    const data = quotePageData(service(orderable), { orderingEnabled: true })
    expect(data).toEqual({
      slug: 'websites',
      title: 'Websites',
      canOrder: true,
      questions: [
        {
          id: 'design',
          question: 'Design',
          help: 'How should it look?',
          answers: [
            { id: 'simple', label: 'Simple design', description: '', price: 0, days: 0, recurring: null },
            {
              id: 'custom',
              label: 'Custom design',
              description: 'From scratch.',
              price: 0,
              days: 0,
              recurring: null,
            },
          ],
        },
        {
          id: 'hosting',
          question: 'Hosting',
          help: '',
          answers: [{ id: 'yearly', label: 'Yearly', description: '', price: 0, days: 0, recurring: null }],
        },
      ],
    })
  })

  it('offers the order page only while the service can be ordered online', () => {
    expect(quotePageData(service(orderable), { orderingEnabled: false })?.canOrder).toBe(false)
    const quote = quotePageData(service({ mode: 'quote', questions }), { orderingEnabled: true })
    expect(quote?.canOrder).toBe(false)
    expect(quote?.questions.map((question) => question.id)).toEqual(['design', 'hosting'])
  })

  it('has no quote page for services that sell nothing', () => {
    expect(quotePageData(service({ mode: 'off' }), { orderingEnabled: true })).toBeNull()
    expect(quotePageData(service(undefined), { orderingEnabled: true })).toBeNull()
    expect(
      quotePageData(service({ ...orderable, basePrice: null }), { orderingEnabled: true }),
    ).toBeNull()
  })
})
