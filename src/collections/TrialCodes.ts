import type { CollectionConfig } from 'payload'

import { isAdmin } from '@/access'
import { MAX_TRIAL_MONTHS } from '@/fields/product-ordering'
import { ADMIN_GROUPS } from '@/lib/cms'
import { berlinDay, DISCOUNT_CODE_PATTERN } from '@/lib/shop/discount'
import { trialCodeBeforeDelete, trialCodeStatus } from '@/lib/shop/trial-codes'

const dayOnly = { date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' } } as const

/**
 * Codes that give a new customer more free months on a product subscription, for example three
 * instead of one for a shop the owner visited. Discount codes stay separate: they take a percentage
 * off one-off prices and never touch subscriptions.
 */
export const TrialCodes: CollectionConfig = {
  slug: 'trial-codes',
  labels: { singular: 'Free-month code', plural: 'Free-month codes' },
  admin: {
    group: ADMIN_GROUPS.sales,
    useAsTitle: 'code',
    defaultColumns: ['code', 'months', 'product', 'usage', 'endsAt', 'status'],
    description:
      'Free months for a new product subscription. Customers enter the code when ordering, or you send them a link that ends with ?code=THE-CODE.',
  },
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  hooks: { beforeDelete: [trialCodeBeforeDelete] },
  fields: [
    {
      name: 'code',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      maxLength: 24,
      hooks: {
        beforeValidate: [
          ({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value),
        ],
      },
      validate: (value: string | string[] | null | undefined) =>
        typeof value === 'string' && DISCOUNT_CODE_PATTERN.test(value)
          ? true
          : 'Use 3–24 letters, digits, "-" or "_", for example 3-MONATE.',
      admin: { description: 'Saved in capitals; customers may type any case.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'months',
          label: 'Free months',
          type: 'number',
          required: true,
          min: 1,
          max: MAX_TRIAL_MONTHS,
          defaultValue: 3,
          validate: (value: number | number[] | null | undefined) =>
            (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_TRIAL_MONTHS) ||
            `Enter a whole number from 1 to ${MAX_TRIAL_MONTHS}.`,
          admin: { description: 'In total, not on top of the usual free month.' },
        },
        {
          name: 'product',
          type: 'relationship',
          relationTo: 'products',
          admin: { description: 'Optional. Empty: works for every product with a subscription.' },
        },
      ],
    },
    {
      name: 'usage',
      type: 'select',
      required: true,
      defaultValue: 'single',
      options: [
        { label: 'One customer', value: 'single' },
        { label: 'Any number of customers until the end date', value: 'unlimited' },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'startsAt',
          label: 'Valid from',
          type: 'date',
          required: true,
          defaultValue: () => new Date().toISOString(),
          admin: { ...dayOnly, description: 'From the start of this day (Berlin time).' },
        },
        {
          name: 'endsAt',
          label: 'Valid until',
          type: 'date',
          required: true,
          validate: (value: Date | null | undefined, { siblingData }) => {
            if (!value) return 'Choose the last day the code works.'
            const start = (siblingData as { startsAt?: string | Date | null }).startsAt
            return start && berlinDay(new Date(value)) < berlinDay(new Date(start))
              ? 'The end date must be on or after the start date.'
              : true
          },
          admin: { ...dayOnly, description: 'Last day to order with it. The free months run on.' },
        },
      ],
    },
    {
      name: 'note',
      label: 'Internal note',
      type: 'textarea',
      maxLength: 500,
      admin: { description: 'Who got the code. Only you see it.' },
    },
    {
      name: 'active',
      type: 'checkbox',
      defaultValue: true,
      admin: { position: 'sidebar', description: 'Switch off to stop the code early.' },
    },
    {
      name: 'status',
      type: 'text',
      virtual: true,
      admin: { readOnly: true, position: 'sidebar', description: 'Off, Scheduled, Running, Ended or Used.' },
      hooks: { afterRead: [trialCodeStatus] },
    },
    {
      name: 'subscriptions',
      label: 'Subscriptions with this code',
      type: 'join',
      collection: 'product-subscriptions',
      on: 'trialCode',
      admin: { allowCreate: false, defaultColumns: ['title', 'customer', 'maintenanceBilling.status', 'createdAt'] },
    },
  ],
}
