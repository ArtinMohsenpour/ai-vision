import { after } from 'next/server'
import {
  APIError,
  type Access,
  type CollectionBeforeChangeHook,
  type CollectionConfig,
} from 'payload'

import { isAdmin, isAdminField } from '@/access'
import { hasGrantedCustomerSession } from '@/access/customer-session'
import { maintenanceBillingField } from '@/fields/maintenance-billing'
import { moneyField, readOnlyMoneyField, storedEuroAmount } from '@/fields/money'
import { rowLabel } from '@/fields/row-label'
import { ADMIN_GROUPS } from '@/lib/cms'
import { deferAfterCommit } from '@/lib/shop/defer'
import { startAuthorizedProjectMaintenance } from '@/lib/shop/automatic-project-maintenance'
import { sendBalanceRequestEmail } from '@/lib/shop/email'
import { lockMaintenance, maintenanceCanStart, maintenanceIsOpen } from '@/lib/shop/maintenance'
import { maintenanceAdminEndpoint } from '@/lib/shop/maintenance-admin'
import { guardInvoicedDelete, guardTransferRows, issueInvoices } from '@/lib/invoices/issue'
import { documentNumber } from '@/lib/shop/numbering'
import { paymentState } from '@/lib/shop/payment-state'
import type { PaymentEntry } from '@/lib/shop/types'

const readOrders: Access = async ({ req }) => {
  const { user } = req
  if (user?.collection === 'users') return true
  if (user?.collection !== 'customers' || user._verified !== true || user.suspended) return false
  return (await hasGrantedCustomerSession(req)) ? { customer: { equals: user.id } } : false
}

// Written only by checkout and Stripe webhooks (context.shopSystem), never through the admin.
const SYSTEM_FIELDS = [
  'number',
  'customer',
  'locale',
  'snapshot',
  'payments',
  'billing',
  'termsAcceptedAt',
  'maintenanceBilling',
  'projectLabel',
  'discountCode',
] as const

const keepSystemFieldsAndDerivePayments: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  if (operation === 'update' && originalDoc && !req.context.shopSystem) {
    for (const key of SYSTEM_FIELDS) data[key] = originalDoc[key]
  }
  const pick = <K extends string>(key: K) => (key in data ? data[key] : originalDoc?.[key])
  // Invoiced bank transfers stay as they are (also when an older version is restored).
  if ('manualPayments' in data || originalDoc?.manualPayments?.length)
    data.manualPayments = await guardTransferRows(req, {
      incoming: pick('manualPayments'),
      stored: originalDoc?.manualPayments,
      billing: pick('billing'),
      customer: pick('customer'),
      collection: 'orders',
    })
  if (pick('number') && (!originalDoc?.projectLabel || pick('number') !== originalDoc.number)) {
    const owner = pick('customer')
    const customer = await req.payload.findByID({
      collection: 'customers',
      id: typeof owner === 'object' ? owner.id : owner,
      req,
      depth: 0,
      select: { firstName: true, lastName: true },
    })
    data.projectLabel = [
      pick('number'),
      pick('snapshot')?.serviceTitle,
      [customer.firstName, customer.lastName].filter(Boolean).join(' '),
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const payments = ((pick('payments') ?? []) as PaymentEntry[]).map((payment) => ({
    kind: payment.kind,
    status: payment.status,
    amount: payment.amount ?? 0,
    refunded: payment.refunded ?? 0,
  }))
  const manual = ((pick('manualPayments') ?? []) as { amount?: number | null }[]).map(
    (payment) => ({ amount: payment.amount ?? 0 }),
  )
  const total = (pick('snapshot') as { total?: number } | undefined)?.total ?? 0
  const state = paymentState(total, payments, manual)
  Object.assign(data, state)

  if (state.paymentStatus !== 'unpaid' && pick('status') === 'awaiting_payment') data.status = 'new'
  if (
    pick('balanceRequested') === true &&
    originalDoc?.balanceRequested !== true &&
    state.paymentStatus === 'deposit_paid' &&
    !pick('balanceRequestedAt')
  ) {
    data.balanceRequestedAt = new Date().toISOString()
    req.context.sendBalanceRequest = true
  }
  return data
}

const readOnly = { readOnly: true } as const

/** Orders with a price snapshot. Created by checkout; payments are confirmed by Stripe webhooks. */
export const Orders: CollectionConfig = {
  slug: 'orders',
  admin: {
    group: ADMIN_GROUPS.sales,
    useAsTitle: 'projectLabel',
    defaultColumns: ['number', 'customer', 'paymentStatus', 'status', 'balanceDue', 'createdAt'],
    description:
      'Created when a customer starts checkout. Payments are confirmed by Stripe. Edit the work status, request the remaining balance, record bank transfers and keep notes.',
  },
  access: {
    read: readOrders,
    // Versions hold every order's billing details; without this Payload lets any logged-in user read them.
    readVersions: isAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  endpoints: [maintenanceAdminEndpoint('order')],
  // An order's payments and invoices belong to it alone; a copy would invoice the same money twice.
  disableDuplicate: true,
  versions: { maxPerDoc: 25 },
  hooks: {
    beforeOperation: [
      async ({ operation, args, req }) => {
        if (operation === 'update' && 'id' in args && args.id && !req.context.shopSystem)
          await lockMaintenance(req, Number(args.id))
      },
    ],
    beforeChange: [keepSystemFieldsAndDerivePayments],
    beforeDelete: [
      async ({ id, req }) => {
        await lockMaintenance(req, Number(id))
        await guardInvoicedDelete(req, 'order', id)
        const order = await req.payload.findByID({ collection: 'orders', id, req, depth: 0 })
        const status = order.maintenanceBilling?.status
        if (status === 'checkout' || maintenanceIsOpen(status)) {
          throw new APIError(
            'Wait for maintenance checkout to expire or the subscription to end before deleting this order.',
            409,
          )
        }
      },
    ],
    afterChange: [
      // Invoices for payments confirmed or transfers ticked in this change, in its transaction.
      async ({ doc, previousDoc, req }) =>
        (await issueInvoices(req, { type: 'order', doc }, previousDoc)).doc,
      ({ doc, previousDoc, req }) => {
        if (
          !req.context.shopSystem &&
          doc.maintenanceBilling?.status === 'authorized' &&
          maintenanceCanStart(doc) &&
          (!previousDoc || !maintenanceCanStart(previousDoc))
        ) {
          try {
            after(async () => {
              try {
                await startAuthorizedProjectMaintenance(req.payload, doc.id)
              } catch (error) {
                req.payload.logger.error(
                  { err: error, order: doc.id },
                  'Automatic maintenance could not start',
                )
              }
            })
          } catch {
            // The account can recover an eligible authorization after an update made outside Next.js.
          }
        }
        return doc
      },
      async ({ doc, req }) => {
        if (req.context.sendBalanceRequest !== true) return doc
        req.context.sendBalanceRequest = false
        await deferAfterCommit(() => sendBalanceRequestEmail(req.payload, doc), req.payload.logger)
        return doc
      },
      async ({ doc, operation, req }) => {
        if (operation !== 'create' || doc.number) return doc
        const number = documentNumber('R', doc.createdAt, doc.id)
        const updated = await req.payload.update({
          collection: 'orders',
          id: doc.id,
          data: { number },
          overrideAccess: true,
          context: { shopSystem: true },
          req,
        })
        return { ...doc, number, projectLabel: updated.projectLabel }
      },
    ],
  },
  fields: [
    { name: 'projectLabel', type: 'text', admin: { hidden: true }, access: { read: isAdminField } },
    {
      type: 'collapsible',
      label: 'Order overview',
      fields: [
        {
          name: 'customer',
          type: 'relationship',
          relationTo: 'customers',
          required: true,
          index: true,
          admin: readOnly,
        },
        {
          type: 'row',
          fields: [
            {
              name: 'status',
              label: 'Work status',
              admin: {
                description:
                  'Update this as work progresses. Customers see the status in their account.',
              },
              type: 'select',
              required: true,
              defaultValue: 'awaiting_payment',
              options: [
                { label: 'Awaiting payment', value: 'awaiting_payment' },
                { label: 'New', value: 'new' },
                { label: 'In progress', value: 'in_progress' },
                { label: 'Delivered', value: 'delivered' },
                { label: 'Completed', value: 'completed' },
                { label: 'Cancelled', value: 'cancelled' },
              ],
            },
            {
              name: 'paymentStatus',
              type: 'select',
              defaultValue: 'unpaid',
              options: [
                { label: 'Unpaid', value: 'unpaid' },
                { label: 'Deposit paid', value: 'deposit_paid' },
                { label: 'Paid', value: 'paid' },
                { label: 'Refunded', value: 'refunded' },
                { label: 'Partially refunded', value: 'partially_refunded' },
              ],
              admin: {
                ...readOnly,
                description:
                  'Calculated from confirmed Stripe payments and payments you record here.',
              },
            },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Balance and payments',
      fields: [
        {
          type: 'row',
          fields: [
            readOnlyMoneyField('amountPaid', 'Paid'),
            readOnlyMoneyField('balanceDue', 'Balance due'),
            readOnlyMoneyField('amountRefunded', 'Refunded'),
          ],
        },
        {
          name: 'balanceRequested',
          label: 'Request remaining balance',
          type: 'checkbox',
          defaultValue: false,
          admin: {
            description:
              'After a deposit is paid, select this and save to show the balance in Open payments and email the customer a payment link.',
          },
        },
        {
          name: 'balanceRequestedAt',
          label: 'Balance first requested',
          type: 'date',
          admin: { ...readOnly, condition: (data) => Boolean(data?.balanceRequestedAt) },
        },
        {
          name: 'manualPayments',
          labels: { singular: 'Payment', plural: 'Payments' },
          label: 'Payments outside Stripe',
          type: 'array',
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
      type: 'collapsible',
      label: 'What the customer ordered',
      admin: { initCollapsed: true },
      fields: [
        {
          name: 'snapshot',
          label: 'Agreed package and prices',
          type: 'group',
          admin: {
            ...readOnly,
            description: 'These selections and prices were saved when the customer checked out.',
          },
          fields: [
            { name: 'serviceId', admin: { hidden: true }, type: 'number' },
            { name: 'serviceSlug', admin: { hidden: true }, type: 'text' },
            // Set instead of the service for a product with a one-off price.
            { name: 'productId', admin: { hidden: true }, type: 'number' },
            {
              type: 'row',
              fields: [
                { name: 'serviceTitle', label: 'Service or product', type: 'text' },
                { name: 'baseName', label: 'Package', type: 'text' },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'basePrice',
                  label: 'Package price (net)',
                  type: 'number',
                  admin: storedEuroAmount,
                },
                { name: 'baseDays', label: 'Package delivery (days)', type: 'number' },
              ],
            },
            {
              name: 'extras',
              admin: {
                initCollapsed: true,
                components: { RowLabel: rowLabel(['title'], 'Extra') },
              },
              type: 'array',
              fields: [
                { name: 'extraId', admin: { hidden: true }, type: 'text' },
                { name: 'title', type: 'text' },
                { name: 'price', type: 'number', admin: storedEuroAmount },
                { name: 'days', type: 'number' },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'subtotal',
                  label: 'Subtotal (net)',
                  type: 'number',
                  admin: storedEuroAmount,
                },
                { name: 'vatRate', label: 'VAT rate (%)', type: 'number' },
                { name: 'vat', label: 'VAT amount', type: 'number', admin: storedEuroAmount },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'total',
                  label: 'Order total (gross)',
                  type: 'number',
                  admin: storedEuroAmount,
                  required: true,
                },
                { name: 'depositPercent', label: 'Deposit (%)', type: 'number' },
                {
                  name: 'depositNet',
                  label: 'Deposit (net)',
                  type: 'number',
                  admin: storedEuroAmount,
                },
              ],
            },
            {
              name: 'discount',
              label: 'Discount code',
              type: 'group',
              admin: {
                condition: (_, siblingData) => Boolean(siblingData?.discount?.code),
                description:
                  'Taken off the net subtotal before VAT and the deposit. Maintenance and hosting are never discounted.',
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    { name: 'code', type: 'text' },
                    { name: 'percent', label: 'Discount (%)', type: 'number' },
                    {
                      name: 'maxAmount',
                      label: 'Limit (net)',
                      type: 'number',
                      admin: storedEuroAmount,
                    },
                    {
                      name: 'amount',
                      label: 'Discount (net)',
                      type: 'number',
                      admin: storedEuroAmount,
                    },
                  ],
                },
              ],
            },
            { name: 'deliveryDays', label: 'Total delivery (days)', type: 'number' },
            {
              name: 'answers',
              label: 'Customer selections',
              type: 'array',
              admin: {
                initCollapsed: true,
                components: { RowLabel: rowLabel(['question'], 'Answer') },
                description:
                  'Answers to the order questions. One-off prices are part of this order; recurring prices are billed after launch.',
              },
              fields: [
                { name: 'questionId', admin: { hidden: true }, type: 'text' },
                { name: 'question', type: 'text' },
                { name: 'answerId', admin: { hidden: true }, type: 'text' },
                { name: 'answer', type: 'text' },
                {
                  name: 'price',
                  label: 'One-off price (net)',
                  type: 'number',
                  admin: storedEuroAmount,
                },
                { name: 'days', type: 'number' },
                {
                  name: 'recurringPrice',
                  label: 'Recurring price (net)',
                  type: 'number',
                  admin: storedEuroAmount,
                },
                {
                  name: 'recurringInterval',
                  type: 'select',
                  options: [
                    { label: 'per month', value: 'month' },
                    { label: 'per year', value: 'year' },
                  ],
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'hostingMonthly',
                  label: 'Monthly hosting and domain (net)',
                  type: 'number',
                  admin: {
                    ...storedEuroAmount,
                    description: 'Included in the project’s automatic monthly subscription.',
                  },
                },
                {
                  name: 'hostingYearly',
                  label: 'Annual hosting and domain (net)',
                  type: 'number',
                  admin: {
                    ...storedEuroAmount,
                    description:
                      'Create a manual payment request under Shop → Bills for each year of service.',
                  },
                },
              ],
            },
            {
              name: 'maintenanceBasicOffer',
              type: 'number',
              admin: {
                ...storedEuroAmount,
                description: 'Basic monthly price with the selected extras.',
              },
            },
            {
              name: 'maintenancePlusOffer',
              type: 'number',
              admin: { ...storedEuroAmount, description: 'Plus monthly price for this project.' },
            },
            {
              name: 'maintenancePlan',
              type: 'select',
              options: [
                { label: 'No maintenance', value: 'none' },
                { label: 'Maintenance', value: 'basic' },
                { label: 'Maintenance Plus', value: 'plus' },
              ],
              admin: {
                description:
                  'Chosen at checkout. Billed monthly after launch, not charged with this order.',
              },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'maintenanceMonthly',
                  label: 'Maintenance per month (net)',
                  type: 'number',
                  admin: storedEuroAmount,
                },
                {
                  name: 'maintenancePlusHours',
                  label: 'Free hours a month (Plus)',
                  type: 'number',
                },
              ],
            },
          ],
        },
        {
          name: 'discountCode',
          label: 'Discount code used',
          type: 'relationship',
          relationTo: 'discount-codes',
          index: true,
          access: { read: isAdminField },
          admin: {
            ...readOnly,
            condition: (data) => Boolean(data?.discountCode),
          },
        },
      ],
    },
    maintenanceBillingField(),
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
      on: 'order',
      access: { read: isAdminField },
      admin: { allowCreate: false, defaultColumns: ['number', 'kind', 'amount', 'issuedAt'] },
    },
    {
      type: 'collapsible',
      label: 'Stripe records and billing address',
      admin: { initCollapsed: true },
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
              name: 'kind',
              type: 'select',
              required: true,
              options: ['full', 'deposit', 'balance'],
            },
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
        {
          name: 'stripeLinks',
          type: 'ui',
          admin: { components: { Field: '/components/admin/stripe-link' } },
        },
        { name: 'termsAcceptedAt', type: 'date', admin: readOnly },
        {
          name: 'locale',
          label: 'Checkout language',
          type: 'select',
          defaultValue: 'de',
          options: ['de', 'en'],
          admin: readOnly,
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
      name: 'number',
      label: 'Order number',
      type: 'text',
      unique: true,
      index: true,
      admin: { ...readOnly, position: 'sidebar' },
    },
  ],
}
