import { guidePath, indexable } from '@/lib/website/guides'
import { loadGuides, loadProducts, loadServices, loadShopSettings } from '@/lib/website/load'
import { llmsText } from '@/lib/website/llms'
import { siteOrigin } from '@/lib/website/metadata'

// The loaders are cached and invalidated on publish, so rendering per request stays cheap.
export const dynamic = 'force-dynamic'

export async function GET() {
  const [services, products, settings, guides] = await Promise.all([
    loadServices('de'),
    loadProducts('de'),
    loadShopSettings('de'),
    loadGuides('de'),
  ])
  const body = llmsText({
    origin: siteOrigin(),
    services,
    products,
    settings,
    guides: guides.filter(indexable).map(({ title, summary, slug }) => ({
      title,
      summary,
      // llmsText translates the internal path to the German public URL.
      path: guidePath(slug),
    })),
  })
  return new Response(body, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })
}
