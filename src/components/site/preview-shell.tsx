import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'

import type { User } from '@/payload-types'
import { previewAdmin } from '@/lib/website/load-draft'
import { PreviewRefresh } from './preview-refresh'

/**
 * Preview routes are never indexed and never followed. No own title: a visitor's 404 there looks
 * like any other 404.
 */
export const previewMetadata: Metadata = { robots: { index: false, follow: false } }

/** The admin opening the preview, or 404 for everyone else (no hint that the route exists). */
export async function requirePreviewAdmin(): Promise<User> {
  const admin = await previewAdmin(await headers())
  if (!admin) notFound()
  return admin
}

/** A thin bar that says the page is a draft, above the page as visitors would see it. It stays
 * above the Home hero, which starts behind the navbar. */
export async function PreviewShell({ locale, children }: { locale: string; children: ReactNode }) {
  const t = await getTranslations({ locale, namespace: 'Preview' })
  return (
    <>
      <p
        data-preview-banner=""
        role="status"
        className="relative z-10 -mx-4 border-b border-border bg-chip px-4 py-1.5 text-center text-xs font-semibold tracking-[0.12em] text-primary uppercase sm:-mx-6"
      >
        {t('banner')}
      </p>
      <PreviewRefresh />
      {children}
    </>
  )
}
