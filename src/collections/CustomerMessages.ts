import type { CollectionConfig, FieldAccess, Where } from 'payload'

import { isAdmin } from '@/access'
import { ownCustomerRecords } from '@/access/customer-records'
import { ADMIN_GROUPS } from '@/lib/cms'
import { MESSAGE_LIMITS, safeMessageLink } from '@/lib/messages/content'
import {
  messageAfterChange,
  messageBeforeChange,
  resendMessageEmail,
} from '@/lib/messages/lifecycle'
import type { CustomerMessage } from '@/payload-types'

const readOnly = { readOnly: true } as const
/** Content is shown read-only once the message is sent (the hook keeps the stored values anyway). */
const editableWhileDraft: FieldAccess<CustomerMessage> = ({ doc }) => !doc || doc.status === 'draft'
const lockedOnceSent = { update: editableWhileDraft }

/**
 * One-way messages from Rheino to a customer, for example project updates. Sending one emails
 * it to the customer and shows it in their account under Messages. Customers can't reply here;
 * the message tells them how to reach Rheino.
 */
export const CustomerMessages: CollectionConfig = {
  slug: 'customer-messages',
  labels: { singular: 'Customer message', plural: 'Customer messages' },
  admin: {
    group: ADMIN_GROUPS.customers,
    useAsTitle: 'subject',
    defaultColumns: ['subject', 'customer', 'status', 'sentAt', 'readAt'],
    description:
      'Updates to one customer, for example about their project. Sending emails the message and shows it in the customer’s account under Messages.',
  },
  access: {
    // Drafts never reach the customer.
    read: ownCustomerRecords({ status: { equals: 'sent' } }),
    readVersions: isAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  endpoints: [{ method: 'post', path: '/:id/email', handler: resendMessageEmail }],
  hooks: {
    beforeChange: [messageBeforeChange],
    afterChange: [messageAfterChange],
  },
  fields: [
    {
      name: 'customer',
      type: 'relationship',
      relationTo: 'customers',
      required: true,
      index: true,
      access: lockedOnceSent,
    },
    {
      name: 'project',
      type: 'relationship',
      relationTo: ['orders', 'quote-requests'],
      access: lockedOnceSent,
      admin: {
        description: 'Optional. The order or quote request this update is about.',
      },
      // Only the chosen customer's orders and requests.
      filterOptions: ({ siblingData }) => {
        const customer = (siblingData as { customer?: number | { id: number } | null }).customer
        if (!customer) return true
        const where: Where = {
          customer: { equals: typeof customer === 'object' ? customer.id : customer },
        }
        return where
      },
    },
    {
      name: 'locale',
      label: 'Language',
      type: 'select',
      required: true,
      defaultValue: 'de',
      options: [
        { label: 'German', value: 'de' },
        { label: 'English', value: 'en' },
      ],
      access: lockedOnceSent,
      admin: { description: 'The language you write in. The email and its links use it.' },
    },
    {
      name: 'subject',
      type: 'text',
      required: true,
      maxLength: MESSAGE_LIMITS.subject,
      access: lockedOnceSent,
      validate: (value: string | null | undefined) =>
        !value?.trim()
          ? 'Enter a subject.'
          : /[\r\n]/.test(value)
            ? 'Use a single line.'
            : value.length > MESSAGE_LIMITS.subject
              ? `Use at most ${MESSAGE_LIMITS.subject} characters.`
              : true,
    },
    {
      name: 'body',
      label: 'Message',
      type: 'textarea',
      required: true,
      maxLength: MESSAGE_LIMITS.body,
      access: lockedOnceSent,
      admin: {
        rows: 10,
        description: 'Plain text. Leave an empty line between paragraphs.',
      },
    },
    {
      name: 'link',
      type: 'group',
      access: lockedOnceSent,
      admin: {
        description:
          'Optional. A page the customer should look at, for example the new section on their staging or live site.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'url',
              label: 'Link address',
              type: 'text',
              maxLength: MESSAGE_LIMITS.linkUrl,
              admin: { placeholder: 'https://' },
              validate: (value: string | null | undefined) =>
                !value?.trim() || safeMessageLink(value) ? true : 'Enter a full https:// address.',
            },
            {
              name: 'label',
              label: 'Link text',
              type: 'text',
              maxLength: MESSAGE_LIMITS.linkLabel,
              admin: { placeholder: 'Open the new section' },
            },
          ],
        },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Sent', value: 'sent' },
      ],
      admin: {
        position: 'sidebar',
        components: { Field: '/components/admin/message-status-field' },
      },
    },
    { name: 'sentAt', type: 'date', admin: { ...readOnly, position: 'sidebar' } },
    {
      name: 'emailedAt',
      type: 'date',
      admin: { ...readOnly, position: 'sidebar' },
    },
    {
      name: 'readAt',
      label: 'Read by the customer',
      type: 'date',
      index: true,
      admin: { ...readOnly, position: 'sidebar' },
    },
  ],
}
