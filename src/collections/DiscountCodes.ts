import {
  ValidationError,
  type CollectionBeforeChangeHook,
  type CollectionConfig,
  type NumberField,
} from 'payload'

import { isAdmin } from '@/access'
import { moneyField } from '@/fields/money'
import { ADMIN_GROUPS } from '@/lib/cms'
import {
  berlinDay,
  DISCOUNT_CODE_PATTERN,
  isDiscountPercent,
  MAX_DISCOUNT_PERCENT,
} from '@/lib/shop/discount'
import { discountCodeBeforeDelete, discountCodeStatus } from '@/lib/shop/discount-codes'
import type { DiscountCode } from '@/payload-types'

const PERCENT_MESSAGE = `Enter a whole number from 1 to ${MAX_DISCOUNT_PERCENT}. Discounts above ${MAX_DISCOUNT_PERCENT} % are not allowed.`
const dayOnly = { date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' } } as const

/** Shows the stored cents as euros in the list view too. */
const withEuroCell = (field: NumberField): NumberField => ({
  ...field,
  admin: {
    ...field.admin,
    components: { ...field.admin?.components, Cell: '/components/admin/money-cell' },
  },
})

const refuse = (path: string, message: string) =>
  new ValidationError({ collection: 'discount-codes', errors: [{ path, message }] })

/**
 * The rules once more on every write, whoever writes: field validation already refuses these,
 * and the database has CHECK constraints for the percentage and the limit.
 */
const enforceRules: CollectionBeforeChangeHook<DiscountCode> = ({ data, originalDoc }) => {
  const merged = { ...originalDoc, ...data }
  if (!isDiscountPercent(merged.percent)) throw refuse('percent', PERCENT_MESSAGE)
  if (merged.startsAt && merged.endsAt && berlinDay(merged.endsAt) < berlinDay(merged.startsAt))
    throw refuse('endsAt', 'The end date must be on or after the start date.')
  return data
}

/**
 * Discount codes the owner gives to customers: a percentage of the net price (1–50 %), an
 * optional limit in euros, a start and end date, and one use in total or unlimited uses. Customers
 * enter them on the order page; the owner adds them to bills. Never for maintenance plans.
 */
export const DiscountCodes: CollectionConfig = {
  slug: 'discount-codes',
  labels: { singular: 'Discount code', plural: 'Discount codes' },
  admin: {
    group: ADMIN_GROUPS.sales,
    useAsTitle: 'code',
    defaultColumns: ['code', 'percent', 'maxDiscount', 'usage', 'startsAt', 'endsAt', 'status'],
    description:
      'Percentage discounts (at most 50 %) for online orders and bills. Customers enter a code on the order page; you choose one on a bill. Maintenance plans are never discounted.',
  },
  access: {
    read: isAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    beforeChange: [enforceRules],
    beforeDelete: [discountCodeBeforeDelete],
  },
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
          : 'Use 3–24 letters, digits, "-" or "_", for example SOMMER10.',
      admin: {
        description: 'What the customer types. Saved in capitals; customers may type any case.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'percent',
          label: 'Discount (%)',
          type: 'number',
          required: true,
          min: 1,
          max: MAX_DISCOUNT_PERCENT,
          validate: (value: number | number[] | null | undefined) =>
            isDiscountPercent(value) ? true : PERCENT_MESSAGE,
          admin: { step: 1, description: `1–${MAX_DISCOUNT_PERCENT} % of the net price.` },
        },
        withEuroCell(
          moneyField('maxDiscount', {
            label: 'Maximum discount (net)',
            required: false,
            description: 'Optional. For example 50 % but at most 300 €. Empty means no limit.',
          }),
        ),
      ],
    },
    {
      name: 'usage',
      type: 'select',
      required: true,
      defaultValue: 'single',
      options: [
        { label: 'One use in total', value: 'single' },
        { label: 'Unlimited until the end date', value: 'unlimited' },
      ],
      admin: {
        description:
          'One use: the first paid order or sent bill uses it up. An order holds the code while its payment page is open.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'startsAt',
          label: 'Valid from',
          type: 'date',
          required: true,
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
            if (start && berlinDay(new Date(value)) < berlinDay(new Date(start)))
              return 'The end date must be on or after the start date.'
            return true
          },
          admin: { ...dayOnly, description: 'Until the end of this day (Berlin time).' },
        },
      ],
    },
    {
      name: 'note',
      label: 'Internal note',
      type: 'textarea',
      maxLength: 500,
      admin: { description: 'Who the code is for or where it was published. Only you see it.' },
    },
    {
      name: 'active',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description: 'Switch off to stop the code before its end date.',
      },
    },
    {
      name: 'status',
      type: 'text',
      virtual: true,
      admin: {
        readOnly: true,
        position: 'sidebar',
        description: 'Off, Scheduled, Running, Ended or Used.',
      },
      hooks: { afterRead: [discountCodeStatus] },
    },
    {
      name: 'orders',
      label: 'Orders with this code',
      type: 'join',
      collection: 'orders',
      on: 'discountCode',
      admin: {
        allowCreate: false,
        defaultColumns: ['number', 'customer', 'paymentStatus', 'status', 'createdAt'],
      },
    },
    {
      name: 'bills',
      label: 'Bills with this code',
      type: 'join',
      collection: 'bills',
      on: 'discountCode',
      admin: {
        allowCreate: false,
        defaultColumns: ['number', 'title', 'customer', 'status', 'total'],
      },
    },
  ],
}
