/**
 * Publishes the new About page (scripts/seed/about.ts) on an existing install.
 * Run with pnpm payload run scripts/seed-about.ts (fresh installs get it from the seed).
 * A page that was customized, unpublished or has a pending draft is left for the editor.
 */
import config from '@payload-config'
import { getPayload } from 'payload'

import { aboutData, originalAbout } from './seed/about'
import { upgradePage } from './seed/upgrade-page'

const payload = await getPayload({ config })
payload.logger.info(
  (await upgradePage(payload, 'about', originalAbout, aboutData))
    ? 'Published the new About page in German and English.'
    : 'Skipped the About page because it differs from the original publication.',
)
process.exit(0)
