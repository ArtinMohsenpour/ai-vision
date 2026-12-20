import { APIError, type CollectionConfig } from 'payload'

import { isAdmin, isAdminField } from '@/access'
import { ownCustomerRecords } from '@/access/customer-records'
import { enquiryDraftField } from '@/fields/enquiry-draft'
import { rowLabel } from '@/fields/row-label'
import { ADMIN_GROUPS } from '@/lib/cms'
import { deleteEnquiryDraft } from '@/lib/enquiry-assistant/rows'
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
    group: ADMIN_GROUPS.customers,
    useAsTitle: 'requestLabel',
    defaultColumns: ['number', 'customer', 'serviceTitle', 'status', 'projectStatus', 'createdAt'],
    description:
      'Answer quote requests, assign bills and maintenance offers, and track the work as a customer project.',
  },
  access: {
    read: ownCustomerRecords(),
    // Requests are created by the website's server action as the system, never in the admin.
    create: () => false,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    afterDelete: [
      async ({ id, req }) => deleteEnquiryDraft(req.payload, 'quote-requests', Number(id), req),
    ],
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
      async ({ data, originalDoc, req }) => {
        const pick = (field: string) => (field in data ? data[field] : originalDoc?.[field])
        const number = pick('number')
        const projectName = pick('projectName')?.trim() || null
        data.projectName = projectName
        const serviceTitle = pick('serviceTitle')
        const owner = pick('customer')
        const customerId = typeof owner === 'object' ? owner?.id : owner
        const originalOwner = originalDoc?.customer
        const originalId = typeof originalOwner === 'object' ? originalOwner?.id : originalOwner
        data.requestLabel = originalDoc?.requestLabel ?? null
        if (
          number &&
          customerId &&
          (!data.requestLabel ||
            number !== originalDoc?.number ||
            projectName !== (originalDoc?.projectName ?? null) ||
            serviceTitle !== originalDoc?.serviceTitle ||
            customerId !== originalId)
        ) {
          const customer = await req.payload.findByID({
            collection: 'customers',
            id: customerId,
            req,
            depth: 0,
            select: { firstName: true, lastName: true },
          })
          data.requestLabel = [
            number,
            projectName || serviceTitle,
            [customer.firstName, customer.lastName].filter(Boolean).join(' '),
          ]
            .filter(Boolean)
            .join(' · ')
        }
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
        const updated = await req.payload.update({
          collection: 'quote-requests',
          id: doc.id,
          data: { number },
          overrideAccess: true,
          context: { shopSystem: true },
          req,
        })
        return { ...doc, number, requestLabel: updated.requestLabel }
      },
    ],
  },
  fields: [
    { name: 'requestLabel', type: 'text', admin: { hidden: true }, access: { read: isAdminField } },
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
    enquiryDraftField('quote-requests'),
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
      label: 'Project tracking',
      fields: [
        {
          name: 'projectStatus',
          label: 'Work status',
          type: 'select',
          required: true,
          index: true,
          defaultValue: 'quote_only',
          options: [
            { label: 'Quote only', value: 'quote_only' },
            { label: 'Planned', value: 'planned' },
            { label: 'In progress', value: 'in_progress' },
            { label: 'Delivered', value: 'delivered' },
            { label: 'Completed', value: 'completed' },
            { label: 'Cancelled', value: 'cancelled' },
          ],
          admin: {
            description:
              'Choose a work status when the project goes ahead. Saving adds it to the customer’s My Projects page. Quote only keeps it in Requests.',
          },
        },
        {
          name: 'projectName',
          label: 'Project name',
          type: 'text',
          maxLength: 120,
          admin: {
            description:
              'Optional. Shown in My Projects and quote pickers. Defaults to the requested service.',
          },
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
      label: 'Maintenance offers',
      fields: [
        {
          name: 'maintenanceOffers',
          type: 'join',
          collection: 'maintenance-enrollments',
          on: 'quoteRequest',
          defaultSort: '-createdAt',
          label: 'Maintenance offers for this request',
          admin: {
            description:
              'Create a standalone monthly offer from this request. Sending puts it in the customer’s open payments.',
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
