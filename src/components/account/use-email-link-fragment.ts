'use client'

import { useSyncExternalStore } from 'react'

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

/** The fragment is available only in the browser. Null means hydration is still pending. */
export function useEmailLinkFragment() {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => null,
  )
}
