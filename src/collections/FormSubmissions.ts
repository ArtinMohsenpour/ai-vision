import type { CollectionConfig } from 'payload'

import { isAdmin } from '@/access'
import { contactReplyEditor } from '@/fields/contact-reply-editor'
import { enquiryDraftField } from '@/fields/enquiry-draft'
import { rowLabel } from '@/fields/row-label'
import { ADMIN_GROUPS } from '@/lib/cms'
import { deleteEnquiryDraft } from '@/lib/enquiry-assistant/rows'
import { customerMailAvailable } from '@/lib/customer-auth/email'
import { contactTopics } from '@/lib/website/contact'
import { lockSubmission, replyToSubmission } from '@/lib/website/form-reply'
import {
  defaultReplySender,
  maxReplyLength,
  replySenders,
  replyText,
} from '@/lib/website/reply-content'

const submissionField = {
  access: { update: () => false },
  admin: { readOnly: true },
}

export const FormSubmissions: CollectionConfig = {
  slug: 'form-submissions',
  labels: { singular: 'Contact enquiry', plural: 'Contact enquiries' },
  admin: {
    group: ADMIN_GROUPS.customers,
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'topic', 'status', 'createdAt'],
    description: 'Read enquiries from the Contact page and reply to the sender.',
  },
  defaultSort: '-createdAt',
  disableBulkEdit: true,
  access: {
    read: isAdmin,
    create: () => false,
    update: isAdmin,
    delete: isAdmin,
  },
  endpoints: [{ method: 'post', path: '/:id/reply/:method', handler: replyToSubmission }],
  hooks: {
    afterDelete: [
      async ({ id, req }) => deleteEnquiryDraft(req.payload, 'form-submissions', Number(id), req),
    ],
    beforeOperation: [
      async ({ operation, args, req }) => {
        if (
          operation === 'update' &&
          'id' in args &&
          (typeof args.id === 'number' || typeof args.id === 'string')
        )
          await lockSubmission(req, args.id)
      },
    ],
  },
  fields: [
    {
      type: 'collapsible',
      label: 'Enquiry',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'name', type: 'text', required: true, maxLength: 100, ...submissionField },
            { name: 'email', type: 'email', required: true, ...submissionField },
          ],
        },
        {
          type: 'row',
          fields: [
            { name: 'company', type: 'text', maxLength: 120, ...submissionField },
            {
              name: 'topic',
              type: 'select',
              required: true,
              options: contactTopics.map((value) => ({
                value,
                label: {
                  project: 'New project',
                  product: 'Product',
                  existing: 'Existing project',
                  other: 'Other enquiry',
                }[value],
              })),
              ...submissionField,
            },
          ],
        },
        {
          name: 'productTitle',
          label: 'Product',
          type: 'text',
          ...submissionField,
          admin: { readOnly: true, condition: (data) => Boolean(data?.productTitle) },
        },
        {
          name: 'message',
          type: 'textarea',
          required: true,
          minLength: 10,
          maxLength: 4000,
          ...submissionField,
        },
      ],
    },
    enquiryDraftField('form-submissions'),
    {
      type: 'collapsible',
      label: 'Your reply',
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'replyFrom',
              label: 'From',
              type: 'select',
              defaultValue: defaultReplySender,
              options: [...replySenders],
              admin: { description: 'Choose a sender address authorized by your email provider.' },
            },
            {
              name: 'replySubject',
              label: 'Subject',
              type: 'text',
              maxLength: 160,
              admin: {
                description: 'Leave blank to use the default subject for this enquiry’s language.',
              },
            },
          ],
        },
        {
          name: 'reply',
          type: 'richText',
          editor: contactReplyEditor,
          validate: (value) =>
            replyText(value).length <= maxReplyLength || 'Keep the reply to 5,000 characters.',
          admin: { description: 'Write a reply or insert a template, then save before sending.' },
        },
        {
          name: 'replyActions',
          type: 'ui',
          admin: {
            components: {
              Field: {
                path: '/components/admin/contact-reply',
                clientProps: { canSend: customerMailAvailable },
              },
            },
          },
        },
      ],
    },
    {
      name: 'replyHistory',
      label: 'Reply history',
      type: 'array',
      access: submissionField.access,
      admin: {
        readOnly: true,
        initCollapsed: true,
        condition: (data) => Boolean(data?.replyHistory?.length),
        components: { RowLabel: rowLabel(['subject'], 'Reply') },
      },
      fields: [
        { name: 'subject', type: 'text', required: true },
        {
          type: 'row',
          fields: [
            { name: 'from', type: 'email' },
            { name: 'sentAt', label: 'Recorded at', type: 'date', required: true },
            {
              name: 'method',
              type: 'select',
              required: true,
              options: [
                { label: 'Sent from CMS', value: 'email' },
                { label: 'Answered externally', value: 'external' },
              ],
            },
          ],
        },
        { name: 'body', type: 'textarea', required: true },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'new',
      options: [
        { label: 'New', value: 'new' },
        { label: 'Reply sent from CMS', value: 'sent' },
        { label: 'Answered externally', value: 'external' },
      ],
      ...submissionField,
      admin: { readOnly: true, position: 'sidebar' },
    },
    {
      name: 'repliedAt',
      label: 'Answered at',
      type: 'date',
      ...submissionField,
      admin: { readOnly: true, position: 'sidebar', condition: (data) => Boolean(data?.repliedAt) },
    },
    {
      name: 'locale',
      label: 'Enquiry language',
      type: 'select',
      required: true,
      options: [
        { label: 'Deutsch', value: 'de' },
        { label: 'English', value: 'en' },
      ],
      ...submissionField,
      admin: { readOnly: true, position: 'sidebar' },
    },
  ],
}
