import { describe, expect, it } from 'vitest'

import { chatOnlyTexts, toChatOnly } from '@/migrations/data/chat-only-texts'

import { footerData, navbarData, pageData, serviceData, serviceSeeds } from '../../scripts/seed/content'

const phoneOffer =
  /ki-telefon|telefonassistent|phone (and|or) chat|phone assistant|voice assistant|sprachassistent|telefonie|telephony|nimmt anrufe|answers calls|rückrufwünsche|callback/i

const strings = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(strings)
      : []

describe('chat assistant without phone or voice', () => {
  it.each(['de', 'en'] as const)('the %s starter content never offers a phone assistant', (locale) => {
    const services = serviceSeeds.map((seed, index) => ({ id: index + 1, slug: seed.slug, ...seed[locale] }))
    const content = [
      ...serviceSeeds.map((seed) => serviceData(seed, locale, 1)),
      pageData(locale, services),
      navbarData(locale, services),
      footerData(locale, services),
    ]
    expect(strings(content).filter((text) => phoneOffer.test(text))).toEqual([])
  })

  it('the migrated texts are the ones the starter content uses', () => {
    const seeded = new Set(
      (['de', 'en'] as const).flatMap((locale) => {
        const services = serviceSeeds.map((seed, index) => ({ id: index + 1, slug: seed.slug, ...seed[locale] }))
        return strings([...serviceSeeds.map((seed) => serviceData(seed, locale, 1)), pageData(locale, services)])
      }),
    )
    expect([...chatOnlyTexts.values()].filter((text) => !seeded.has(text))).toEqual([])
  })

  it('keeps edited texts and untouched values, and swaps the headset icon with its text', () => {
    const edited = { sections: [{ title: 'Weniger Telefon, mehr Zeit für Sie', icon: 'support' }] }
    expect(toChatOnly(edited)).toBe(edited)
    const [example] = [...chatOnlyTexts].filter(([text]) => text.startsWith('An AI phone assistant'))
    expect(toChatOnly({ solution: example[0], icon: 'support', service: 1 })).toEqual({
      solution: example[1],
      icon: 'chatbot',
      service: 1,
    })
  })
})
