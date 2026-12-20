'use client'

import { RefreshRouteOnSave } from '@payloadcms/live-preview-react'
import { useRouter } from 'next/navigation'
import { useCallback, useSyncExternalStore } from 'react'

const subscribe = () => () => {}

/**
 * Inside the admin's Live Preview iframe: re-renders the page from the saved draft whenever the
 * form saves (autosave, Save draft, Publish). The admin and the website share one origin, which
 * Payload checks on every message.
 */
export function PreviewRefresh() {
  const router = useRouter()
  const refresh = useCallback(() => router.refresh(), [router])
  const origin = useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => null,
  )
  return origin ? <RefreshRouteOnSave refresh={refresh} serverURL={origin} /> : null
}
