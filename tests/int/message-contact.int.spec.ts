import { afterEach, describe, expect, it, vi } from 'vitest'

import { telegramUsername } from '@/lib/website/contact'
import { messageContactTexts, toMessageContact } from '@/migrations/data/message-contact-texts'

import { faqData } from '../../scripts/seed/faq'
import { howItWorksData } from '../../scripts/seed/how-it-works'

const strings = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(strings)
      : []

const seeded = (['de', 'en'] as const).flatMap((locale) => strings([faqData(locale), howItWorksData(locale)]))

describe('contact by message', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('the starter content never offers a phone call', () => {
    expect(seeded.filter((text) => /Telefon|(by|video,) phone/.test(text))).toEqual([])
  })

  it('the migrated texts are the ones the starter content uses', () => {
    expect([...messageContactTexts.values()].filter((text) => !seeded.includes(text))).toEqual([])
  })

  it('leaves edited texts alone', () => {
    const edited = { rows: ['Ja – per Video, Telefon oder vor Ort!'] }
    expect(toMessageContact(edited)).toBe(edited)
  })

  it('accepts a Telegram username with or without @ and nothing else', () => {
    for (const [value, expected] of [
      ['rheino_de', 'rheino_de'],
      [' @rheino_de ', 'rheino_de'],
      ['', undefined],
      ['abc', undefined],
      ['rheino/../x', undefined],
    ] as const) {
      vi.stubEnv('CONTACT_TELEGRAM_USERNAME', value)
      expect(telegramUsername()).toBe(expected)
    }
  })
})
