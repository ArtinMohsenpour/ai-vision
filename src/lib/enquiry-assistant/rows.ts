import type { Payload, PayloadRequest } from 'payload'

import type { EnquiryDraft } from '@/payload-types'
import type { EnquiryCollection } from './types'

/** The draft row of one enquiry, read as the system. */
export async function findEnquiryDraft(
  payload: Payload,
  collection: EnquiryCollection,
  id: number,
  req?: PayloadRequest,
): Promise<EnquiryDraft | undefined> {
  const { docs } = await payload.find({
    collection: 'enquiry-drafts',
    where: {
      and: [{ enquiryCollection: { equals: collection } }, { enquiryId: { equals: id } }],
    },
    limit: 1,
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return docs[0]
}

/** Removes the draft of a deleted enquiry. Runs in the delete's transaction when `req` is given. */
export async function deleteEnquiryDraft(
  payload: Payload,
  collection: EnquiryCollection,
  id: number,
  req?: PayloadRequest,
): Promise<void> {
  await payload.delete({
    collection: 'enquiry-drafts',
    where: {
      and: [{ enquiryCollection: { equals: collection } }, { enquiryId: { equals: id } }],
    },
    overrideAccess: true,
    req,
  })
}
