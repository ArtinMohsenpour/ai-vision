import type { Endpoint, PayloadRequest } from 'payload'

import { isAdmin } from '@/access'
import { sameOriginRequest } from '@/lib/customer-auth/request'
import { draftCallbackInput } from '@/lib/enquiry-assistant/callback-input'
import { enquiryAssistantConfig } from '@/lib/enquiry-assistant/config'
import { requestEnquiryDraft } from '@/lib/enquiry-assistant/request'
import { findEnquiryDraft } from '@/lib/enquiry-assistant/rows'
import { enquiryCollections, extraCategories, type EnquiryCollection } from '@/lib/enquiry-assistant/types'
import { bearerMatches, readBody } from '@/lib/http/bearer'

const MAX_BODY_BYTES = 32_000

const reply = (status: number, body: Record<string, unknown>, headers?: Record<string, string>) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

/** The model's category if it names a published service or an extra category, else `other`. */
async function knownCategory(req: PayloadRequest, category: string): Promise<string> {
  if ((extraCategories as readonly string[]).includes(category)) return category
  const { totalDocs } = await req.payload.count({
    collection: 'services',
    where: { and: [{ slug: { equals: category } }, { _status: { equals: 'published' } }] },
    overrideAccess: true,
    req,
  })
  return totalDocs ? category : 'other'
}

/*
 * POST /api/enquiry-drafts/callback: n8n's only way in. A leaked callback secret can fill in the
 * pending draft of one enquiry and nothing more: no reads, no enquiry or reply changes, no new
 * rows. Order: off → 404, secret → 401, size → 413, body → 400, row → 404, stale → 409.
 */
export const draftCallbackEndpoint: Endpoint = {
  path: '/callback',
  method: 'post',
  handler: async (req) => {
    const config = enquiryAssistantConfig(req.payload.logger)
    if (!config) return new Response(null, { status: 404 })
    if (!bearerMatches(req.headers.get('authorization'), config.callbackSecret))
      return reply(401, { error: 'Unauthorized.' }, { 'WWW-Authenticate': 'Bearer' })

    const text = await readBody(req, MAX_BODY_BYTES)
    if (text === null) return reply(413, { error: 'The body is too large.' })
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch {
      return reply(400, { error: 'Send JSON.' })
    }
    const parsed = draftCallbackInput.safeParse(json)
    if (!parsed.success) return reply(400, { error: 'The draft is invalid.' })
    const input = parsed.data

    const row = await findEnquiryDraft(req.payload, input.collection, input.id, req)
    if (!row) return reply(404, { error: 'No draft request for this enquiry.' })
    if (row.status !== 'pending' || row.requestId !== input.requestId)
      return reply(409, { error: 'This draft request is no longer current.' })

    const data =
      input.status === 'ready'
        ? {
            status: 'ready' as const,
            category: await knownCategory(req, input.category),
            urgency: input.urgency,
            summary: input.summary,
            draft: input.draft,
          }
        : { status: 'failed' as const, failure: 'model' as const }
    // Conditional on the same request still pending, so a parallel "Draft again" wins.
    const { docs } = await req.payload.update({
      collection: 'enquiry-drafts',
      where: {
        and: [
          { id: { equals: row.id } },
          { requestId: { equals: input.requestId } },
          { status: { equals: 'pending' } },
        ],
      },
      data,
      overrideAccess: true,
      req,
    })
    if (!docs.length) return reply(409, { error: 'This draft request is no longer current.' })
    return reply(200, { ok: true })
  },
}

/** Whether the enquiry still waits for its first reply. */
async function unanswered(req: PayloadRequest, collection: EnquiryCollection, id: number) {
  if (collection === 'form-submissions') {
    const doc = await req.payload.findByID({ collection, id, depth: 0, disableErrors: true, overrideAccess: true, req })
    return doc ? doc.status === 'new' : null
  }
  const doc = await req.payload.findByID({ collection, id, depth: 0, disableErrors: true, overrideAccess: true, req })
  return doc ? !doc.repliedAt : null
}

/** POST /api/enquiry-drafts/retry/:enquiryCollection/:enquiryId: the admin's "Draft again". */
export const draftRetryEndpoint: Endpoint = {
  path: '/retry/:enquiryCollection/:enquiryId',
  method: 'post',
  handler: async (req) => {
    if (!isAdmin({ req }) || !sameOriginRequest(req.headers))
      return reply(403, { error: 'Sign in to the CMS to ask for a draft.' })
    if (!enquiryAssistantConfig(req.payload.logger))
      return reply(404, { error: 'The enquiry assistant is off.' })
    const collection = req.routeParams?.enquiryCollection as EnquiryCollection
    const id = Number(req.routeParams?.enquiryId)
    if (!enquiryCollections.includes(collection) || !Number.isSafeInteger(id) || id <= 0 || id > 2_147_483_647)
      return reply(404, { error: 'Enquiry not found.' })
    const open = await unanswered(req, collection, id)
    if (open === null) return reply(404, { error: 'Enquiry not found.' })
    if (!open) return reply(409, { error: 'This enquiry has already been answered.' })
    const status = await requestEnquiryDraft(req.payload, collection, id)
    return reply(200, { status })
  },
}
