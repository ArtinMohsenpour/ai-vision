import type { LivePreviewConfig } from 'payload'

import { localizedPath } from '@/i18n/routing'
import type { WebsiteLocale } from '@/lib/pages'

/**
 * Live preview in the admin (docs/superpowers/plans/2026-12-20-live-preview.md): Home, the service
 * pages and the product pages show the real page beside the form. Drafts autosave a moment after
 * the last change, and the preview route re-renders from the saved draft (`RefreshRouteOnSave`), so the
 * preview follows a few seconds behind typing. Only an admin can open a preview route.
 */

/** Autosave interval of documents with a live preview. Payload overwrites the last autosave, so
 * this adds no version per save; "Save draft" and "Publish" still add one. */
export const PREVIEW_AUTOSAVE = { interval: 2000, showSaveDraftButton: true } as const

export const PREVIEW_BREAKPOINTS: NonNullable<LivePreviewConfig['breakpoints']> = [
  { name: 'phone', label: 'Phone', width: 390, height: 844 },
  { name: 'tablet', label: 'Tablet', width: 768, height: 1024 },
  { name: 'desktop', label: 'Desktop', width: 1440, height: 900 },
]

const previewLocale = (code: string | undefined): WebsiteLocale => (code === 'en' ? 'en' : 'de')

/** /preview/home (German) and /en/preview/home (English). */
export const homePreviewPath = (locale: WebsiteLocale) => localizedPath(locale, '/preview/home')

/**
 * /preview/services/<id> and /en/preview/services/<id>. By id, not slug: a draft's slug may be
 * new, unpublished or about to change, and the id stays the same while editing.
 */
export const servicePreviewPath = (id: number | string, locale: WebsiteLocale) =>
  localizedPath(locale, `/preview/services/${id}`)

/** /preview/products/<id> and /en/preview/products/<id>, by id like service pages. */
export const productPreviewPath = (id: number | string, locale: WebsiteLocale) =>
  localizedPath(locale, `/preview/products/${id}`)

export const homeLivePreview: LivePreviewConfig = {
  breakpoints: PREVIEW_BREAKPOINTS,
  url: ({ locale }) => homePreviewPath(previewLocale(locale?.code)),
}

export const serviceLivePreview: LivePreviewConfig = {
  breakpoints: PREVIEW_BREAKPOINTS,
  // A new service has no id until its first save, so it has no preview yet.
  url: ({ data, locale }) =>
    data?.id ? servicePreviewPath(data.id as number, previewLocale(locale?.code)) : null,
}

export const productLivePreview: LivePreviewConfig = {
  breakpoints: PREVIEW_BREAKPOINTS,
  url: ({ data, locale }) =>
    data?.id ? productPreviewPath(data.id as number, previewLocale(locale?.code)) : null,
}
