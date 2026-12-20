import type { MetadataRoute } from 'next'

import { isIndexingOn, robotsFor } from '@/lib/website/indexing'
import { siteOrigin } from '@/lib/website/metadata'

// Read SITE_INDEXING per request: production sets it at runtime, not at build time.
export const dynamic = 'force-dynamic'

export default function robots(): MetadataRoute.Robots {
  return robotsFor(isIndexingOn(), siteOrigin())
}
