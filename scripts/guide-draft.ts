/**
 * Sends a Markdown draft to a site's draft endpoint, which saves it as an unpublished German guide.
 *
 *   pnpm guide:draft content/drafts/<file>.md [--target <origin>]
 *
 * Reads GUIDE_DRAFT_TOKEN and RHEINO_DRAFT_TARGET from the environment or `.env` (a variable that
 * is already set wins). The target defaults to http://localhost:3000. The token is never printed.
 * The work happens in ./guide-draft/cli.ts, where tests can call it.
 */
import 'dotenv/config'

import { runGuideDraft } from './guide-draft/cli'

process.exitCode = await runGuideDraft(process.argv.slice(2), process.env)
