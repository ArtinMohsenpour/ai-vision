import { beforeEach, describe, expect, it, vi } from 'vitest'

import { clearQuoteDraft, readQuoteDraft, saveQuoteDraft } from '@/lib/shop/quote-draft'

const DAY = 86_400_000
const text = 'A website for our bakery with a menu and opening hours.\nIn German and English.'

describe('quote form draft saved in the browser', () => {
  beforeEach(() => {
    // Node 26 exposes its own empty localStorage global; use a fresh in-memory one per test.
    const items = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, String(value)),
      removeItem: (key: string) => void items.delete(key),
      clear: () => items.clear(),
    })
  })

  it('saves and reads back the text for the same service only', () => {
    saveQuoteDraft('websites', text)
    expect(readQuoteDraft('websites')).toBe(text)
    expect(readQuoteDraft('apps')).toBe('')
    expect(window.localStorage.getItem('rheino-quote:websites')).toContain('bakery')
  })

  it('forgets a draft after 7 days', () => {
    const now = Date.now()
    saveQuoteDraft('websites', text, now)
    expect(readQuoteDraft('websites', now + 7 * DAY)).toBe(text)
    expect(readQuoteDraft('websites', now + 7 * DAY + 1)).toBe('')
    expect(window.localStorage.getItem('rheino-quote:websites')).toBeNull()
  })

  it('clears a draft, and an empty text removes it', () => {
    saveQuoteDraft('websites', text)
    clearQuoteDraft('websites')
    expect(readQuoteDraft('websites')).toBe('')
    saveQuoteDraft('websites', text)
    saveQuoteDraft('websites', '')
    expect(window.localStorage.getItem('rheino-quote:websites')).toBeNull()
  })

  it('ignores tampered values', () => {
    window.localStorage.setItem('rheino-quote:websites', 'not json')
    expect(readQuoteDraft('websites')).toBe('')
    window.localStorage.setItem(
      'rheino-quote:websites',
      JSON.stringify({ v: 1, text: 42, savedAt: Date.now() }),
    )
    expect(readQuoteDraft('websites')).toBe('')
  })

  it('works without storage (private mode or blocked)', () => {
    const fail = () => {
      throw new Error('SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: fail, setItem: fail, removeItem: fail, clear: fail })
    expect(() => saveQuoteDraft('websites', text)).not.toThrow()
    expect(readQuoteDraft('websites')).toBe('')
    expect(() => clearQuoteDraft('websites')).not.toThrow()
  })
})
