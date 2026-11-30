import type { ContentItem } from '@/payload-types'

import type { ContentSection, WebsitePage } from './load'

export type FaqEntry = NonNullable<NonNullable<ContentItem>[number]['faq']>[number]

/** The id of a page section, the target of in-page links such as the FAQ topic list. */
export const sectionId = (index: number) => `section-${index + 1}`

const sectionFaq = (section: ContentSection) =>
  [
    section.column1,
    'column2' in section ? section.column2 : null,
    'column3' in section ? section.column3 : null,
  ].flatMap(
    (column) =>
      column?.content?.flatMap((item) => (item.type === 'faq' ? (item.faq ?? []) : [])) ?? [],
  )

const transliteration: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }

/** A readable URL fragment from a question, e.g. "Was kostet eine Website?" → was-kostet-eine-website. */
function slug(text: string) {
  const value = text
    .toLowerCase()
    .replace(/[äöüß]/g, (letter) => transliteration[letter])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 64)
    .replace(/^-+|-+$/g, '')
  return value || 'question'
}

/**
 * Every FAQ item on a page in reading order, each with an anchor made from its question, so a
 * link like /faq#was-kostet-eine-website opens that answer. Repeated questions get -2, -3, ….
 */
export function faqEntries(sections: WebsitePage['sections']) {
  const used = new Map<string, number>()
  return (sections ?? []).flatMap(sectionFaq).map((entry) => {
    const base = slug(entry.question)
    const count = (used.get(base) ?? 0) + 1
    used.set(base, count)
    return { entry, anchor: count === 1 ? base : `${base}-${count}` }
  })
}

/**
 * Sections that hold FAQ items, for the topic list at the top of the FAQ page. Each is named by
 * its short eyebrow ("Ablauf"), or by its title when it has none.
 */
export function faqTopics(sections: WebsitePage['sections']) {
  return (sections ?? []).flatMap((section, index) => {
    const label = section.eyebrow?.trim() || section.title?.trim()
    return label && sectionFaq(section).length ? [{ id: sectionId(index), label }] : []
  })
}
