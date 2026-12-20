import type {
  CollectionConfig,
  Condition,
  NumberField,
  RelationshipFieldSingleValidation,
} from 'payload'
import { relationship } from 'payload/shared'

import { isAdmin, isAdminField } from '@/access'
import { editableWhileDraft } from '@/access/bills'
import { ownCustomerRecords } from '@/access/customer-records'
import { moneyField, readOnlyMoneyField, storedEuroAmount } from '@/fields/money'
import { lockBill } from '@/lib/shop/bill-lock'
import { rowLabel } from '@/fields/row-label'
import { issueInvoices } from '@/lib/invoices/issue'
import { ADMIN_GROUPS } from '@/lib/cms'
import {
  billAfterChange,
  billBeforeChange,
  billBeforeDelete,
  billBeforeValidate,
} from '@/lib/shop/bill-lifecycle'

const readOnly = { readOnly: true } as const
/** Shown read-only once the bill is sent (the lifecycle hook keeps the stored values anyway). */
const lockedOnceSent = { update: editableWhileDraft }
/**
 * "Duplicate" in the admin makes a template for the next bill: always a fresh, unpaid draft. The
 * lifecycle hook also resets every system field (number, payments, dates, totals) on create.
 */
const onDuplicate = (value: () => unknown) => ({ beforeDuplicate: [value] })

type LinePricing = { pricing?: 'hourly' | 'fixed' | null }
const pricedBy =
  (pricing: 'hourly' | 'fixed'): Condition =>
  (_, siblingData: LinePricing | undefined) =>
    siblingData?.pricing === pricing
const linePrice = (name: string, label: string, pricing: 'hourly' | 'fixed'): NumberField => {
  const field = moneyField(name, {
    label,
    required: (siblingData) => (siblingData as LinePricing).pricing === pricing,
  })
  return { ...field, admin: { ...field.admin, condition: pricedBy(pricing) } }
}

/**
 * A bill always has a customer: the column stays NOT NULL (`required` below). The admin may leave
 * the field empty when a quote request is chosen, for example "+ New" in the request's bills, so
 * the admin form can save; on the server billBeforeValidate copies the request's customer first.
 */
const customerOrQuoteRequest: RelationshipFieldSingleValidation = (value, options) => {
  if (value === null || value === undefined || value === '')
    return (options.siblingData as { quoteRequest?: unknown }).quoteRequest
      ? true
      : 'Choose a customer or a quote request.'
  return relationship(value, options)
}

const MAX_HOURS = 1000
/** Hours of an hourly line: more than 0, at most 1,000, at most two decimals (3.5, 0.25). */
const hours: NumberField = {
  name: 'hours',
  type: 'number',
  admin: { condition: pricedBy('hourly'), step: 0.25, placeholder: '3.5' },
  validate: (value: number | number[] | null | undefined, { siblingData }) => {
    if ((siblingData as LinePricing).pricing !== 'hourly') return true
    if (value === null || value === undefined) return 'Enter the hours.'
    if (typeof value !== 'number' || !(value > 0) || value > MAX_HOURS)
      return `Enter more than 0 and at most ${MAX_HOURS} hours.`
    if (Math.abs(value * 100 - Math.round(value * 100)) >= 1e-9)
      return 'Use at most two decimals, for example 3.5 or 0.25.'
    return true
  },
}

/**
 * Payment requests ("Zahlungsanforderung" on the website) for quoted work. The admin writes and
 * sends them; customers read their own once sent and pay them through Stripe Checkout.
 */
export const Bills: CollectionConfig = {
  slug: 'bills',
  labels: { singular: 'Bill', plural: 'Bills' },
  admin: {
    group: ADMIN_GROUPS.sales,
    useAsTitle: 'number',
    defaultColumns: [
      'number',
      'title',
      'quoteRequest',
      'customer',
      'status',
      'total',
      'paymentStatus',
    ],
    description:
      'Payment requests for quoted work. Customers see a bill in their account once it is sent and pay it through Stripe or by bank transfer.',
  },
  access: {
    // Drafts never reach the customer, also not through the quote request's `bills` join.
    read: ownCustomerRecords({ status: { in: ['sent', 'cancelled'] } }),
    // Versions hold drafts and billing details; without this Payload lets any logged-in user read them.
    readVersions: isAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  versions: { maxPerDoc: 25 },
  hooks: {
    beforeOperation: [
      async ({ operation, args, req }) => {
        if (
          operation === 'update' &&
          'id' in args &&
          (typeof args.id === 'number' || typeof args.id === 'string')
        )
          await lockBill(req, args.id)
      },
    ],
    beforeValidate: [billBeforeValidate],
    beforeChange: [billBeforeChange],
    afterChange: [
      billAfterChange,
      // Invoices for payments confirmed or transfers ticked in this change, in its transaction.
      async ({ doc, previousDoc, req }) =>
        (await issueInvoices(req, { type: 'bill', doc }, previousDoc)).doc,
    ],
    beforeDelete: [billBeforeDelete],
  },
  fields: [
    {
      type: 'collapsible',
      label: 'Bill details',
      fields: [
        {
          name: 'quoteRequest',
          type: 'relationship',
          relationTo: 'quote-requests',
          index: true,
          access: lockedOnceSent,
          label: 'Linked quote request',
          admin: {
            description:
              'Choose the request this bill belongs to. You can send several bills for the same request.',
          },
          // Only the chosen customer's requests.
          filterOptions: ({ siblingData }) => {
            const customer = (siblingData as { customer?: number | { id: number } | null }).customer
            if (!customer) return true
            return { customer: { equals: typeof customer === 'object' ? customer.id : customer } }
          },
        },
        {
          name: 'customer',
          type: 'relationship',
          relationTo: 'customers',
          required: true,
          index: true,
          validate: customerOrQuoteRequest,
          access: lockedOnceSent,
          admin: { description: 'Taken from the quote request when left empty.' },
        },
        {
          name: 'number',
          label: 'Bill number',
          type: 'text',
          maxLength: 80,
          unique: true,
          index: true,
          access: lockedOnceSent,
          hooks: onDuplicate(() => null),
          admin: {
            description: 'Enter your own reference or leave blank for automatic numbering.',
          },
        },
        {
          name: 'title',
          type: 'text',
          required: true,
          maxLength: 120,
          access: lockedOnceSent,
          admin: { description: 'Written in the customer’s language.' },
        },
        {
          name: 'description',
          label: 'Message on the bill',
          type: 'textarea',
          maxLength: 2000,
          access: lockedOnceSent,
          admin: { description: 'Optional context the customer sees above the itemized charges.' },
        },
        {
          name: 'servicePeriod',
          label: 'Service period',
          type: 'group',
          access: lockedOnceSent,
          admin: {
            description:
              'Printed on the invoice. Leave empty to use the dates of the lines; without dates the invoice date is the service date.',
          },
          fields: [
            {
              type: 'row',
              fields: [
                {
                  name: 'from',
                  type: 'date',
                  admin: { date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' } },
                },
                {
                  name: 'until',
                  type: 'date',
                  admin: { date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' } },
                },
              ],
            },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Line items and totals',
      fields: [
        {
          name: 'lines',
          type: 'array',
          required: true,
          minRows: 1,
          maxRows: 50,
          access: lockedOnceSent,
          labels: { singular: 'Line', plural: 'Lines' },
          admin: {
            description:
              'Add a fixed price or hours and an hourly rate. Enter prices in euros before VAT.',
            components: { RowLabel: '/components/admin/bill-line-label' },
          },
          fields: [
            { name: 'title', type: 'text', required: true, maxLength: 120 },
            { name: 'description', type: 'textarea', maxLength: 500 },
            {
              type: 'row',
              fields: [
                {
                  name: 'workDate',
                  label: 'Date of the work',
                  type: 'date',
                  admin: { date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' } },
                },
                {
                  name: 'pricing',
                  type: 'select',
                  required: true,
                  defaultValue: 'hourly',
                  options: [
                    { label: 'Hours × hourly rate', value: 'hourly' },
                    { label: 'Fixed amount', value: 'fixed' },
                  ],
                },
              ],
            },
            {
              type: 'row',
              fields: [
                hours,
                linePrice('hourlyRate', 'Hourly rate (net)', 'hourly'),
                linePrice('amount', 'Amount (net)', 'fixed'),
                { name: 'lineTotal', type: 'number', defaultValue: 0, admin: { hidden: true } },
              ],
            },
          ],
        },
        {
          name: 'discountCode',
          label: 'Discount code',
          type: 'relationship',
          relationTo: 'discount-codes',
          index: true,
          access: { ...lockedOnceSent, read: isAdminField },
          hooks: onDuplicate(() => null),
          filterOptions: { active: { equals: true } },
          admin: {
            description:
              'Optional. Takes the code’s percentage off the net total, up to its limit. Checked again when you save and when you send the bill.',
          },
        },
        {
          name: 'discount',
          type: 'group',
          admin: { hidden: true },
          fields: [
            { name: 'code', type: 'text' },
            { name: 'percent', type: 'number' },
            { name: 'maxAmount', type: 'number' },
            { name: 'amount', type: 'number', defaultValue: 0 },
          ],
        },
        {
          name: 'vatMode',
          label: 'VAT',
          type: 'select',
          required: true,
          defaultValue: 'shop',
          access: lockedOnceSent,
          options: [
            { label: 'Use shop VAT rate', value: 'shop' },
            { label: '19 % VAT', value: 'standard' },
            { label: '0 % VAT', value: 'zero' },
            {
              label: 'No VAT: reverse charge (business customer in another EU country)',
              value: 'reverse_charge',
            },
          ],
          admin: {
            description: 'Applies to every line on this bill. Sending fixes the rate and amounts.',
          },
        },
        { name: 'subtotal', type: 'number', defaultValue: 0, admin: { hidden: true } },
        { name: 'vatRate', type: 'number', admin: { hidden: true } },
        { name: 'vat', type: 'number', defaultValue: 0, admin: { hidden: true } },
        {
          name: 'total',
          type: 'number',
          defaultValue: 0,
          admin: {
            ...readOnly,
            components: {
              Field: '/components/admin/bill-summary',
              Cell: '/components/admin/money-cell',
            },
          },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Invoice and payments received',
      admin: { initCollapsed: true },
      fields: [
        {
          name: 'invoiceNumber',
          type: 'text',
          hooks: onDuplicate(() => null),
          admin: {
            description:
              'The number of the real invoice from the invoicing tool. The customer sees it.',
          },
        },
        {
          type: 'row',
          fields: [
            readOnlyMoneyField('amountPaid', 'Paid'),
            readOnlyMoneyField('balanceDue', 'Balance due'),
            readOnlyMoneyField('amountRefunded', 'Refunded'),
          ],
        },
        {
          name: 'manualPayments',
          labels: { singular: 'Payment', plural: 'Payments' },
          label: 'Payments outside Stripe',
          type: 'array',
          hooks: onDuplicate(() => []),
          admin: { description: 'For example a bank transfer. Updates the balance when saved.' },
          fields: [
            {
              type: 'row',
              fields: [
                moneyField('amount', { label: 'Amount (gross)' }),
                {
                  name: 'method',
                  type: 'select',
                  required: true,
                  defaultValue: 'bank_transfer',
                  options: [
                    { label: 'Bank transfer', value: 'bank_transfer' },
                    { label: 'Other', value: 'other' },
                  ],
                },
                {
                  name: 'date',
                  type: 'date',
                  required: true,
                  defaultValue: () => new Date().toISOString(),
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'issueInvoice',
                  label: 'Issue invoice',
                  type: 'checkbox',
                  defaultValue: false,
                  admin: {
                    description:
                      'Tick and save when the amount and date are right. The invoice is final; the row is then locked.',
                  },
                },
                {
                  name: 'invoice',
                  type: 'relationship',
                  relationTo: 'invoices',
                  admin: { readOnly: true, condition: (_, row) => Boolean(row?.invoice) },
                },
                { name: 'testMode', type: 'checkbox', admin: { hidden: true } },
              ],
            },
            {
              name: 'note',
              label: 'Internal payment note',
              type: 'text',
              access: { read: isAdminField, update: isAdminField },
            },
          ],
        },
      ],
    },
    {
      name: 'invoiceStatus',
      type: 'ui',
      admin: { components: { Field: '/components/admin/invoice-status' } },
    },
    {
      name: 'invoices',
      label: 'Invoices',
      type: 'join',
      collection: 'invoices',
      on: 'bill',
      access: { read: isAdminField },
      admin: { allowCreate: false, defaultColumns: ['number', 'kind', 'amount', 'issuedAt'] },
    },
    {
      type: 'collapsible',
      label: 'Stripe activity and billing address',
      admin: {
        initCollapsed: true,
        condition: (data) => Boolean(data?.payments?.length || data?.billing?.name),
      },
      fields: [
        {
          name: 'payments',
          label: 'Checkout attempts',
          type: 'array',
          admin: {
            ...readOnly,
            initCollapsed: true,
            description: 'Expand an attempt to see its status, amount and Stripe references.',
            components: {
              RowLabel: rowLabel(['status'], 'Attempt', {
                options: {
                  open: 'Open checkout',
                  pending: 'Processing',
                  paid: 'Paid',
                  failed: 'Failed',
                  expired: 'Expired',
                },
              }),
            },
          },
          fields: [
            {
              name: 'status',
              type: 'select',
              required: true,
              options: ['open', 'pending', 'paid', 'failed', 'expired'],
            },
            {
              name: 'amount',
              label: 'Checkout amount',
              type: 'number',
              required: true,
              admin: storedEuroAmount,
            },
            {
              name: 'refunded',
              label: 'Refunded amount',
              type: 'number',
              defaultValue: 0,
              admin: storedEuroAmount,
            },
            { name: 'checkoutSessionId', type: 'text', index: true },
            { name: 'checkoutUrl', type: 'text' },
            { name: 'expiresAt', type: 'date' },
            { name: 'paymentIntentId', type: 'text', index: true },
            { name: 'paidAt', type: 'date' },
          ],
        },
        {
          name: 'billing',
          type: 'group',
          admin: { ...readOnly, description: 'From the Stripe payment page.' },
          fields: [
            { name: 'name', type: 'text' },
            { name: 'company', type: 'text' },
            { name: 'line1', type: 'text' },
            { name: 'line2', type: 'text' },
            { name: 'postalCode', type: 'text' },
            { name: 'city', type: 'text' },
            { name: 'country', type: 'text' },
            { name: 'vatId', type: 'text' },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Bill history',
      admin: { initCollapsed: true },
      fields: [
        { name: 'sentAt', type: 'date', admin: readOnly },
        { name: 'cancelledAt', type: 'date', admin: readOnly },
        {
          name: 'locale',
          label: 'Checkout language',
          type: 'select',
          defaultValue: 'de',
          options: ['de', 'en'],
          admin: {
            ...readOnly,

            description: 'The page language of the last payment (Stripe page and emails).',
          },
        },
        { name: 'termsAcceptedAt', type: 'date', admin: readOnly },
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
      label: 'Bill status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      hooks: onDuplicate(() => 'draft'),
      options: [
        { label: 'Draft — private', value: 'draft' },
        { label: 'Sent — visible to customer', value: 'sent' },
        { label: 'Cancelled — payment closed', value: 'cancelled' },
      ],
      admin: {
        position: 'sidebar',
        components: { Field: '/components/admin/bill-status-field' },
      },
    },
    {
      name: 'paymentStatus',
      label: 'Payment status',
      type: 'select',
      defaultValue: 'unpaid',
      options: [
        { label: 'Unpaid', value: 'unpaid' },
        { label: 'Partly paid', value: 'deposit_paid' },
        { label: 'Paid', value: 'paid' },
        { label: 'Refunded', value: 'refunded' },
        { label: 'Partly refunded', value: 'partially_refunded' },
      ],
      admin: {
        ...readOnly,
        position: 'sidebar',
        description: 'Updated by Stripe and recorded payments.',
      },
    },
    {
      name: 'stripeLinks',
      type: 'ui',
      admin: { position: 'sidebar', components: { Field: '/components/admin/stripe-link' } },
    },
  ],
}
