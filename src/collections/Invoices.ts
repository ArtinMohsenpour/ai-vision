import {
  APIError,
  type Access,
  type CollectionBeforeChangeHook,
  type CollectionConfig,
} from 'payload'

import { hasGrantedCustomerSession } from '@/access/customer-session'
import { storedEuroAmount } from '@/fields/money'
import { ADMIN_GROUPS } from '@/lib/cms'
import type { Invoice } from '@/payload-types'

/** The admin reads every invoice; a customer only their own, through a granted website session. */
const readInvoices: Access = async ({ req }) => {
  const { user } = req
  if (user?.collection === 'users') return true
  if (user?.collection !== 'customers' || user._verified !== true || user.suspended) return false
  return (await hasGrantedCustomerSession(req)) ? { customer: { equals: user.id } } : false
}

const nobody: Access = () => false

/**
 * Issued invoices never change (GoBD). The only update allowed is the system storing the PDF's
 * file name and checksum once, after the invoice was created.
 */
const keepIssuedInvoice: CollectionBeforeChangeHook<Invoice> = ({
  data,
  operation,
  originalDoc,
}) => {
  if (operation === 'create') {
    if (Boolean(data.order) === Boolean(data.bill))
      throw new APIError('An invoice belongs to exactly one order or bill.', 400)
    return data
  }
  // `data` may hold the whole document or only the changed fields: compare values, not keys.
  const changed = Object.entries(data).some(
    ([key, value]) =>
      !IGNORED.has(key) && normalized(value) !== normalized(originalDoc?.[key as keyof Invoice]),
  )
  const pdfEmpty = !originalDoc?.pdf?.sha256
  if (changed || !pdfEmpty || !data.pdf?.sha256)
    throw new APIError('Issued invoices cannot be changed.', 400)
  return { ...originalDoc, pdf: data.pdf } as Invoice
}

const IGNORED = new Set(['pdf', 'id', 'createdAt', 'updatedAt'])

/** Relationships compare by ID, whether populated or not; empty is empty, null or missing. */
const normalized = (value: unknown): string =>
  value == null
    ? 'null'
    : JSON.stringify(value, (_key, entry: unknown) =>
        entry && typeof entry === 'object' && 'id' in entry && 'createdAt' in entry
          ? (entry as { id: unknown }).id
          : entry,
      )

const readOnly = { readOnly: true } as const

/**
 * Official invoices, one per payment of an order or bill (docs/superpowers/specs/
 * 2026-12-07-invoices-design.md). Only the system creates them; nobody edits or deletes them.
 */
export const Invoices: CollectionConfig = {
  slug: 'invoices',
  labels: { singular: 'Invoice', plural: 'Invoices' },
  admin: {
    group: ADMIN_GROUPS.sales,
    useAsTitle: 'number',
    defaultColumns: ['number', 'kind', 'customer', 'amount', 'issuedAt', 'testMode'],
    description:
      'Created automatically for every payment. Issued invoices are kept unchanged for 8 years and cannot be edited or deleted.',
  },
  access: {
    read: readInvoices,
    create: nobody,
    update: nobody,
    delete: nobody,
  },
  hooks: { beforeChange: [keepIssuedInvoice] },
  fields: [
    {
      name: 'download',
      type: 'ui',
      admin: { position: 'sidebar', components: { Field: '/components/admin/invoice-download' } },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'number',
          type: 'text',
          required: true,
          unique: true,
          index: true,
          admin: readOnly,
        },
        {
          name: 'kind',
          type: 'select',
          required: true,
          options: [
            { label: 'Invoice', value: 'invoice' },
            { label: 'Advance invoice', value: 'deposit' },
            { label: 'Final invoice', value: 'final' },
          ],
          admin: readOnly,
        },
        {
          name: 'amount',
          label: 'Amount (gross)',
          type: 'number',
          required: true,
          admin: { ...storedEuroAmount, description: 'This payment.' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'issuedAt', label: 'Invoice date', type: 'date', required: true, admin: readOnly },
        { name: 'paidAt', label: 'Paid on', type: 'date', required: true, admin: readOnly },
        {
          name: 'paymentMethod',
          type: 'select',
          required: true,
          options: [
            { label: 'Stripe', value: 'stripe' },
            { label: 'Bank transfer', value: 'bank_transfer' },
            { label: 'Other', value: 'other' },
          ],
          admin: readOnly,
        },
      ],
    },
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
        { name: 'order', type: 'relationship', relationTo: 'orders', index: true, admin: readOnly },
        { name: 'bill', type: 'relationship', relationTo: 'bills', index: true, admin: readOnly },
      ],
    },
    {
      name: 'paymentKey',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { ...readOnly, description: 'The payment this invoice is for.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'locale',
          label: 'Language',
          type: 'select',
          required: true,
          defaultValue: 'de',
          options: ['de', 'en'],
          admin: readOnly,
        },
        {
          name: 'testMode',
          label: 'Test invoice',
          type: 'checkbox',
          defaultValue: false,
          admin: { ...readOnly, description: 'Issued while Stripe ran in test mode. Not valid.' },
        },
      ],
    },
    {
      name: 'data',
      type: 'json',
      required: true,
      admin: {
        ...readOnly,
        description: 'Everything printed on the invoice, as issued.',
        components: { Field: '/components/admin/json-view' },
      },
    },
    {
      name: 'pdf',
      label: 'PDF file',
      type: 'group',
      admin: readOnly,
      fields: [
        { name: 'fileName', type: 'text' },
        { name: 'sha256', label: 'SHA-256', type: 'text' },
        { name: 'size', type: 'number' },
        { name: 'renderedAt', type: 'date' },
      ],
    },
  ],
}
