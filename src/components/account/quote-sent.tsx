'use client'

import { useEffect } from 'react'

import { clearQuoteDraft } from '@/lib/shop/quote-draft'
import { trackQuoteSent } from '@/lib/statistics/track'

/** After a request was sent, the text saved in this browser has done its job. */
export function QuoteSent({ serviceSlug }: { serviceSlug?: string | null }) {
  useEffect(() => trackQuoteSent(), [])
  useEffect(() => {
    if (serviceSlug) clearQuoteDraft(serviceSlug)
  }, [serviceSlug])
  return null
}
