import type { CollectionConfig } from 'payload'

import { isAdmin } from '@/access'
import { draftCallbackEndpoint, draftRetryEndpoint } from '@/endpoints/enquiry-drafts'
import { ADMIN_GROUPS } from '@/lib/cms'
import {
  DRAFT_MAX,
  draftFailures,
  draftStatuses,
  draftUrgencies,
  enquiryCollections,
  SUMMARY_MAX,
} from '@/lib/enquiry-assistant/types'

const options = (values: readonly string[]) => values.map((value) => ({ label: value, value }))

/*
 * AI reply drafts written by the n8n enquiry assistant, one row per contact enquiry or quote
 * request. Kept apart from the enquiries so a draft can never reach a customer (customers read
 * their own quote requests) and writing one never changes the enquiry's `updatedAt`, which the
 * reply flow checks. Only the admin reads them; only the system writes them (Local API).
 */
export const EnquiryDrafts: CollectionConfig = {
  slug: 'enquiry-drafts',
  labels: { singular: 'AI draft', plural: 'AI drafts' },
  admin: { group: ADMIN_GROUPS.customers, hidden: true, useAsTitle: 'summary' },
  access: {
    read: isAdmin,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  endpoints: [draftCallbackEndpoint, draftRetryEndpoint],
  indexes: [{ fields: ['enquiryCollection', 'enquiryId'], unique: true }],
  fields: [
    {
      name: 'enquiryCollection',
      type: 'select',
      required: true,
      options: options(enquiryCollections),
    },
    { name: 'enquiryId', type: 'number', required: true },
    { name: 'status', type: 'select', required: true, options: options(draftStatuses) },
    { name: 'failure', type: 'select', options: options(draftFailures) },
    { name: 'requestId', type: 'text', required: true, admin: { hidden: true } },
    { name: 'category', type: 'text', maxLength: 80 },
    { name: 'urgency', type: 'select', options: options(draftUrgencies) },
    { name: 'summary', type: 'text', maxLength: SUMMARY_MAX },
    { name: 'draft', type: 'textarea', maxLength: DRAFT_MAX },
  ],
}
