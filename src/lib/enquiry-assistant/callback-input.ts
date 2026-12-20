import { z } from 'zod'

import { DRAFT_MAX, draftUrgencies, enquiryCollections, SUMMARY_MAX } from './types'

const base = {
  collection: z.enum(enquiryCollections),
  id: z.number().int().positive().max(2_147_483_647),
  requestId: z.uuid(),
}

/** The body n8n posts to /api/enquiry-drafts/callback. Strict: any other key rejects it. */
export const draftCallbackInput = z.discriminatedUnion('status', [
  z.strictObject({
    ...base,
    status: z.literal('ready'),
    category: z.string().trim().max(80),
    urgency: z.enum(draftUrgencies),
    summary: z.string().trim().min(1).max(SUMMARY_MAX),
    draft: z.string().trim().min(1).max(DRAFT_MAX),
  }),
  z.strictObject({ ...base, status: z.literal('failed') }),
])

export type DraftCallbackInput = z.infer<typeof draftCallbackInput>
