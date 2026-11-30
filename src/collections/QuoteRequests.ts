import { APIError, type CollectionConfig } from 'payload'

import { isAdmin, isAdminField } from '@/access'
import { ownCustomerRecords } from '@/access/customer-records'
import { rowLabel } from '@/fields/row-label'
import { ADMIN_GROUPS } from '@/lib/cms'
import { documentNumber } from '@/lib/shop/numbering'

const readOnly = { readOnly: true } as const

/**
 * Quote requests sent by signed-in customers from a service's quote page. The website creates them
 * as the system; the admin answers and links bills. Customers read their own, never write.
 */
export const QuoteRequests: CollectionConfig = {
  slug: 'quote-requests',
  labels: { singular: 'Quote request', plural: 'Quote requests' },
  admin: {
    group: ADMIN_GROUPS.shop,
    useAsTitle: 'number',
    defaultColumns: ['number', 'customer', 'serviceTitle', 'status', 'createdAt'],
    description:
      'Sent by customers from a service’s quote page. Answer here and create a bill from the request.',
  },
  access: {
    read: ownCustomerRecords(),
    // Requests are created by the website's server action as the system, never in the admin.
    create: () => false,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    // A payment request that was ever sent (cancelled ones too) keeps its request: deleting it
    // would silently unlink the bill. Linked drafts are only unlinked (the column empties itself).
    beforeDelete: [
      async ({ id, req }) => {
        // The system (customer deletion, test cleanup) may remove anything.
        if (req.context.shopSystem === true) return
        const { totalDocs } = await req.payload.count({
          collection: 'bills',
          where: {
            and: [
              { quoteRequest: { equals: id } },
              { or: [{ sentAt: { exists: true } }, { status: { not_equals: 'draft' } }] },
            ],
          },
          overrideAccess: true,
          req,
        })
        if (totalDocs)
          throw new APIError(
            'This request is linked to a sent payment request and must be kept.',
            400,
          )
      },
    ],
    beforeChange: [
      ({ data, originalDoc }) => {
        const reply = typeof data.reply === 'string' ? data.reply.trim() : ''
        if (!reply || data.reply === originalDoc?.reply) return data
        const status = data.status ?? originalDoc?.status
        return {
          ...data,
          repliedAt: originalDoc?.repliedAt ?? new Date().toISOString(),
          status: status === 'new' || status === 'in_review' || !status ? 'answered' : status,
        }
      },
    ],
    afterChange: [
      async ({ doc, operation, req }) => {
        if (operation !== 'create' || doc.number) return doc
        const number = documentNumber('A', doc.createdAt, doc.id)
        await req.payload.update({
          collection: 'quote-requests',
          id: doc.id,
          data: { number },
          overrideAccess: true,
          context: { shopSystem: true },
          req,
        })
        return { ...doc, number }
      },
    ],
  },
  fields: [
    {
      type: 'collapsible',
      label: 'Customer request',
      fields: [
        { name: 'serviceTitle', label: 'Requested service', type: 'text', admin: readOnly },
        {
          name: 'description',
          type: 'textarea',
          required: true,
          minLength: 20,
          maxLength: 5000,
          admin: { ...readOnly, description: 'The customer’s own words.' },
        },
        {
          name: 'answers',
          type: 'array',
          label: 'Customer answers',
          admin: {
            ...readOnly,
            initCollapsed: true,
            components: { RowLabel: rowLabel(['question', 'answer'], 'Answer') },
          },
          fields: [
            { name: 'questionId', type: 'text', admin: { hidden: true } },
            { name: 'question', type: 'text' },
            { name: 'answerId', type: 'text', admin: { hidden: true } },
            { name: 'answer', type: 'text' },
          ],
        },
        { name: 'serviceSlug', type: 'text', admin: { hidden: true } },
      ],
    },
    {
      type: 'collapsible',
      label: 'Your reply',
      fields: [
        {
          name: 'reply',
          label: 'Message to customer',
          admin: {
            description:
              'Saving publishes your reply in the customer account. A new request or one in review moves to Answered.',
          },
          type: 'textarea',
        },
        {
          name: 'repliedAt',
          label: 'First reply saved',
          type: 'date',
          admin: { ...readOnly, condition: (data) => Boolean(data?.repliedAt) },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Linked bills',
      fields: [
        {
          name: 'bills',
          type: 'join',
          collection: 'bills',
          on: 'quoteRequest',
          defaultSort: '-createdAt',
          label: 'Bills for this request',
          admin: {
            description:
              'Create a bill here for each instalment or piece of work. Open each bill, choose Sent and save to make it available in the customer account.',
            defaultColumns: ['number', 'title', 'status', 'total', 'paymentStatus'],
          },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Internal notes',
      admin: { initCollapsed: true },
      fields: [
        {
          name: 'adminNotes',
          label: 'Team notes',
          type: 'textarea',
          access: { read: isAdminField, update: isAdminField },
          admin: { description: 'Visible only to the admin team.' },
        },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'new',
      admin: { position: 'sidebar' },
      options: [
        { label: 'New', value: 'new' },
        { label: 'In review', value: 'in_review' },
        { label: 'Answered', value: 'answered' },
        { label: 'Declined', value: 'declined' },
      ],
    },
    {
      name: 'number',
      label: 'Request number',
      type: 'text',
      unique: true,
      index: true,
      admin: { ...readOnly, position: 'sidebar' },
    },
    {
      name: 'customer',
      type: 'relationship',
      relationTo: 'customers',
      required: true,
      index: true,
      admin: { ...readOnly, position: 'sidebar' },
    },
    {
      name: 'service',
      type: 'relationship',
      relationTo: 'services',
      admin: { ...readOnly, position: 'sidebar' },
    },
    {
      name: 'locale',
      label: 'Request language',
      type: 'select',
      defaultValue: 'de',
      options: ['de', 'en'],
      admin: {
        ...readOnly,
        position: 'sidebar',
        description: 'The language the customer wrote in.',
      },
    },
  ],
}
