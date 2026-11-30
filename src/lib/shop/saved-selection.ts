import { answersParam, parseAnswers, parseExtraIds, parseMaintenancePlan } from './pricing'
import type { Answers, MaintenancePlan } from './types'

/**
 * The answers, extras and maintenance plan a visitor picked on an order page, kept in this browser only so
 * a sign-in, sign-up or a later visit does not lose them. Only extra IDs and the plan name are
 * stored (no personal data, no prices), and they are checked against the current offer whenever
 * they are read back.
 */
const PREFIX = 'rheino-order:'
const MAX_AGE = 30 * 24 * 60 * 60 * 1000

type Saved = {
  v: 1
  extras: string
  maintenance?: MaintenancePlan
  /** "question:answer" pairs, as in the URL. */
  answers?: string
  savedAt: number
}

export function saveSelection(
  slug: string,
  extraIds: readonly string[],
  now = Date.now(),
  maintenance: MaintenancePlan = 'none',
  answers: Answers = {},
) {
  try {
    const value: Saved = {
      v: 1,
      extras: extraIds.join(','),
      maintenance,
      answers: answersParam(answers),
      savedAt: now,
    }
    window.localStorage.setItem(PREFIX + slug, JSON.stringify(value))
  } catch {
    // Private mode or blocked storage: the selection still lives in the URL.
  }
}

export function readSelection(slug: string, known: readonly string[], now = Date.now()): string[] {
  try {
    const raw = window.localStorage.getItem(PREFIX + slug)
    if (!raw || raw.length > 4000) return []
    const saved = JSON.parse(raw) as Partial<Saved>
    if (saved?.v !== 1 || typeof saved.savedAt !== 'number' || now - saved.savedAt > MAX_AGE) {
      window.localStorage.removeItem(PREFIX + slug)
      return []
    }
    return parseExtraIds(saved.extras).filter((id) => known.includes(id))
  } catch {
    return []
  }
}

/** The saved selection when it is valid and recent, otherwise null. */
function readSaved(slug: string, now: number): Partial<Saved> | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + slug)
    if (!raw || raw.length > 4000) return null
    const saved = JSON.parse(raw) as Partial<Saved>
    if (saved?.v !== 1 || typeof saved.savedAt !== 'number' || now - saved.savedAt > MAX_AGE)
      return null
    return saved
  } catch {
    return null
  }
}

/** The maintenance plan saved with the selection ("none" when missing, stale or unknown). */
export function readSavedPlan(slug: string, now = Date.now()): MaintenancePlan {
  return parseMaintenancePlan(readSaved(slug, now)?.maintenance)
}

/** The answers saved with the selection ({} when missing or stale); checked against the offer by the page. */
export function readSavedAnswers(slug: string, now = Date.now()): Answers {
  return parseAnswers(readSaved(slug, now)?.answers)
}

/** Saves new answers and keeps the saved extras and plan (the quote page asks only the questions). */
export function saveAnswers(slug: string, answers: Answers, now = Date.now()) {
  const saved = readSaved(slug, now)
  saveSelection(
    slug,
    parseExtraIds(saved?.extras),
    now,
    parseMaintenancePlan(saved?.maintenance),
    answers,
  )
}

export function clearSelection(slug: string) {
  try {
    window.localStorage.removeItem(PREFIX + slug)
  } catch {
    // Nothing to clear.
  }
}
