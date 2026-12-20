// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({ getPayload: async () => ({}) }))

import { guidePassages } from '@/lib/chat/knowledge'
import { localizedPath } from '@/i18n/routing'
import { guidePath } from '@/lib/website/guides'
import type { Guide } from '@/payload-types'

const lexical = (text: string) => ({
  root: {
    type: 'root',
    version: 1,
    direction: 'ltr',
    format: '',
    indent: 0,
    children: [
      {
        type: 'paragraph',
        version: 1,
        direction: 'ltr',
        format: '',
        indent: 0,
        textFormat: 0,
        textStyle: '',
        children: [
          { type: 'text', version: 1, text, format: 0, mode: 'normal', style: '', detail: 0 },
        ],
      },
    ],
  },
})

const guide = {
  id: 1,
  slug: 'fake-guide',
  title: 'Fake Guide',
  summary: 'A fake summary sentence.',
  body: lexical('The body has a distinctive sentence.'),
  faq: [{ id: 'a', question: 'Is it fake?', answer: lexical('Yes, the answer is fake.') }],
} as unknown as Guide

describe('guidePassages', () => {
  it('turns a guide into one passage with its summary, body and FAQ', () => {
    const passages = guidePassages([guide], 'de')
    expect(passages).toHaveLength(1)
    const [passage] = passages
    expect(passage.title).toBe('Fake Guide')
    expect(passage.href).toBe(localizedPath('de', guidePath('fake-guide')))
    expect(passage.body).toContain('A fake summary sentence.')
    expect(passage.body).toContain('The body has a distinctive sentence.')
    expect(passage.body).toContain('Is it fake?')
    expect(passage.body).toContain('Yes, the answer is fake.')
  })

  it('links English guides under /en', () => {
    expect(guidePassages([guide], 'en')[0].href).toBe(localizedPath('en', guidePath('fake-guide')))
  })
})
