/**
 * Publishes the full FAQ page (scripts/seed/faq.ts) on an existing install.
 * Run with pnpm payload run scripts/seed-faq.ts (fresh installs get it from the seed).
 * A page that was customized, unpublished or has a pending draft is left for the editor.
 */
import config from '@payload-config'
import { getPayload } from 'payload'

import { faqData, originalFaq } from './seed/faq'
import { upgradePage } from './seed/upgrade-page'

const payload = await getPayload({ config })
payload.logger.info(
  (await upgradePage(payload, 'faq', originalFaq, faqData))
    ? 'Published the new FAQ page in German and English.'
    : 'Skipped the FAQ page because it differs from the original publication.',
)
process.exit(0)
