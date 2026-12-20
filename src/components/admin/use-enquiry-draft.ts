'use client'

import { useConfig } from '@payloadcms/ui'
import { useCallback, useEffect, useState } from 'react'

import { STALLED_AFTER_MS, type EnquiryCollection } from '@/lib/enquiry-assistant/types'
import type { EnquiryDraft } from '@/payload-types'

export type DraftState = 'loading' | 'none' | 'pending' | 'stalled' | 'ready' | 'failed' | 'capped'

const POLL_MS = 5000

type Loaded = { key: string; draft?: EnquiryDraft; checkedAt: number }

function stateOf(loaded: Loaded | undefined): DraftState {
  if (!loaded) return 'loading'
  const { draft } = loaded
  if (!draft) return 'none'
  if (draft.status === 'pending')
    return loaded.checkedAt - new Date(draft.updatedAt).getTime() > STALLED_AFTER_MS
      ? 'stalled'
      : 'pending'
  return draft.status
}

/**
 * The AI draft of one enquiry, read through the admin's REST API. While a draft is being written
 * it checks again every few seconds, so a draft shows up without reloading the page.
 */
export function useEnquiryDraft(collection: EnquiryCollection, id: number | string | undefined) {
  const { config } = useConfig()
  const api = config.routes.api
  const [loaded, setLoaded] = useState<Loaded>()
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const enquiryKey = `${collection}:${id}`
  const key = `${enquiryKey}:${version}`

  useEffect(() => {
    if (!id) return
    let live = true
    const query = new URLSearchParams({
      'where[enquiryCollection][equals]': collection,
      'where[enquiryId][equals]': String(id),
      limit: '1',
      depth: '0',
    })
    fetch(`${api}/enquiry-drafts?${query}`, { credentials: 'same-origin' })
      .then((response) => (response.ok ? (response.json() as Promise<{ docs: EnquiryDraft[] }>) : null))
      .then((body) => {
        if (live) setLoaded({ key, draft: body?.docs[0], checkedAt: Date.now() })
      })
      .catch(() => {
        if (live) setLoaded({ key, checkedAt: Date.now() })
      })
    return () => {
      live = false
    }
  }, [api, collection, id, key])

  // Keeps showing the last answer for this enquiry while a newer one loads.
  const current = loaded?.key.startsWith(`${enquiryKey}:`) ? loaded : undefined
  const state = stateOf(current)

  useEffect(() => {
    if (state !== 'pending') return
    const timer = window.setTimeout(() => setVersion((value) => value + 1), POLL_MS)
    return () => window.clearTimeout(timer)
  }, [state, loaded])

  const retry = useCallback(async () => {
    if (!id) return
    setBusy(true)
    setError(undefined)
    try {
      const response = await fetch(`${api}/enquiry-drafts/retry/${collection}/${id}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        setError(body.error || 'Could not ask for a new draft.')
      }
    } catch {
      setError('Could not ask for a new draft.')
    } finally {
      setBusy(false)
      setVersion((value) => value + 1)
    }
  }, [api, collection, id])

  return { draft: current?.draft, state, error, busy, retry }
}
