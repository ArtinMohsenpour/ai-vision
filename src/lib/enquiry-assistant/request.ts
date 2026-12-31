import { randomUUID } from 'node:crypto'
import type { Payload } from 'payload'

import { takeRateLimit } from '@/lib/customer-auth/rate-limit'
import { deferAfterCommit } from '@/lib/shop/defer'
import { switchedOn } from '@/lib/switches'
import type { EnquiryDraft } from '@/payload-types'
import { enquiryAssistantConfig } from './config'
import { buildDraftRequest } from './request-body'
import { findEnquiryDraft } from './rows'
import type { EnquiryCollection } from './types'

export type DraftRequestResult = 'off' | 'sent' | 'capped' | 'failed'

/** How long n8n gets to accept a request. Tests lower it. */
export const webhookTimeout = { ms: 5000 }

const RATE_LIMIT_KEY = 'enquiry-draft'
const DAY_SECONDS = 86_400

type RowData = Pick<EnquiryDraft, 'status' | 'requestId'> &
  Partial<Pick<EnquiryDraft, 'failure' | 'category' | 'urgency' | 'summary' | 'draft'>>

/** Starts a fresh request for the enquiry's draft row, creating the row on first use. */
async function resetRow(payload: Payload, collection: EnquiryCollection, id: number, data: RowData) {
  const cleared = { failure: null, category: null, urgency: null, summary: null, draft: null, ...data }
  const existing = await findEnquiryDraft(payload, collection, id)
  if (existing) {
    await payload.update({ collection: 'enquiry-drafts', id: existing.id, data: cleared, overrideAccess: true })
    return
  }
  try {
    await payload.create({
      collection: 'enquiry-drafts',
      data: { enquiryCollection: collection, enquiryId: id, ...cleared },
      overrideAccess: true,
    })
  } catch (error) {
    // Two requests at once: the unique index let the other one create the row, so reset it.
    const row = await findEnquiryDraft(payload, collection, id)
    if (!row) throw error
    await payload.update({ collection: 'enquiry-drafts', id: row.id, data: cleared, overrideAccess: true })
  }
}

/**
 * Asks n8n for a reply draft for one saved enquiry. Never throws and never touches the enquiry:
 * every failure ends as a status on the draft row (or a log line), so the enquiry itself is listed
 * and answered as before whatever n8n does. Each call counts against the shared daily cap.
 */
export async function requestEnquiryDraft(
  payload: Payload,
  collection: EnquiryCollection,
  id: number,
): Promise<DraftRequestResult> {
  const config = enquiryAssistantConfig(payload.logger)
  if (!config) return 'off'
  const requestId = randomUUID()
  try {
    if (!(await switchedOn(payload, 'aiDrafts'))) return 'off'
    const doc = await payload.findByID({
      collection,
      id,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
    })
    if (!doc) return 'failed'
    if (!(await takeRateLimit(payload, RATE_LIMIT_KEY, config.dailyLimit, DAY_SECONDS))) {
      await resetRow(payload, collection, id, { status: 'capped', requestId })
      return 'capped'
    }
    await resetRow(payload, collection, id, { status: 'pending', requestId })
    const response = await fetch(config.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Rheino-Secret': config.webhookSecret },
      body: JSON.stringify(buildDraftRequest(doc, collection, requestId)),
      signal: AbortSignal.timeout(webhookTimeout.ms),
      redirect: 'error',
    })
    if (!response.ok) throw new Error(`n8n answered ${response.status}`)
    return 'sent'
  } catch (error) {
    payload.logger.warn(
      `Enquiry assistant: no draft request for ${collection} ${id} (${error instanceof Error ? error.message : 'unknown error'})`,
    )
    await markUnreachable(payload, collection, id, requestId)
    return 'failed'
  }
}

/** Marks this request failed, unless a newer request or n8n's answer has replaced it meanwhile. */
async function markUnreachable(
  payload: Payload,
  collection: EnquiryCollection,
  id: number,
  requestId: string,
) {
  try {
    await payload.update({
      collection: 'enquiry-drafts',
      where: {
        and: [
          { enquiryCollection: { equals: collection } },
          { enquiryId: { equals: id } },
          { requestId: { equals: requestId } },
          { status: { equals: 'pending' } },
        ],
      },
      data: { status: 'failed', failure: 'unreachable' },
      overrideAccess: true,
    })
  } catch {
    payload.logger.warn(`Enquiry assistant: could not record the failed request for ${collection} ${id}`)
  }
}

/** Requests a draft after the current response (and transaction) are done. */
export function deferEnquiryDraft(
  payload: Payload,
  collection: EnquiryCollection,
  id: number,
): Promise<void> {
  if (!enquiryAssistantConfig(payload.logger)) return Promise.resolve()
  return deferAfterCommit(async () => {
    await requestEnquiryDraft(payload, collection, id)
  }, payload.logger)
}
