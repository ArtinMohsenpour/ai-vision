import { setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { PreviewShell, previewMetadata, requirePreviewAdmin } from '@/components/site/preview-shell'
import { ServicePageView } from '@/components/site/service-page'
import type { WebsiteLocale } from '@/lib/pages'
import { loadDraftService } from '@/lib/website/load-draft'

type Props = { params: Promise<{ locale: string; id: string }> }

/**
 * Live preview of a service page for the admin (src/lib/preview.ts): the newest draft, rendered by
 * the same component as the public page. Rendered per request, never cached; 404 for everyone else.
 */
export const dynamic = 'force-dynamic'

export const metadata = previewMetadata

export default async function ServicePreview({ params }: Props) {
  const { locale: rawLocale, id } = await params
  const locale = rawLocale as WebsiteLocale
  setRequestLocale(locale)
  const admin = await requirePreviewAdmin()
  if (!/^\d{1,10}$/.test(id)) notFound()
  const service = await loadDraftService(Number(id), locale, admin)
  if (!service) notFound()
  return (
    <PreviewShell locale={locale}>
      <ServicePageView service={service} locale={locale} />
    </PreviewShell>
  )
}
