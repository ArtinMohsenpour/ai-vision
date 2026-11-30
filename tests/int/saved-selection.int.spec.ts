import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearSelection,
  readSavedAnswers,
  readSavedPlan,
  readSelection,
  saveAnswers,
  saveSelection,
} from '@/lib/shop/saved-selection'

describe('order selection saved in the browser', () => {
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

  it('restores the saved extras for the same service only', () => {
    saveSelection('websites', ['cms', 'chat'])
    expect(readSelection('websites', ['cms', 'chat', 'seo'])).toEqual(['cms', 'chat'])
    expect(readSelection('apps', ['cms', 'chat'])).toEqual([])
  })

  it('drops extras the owner removed since and ignores tampered values', () => {
    saveSelection('websites', ['cms', 'chat'])
    expect(readSelection('websites', ['cms'])).toEqual(['cms'])
    window.localStorage.setItem(
      'rheino-order:websites',
      '{"v":1,"extras":"<script>,cms","savedAt":' + Date.now() + '}',
    )
    expect(readSelection('websites', ['cms'])).toEqual(['cms'])
    window.localStorage.setItem('rheino-order:websites', 'not json')
    expect(readSelection('websites', ['cms'])).toEqual([])
  })

  it('remembers the maintenance plan and ignores unknown ones', () => {
    saveSelection('websites', ['cms'], Date.now(), 'plus')
    expect(readSavedPlan('websites')).toBe('plus')
    expect(readSavedPlan('apps')).toBe('none')
    window.localStorage.setItem(
      'rheino-order:websites',
      '{"v":1,"extras":"cms","maintenance":"gold","savedAt":' + Date.now() + '}',
    )
    expect(readSavedPlan('websites')).toBe('none')
  })

  it('remembers the answers for the same service only', () => {
    saveSelection('websites', [], Date.now(), 'none', { design: 'custom', hosting: 'self' })
    expect(readSavedAnswers('websites')).toEqual({ design: 'custom', hosting: 'self' })
    expect(readSavedAnswers('apps')).toEqual({})
    window.localStorage.setItem(
      'rheino-order:websites',
      '{"v":1,"extras":"","answers":"design:<b>,ok:yes","savedAt":' + Date.now() + '}',
    )
    expect(readSavedAnswers('websites')).toEqual({ ok: 'yes' })
  })

  it('the quote page saves answers without dropping the saved extras and plan', () => {
    saveSelection('websites', ['cms'], Date.now(), 'plus', { design: 'simple' })
    saveAnswers('websites', { design: 'custom', hosting: 'self' })
    expect(readSavedAnswers('websites')).toEqual({ design: 'custom', hosting: 'self' })
    expect(readSelection('websites', ['cms'])).toEqual(['cms'])
    expect(readSavedPlan('websites')).toBe('plus')
    saveAnswers('apps', { design: 'custom' })
    expect(readSavedAnswers('apps')).toEqual({ design: 'custom' })
    expect(readSelection('apps', ['cms'])).toEqual([])
  })

  it('forgets saved answers after 30 days', () => {
    const old = Date.now() - 31 * 24 * 60 * 60 * 1000
    saveSelection('websites', [], old, 'none', { design: 'custom' })
    expect(readSavedAnswers('websites')).toEqual({})
  })

  it('forgets selections older than 30 days', () => {
    const old = Date.now() - 31 * 24 * 60 * 60 * 1000
    saveSelection('websites', ['cms'], old)
    expect(readSelection('websites', ['cms'])).toEqual([])
    expect(window.localStorage.getItem('rheino-order:websites')).toBeNull()
  })

  it('clears a selection after payment', () => {
    saveSelection('websites', ['cms'])
    clearSelection('websites')
    expect(readSelection('websites', ['cms'])).toEqual([])
  })
})
