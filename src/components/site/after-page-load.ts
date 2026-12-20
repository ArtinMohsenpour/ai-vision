type NetworkInformation = { saveData?: boolean; effectiveType?: string }

/**
 * Runs `start` once the page has loaded and the browser is idle, so decorative video never
 * competes with the page's own scripts and images. Returns a function that cancels it.
 */
export function afterPageLoad(start: () => void): () => void {
  let idle: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const schedule = () => {
    // Safari has no requestIdleCallback.
    if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(start, { timeout: 2000 })
    else timer = setTimeout(start, 300)
  }
  if (document.readyState === 'complete') schedule()
  else window.addEventListener('load', schedule, { once: true })
  return () => {
    window.removeEventListener('load', schedule)
    if (idle !== undefined) cancelIdleCallback(idle)
    clearTimeout(timer)
  }
}

/** Data Saver is on or the connection is 2G: skip decorative video (Chromium reports this). */
export function prefersLessData() {
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection
  return Boolean(
    connection?.saveData || connection?.effectiveType === '2g' || connection?.effectiveType === 'slow-2g',
  )
}
