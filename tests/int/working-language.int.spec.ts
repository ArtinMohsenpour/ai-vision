import { describe, expect, it } from 'vitest'

import {
  toWorkingLanguage,
  workingLanguageAnswers,
  workingLanguageTexts,
} from '@/migrations/data/working-language-texts'

import de from '../../messages/de.json'
import en from '../../messages/en.json'
import { pageData, serviceSeeds } from '../../scripts/seed/content'
import { faqData } from '../../scripts/seed/faq'
import { howItWorksData } from '../../scripts/seed/how-it-works'

const strings = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(strings)
      : []

const seeded = (['de', 'en'] as const).flatMap((locale) => {
  const services = serviceSeeds.map((seed, index) => ({ id: index + 1, slug: seed.slug, ...seed[locale] }))
  return strings([pageData(locale, services), faqData(locale), howItWorksData(locale)])
})

describe('working languages', () => {
  it('the starter content and the interface no longer promise to work in German', () => {
    const promise = /(arbeiten|beraten|das baut).*Deutsch (und|oder) Englisch|(work|builds it).*German (and|or) English/
    expect([...seeded, ...strings([de, en])].filter((text) => promise.test(text))).toEqual([])
  })

  it('the migrated texts are the ones the starter content uses', () => {
    const expected = [...workingLanguageTexts.values(), ...workingLanguageAnswers.flatMap(([, next]) => next)]
    expect(expected.filter((text) => !seeded.includes(text))).toEqual([])
  })

  it('rewrites a whole answer, keeps its bold words and leaves edited answers alone', () => {
    const paragraph = (texts: readonly string[]) => ({
      children: texts.map((text, index) => ({ type: 'text', format: index % 2, text })),
    })
    for (const [old, next] of workingLanguageAnswers) {
      expect(toWorkingLanguage(paragraph(old))).toEqual(paragraph(next))
      const edited = paragraph([...old.slice(0, 2), 'My own words.'])
      expect(toWorkingLanguage(edited)).toBe(edited)
    }
  })
})
