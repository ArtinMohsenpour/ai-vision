/**
 * Publishes the new "How we work" page (scripts/seed/how-it-works.ts) on an existing install.
 * Run with pnpm payload run scripts/seed-how-it-works.ts (fresh installs get it from the seed).
 * A page that was customized, unpublished or has a pending draft is left for the editor.
 */
import config from '@payload-config'
import { getPayload } from 'payload'

import { howItWorksData, originalHowItWorks } from './seed/how-it-works'
import { upgradePage } from './seed/upgrade-page'

const payload = await getPayload({ config })
payload.logger.info(
  (await upgradePage(payload, 'how-it-works', originalHowItWorks, howItWorksData))
    ? 'Published the new "How we work" page in German and English.'
    : 'Skipped the "How we work" page because it differs from the original publication.',
)
process.exit(0)
