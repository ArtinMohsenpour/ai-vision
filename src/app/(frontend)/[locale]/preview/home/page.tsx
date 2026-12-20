import { getTranslations, setRequestLocale } from 'next-intl/server'

import { PreviewShell, previewMetadata, requirePreviewAdmin } from '@/components/site/preview-shell'
import { WebsitePageContent, type PageProps } from '@/components/site/website-page'
import type { WebsiteLocale } from '@/lib/pages'
import { loadDraftPage } from '@/lib/website/load-draft'
import type { WebsitePage } from '@/lib/website/load'

/**
 * Live preview of Home for the admin (src/lib/preview.ts): the newest draft, rendered by the same
 * component as the public page. Rendered per request, never cached; 404 for everyone else.
 */
export const dynamic = 'force-dynamic'

export const metadata = previewMetadata

export default async function HomePreview({ params }: PageProps) {
  const locale = (await params).locale as WebsiteLocale
  setRequestLocale(locale)
  const admin = await requirePreviewAdmin()
  const draft = await loadDraftPage('home', locale, admin)
  // Never saved yet: the public page's placeholder.
  const t = await getTranslations({ locale, namespace: 'Home' })
  const isFallback = !draft._status
  const page: WebsitePage = isFallback
    ? ({ ...draft, eyebrow: t('eyebrow'), title: t('title'), subtitle: t('body') } as WebsitePage)
    : draft
  return (
    <PreviewShell locale={locale}>
      <WebsitePageContent slug="home" locale={locale} page={page} isFallback={isFallback} />
    </PreviewShell>
  )
}
