import type { GlobalAfterChangeHook, GlobalBeforeChangeHook, GlobalConfig } from 'payload'

import { anyone, isAdmin, isAdminField } from '@/access'
import { revalidateGlobal } from '@/hooks/revalidate'
import { ADMIN_GROUPS } from '@/lib/cms'
import { issueMissingInvoices } from '@/lib/invoices/issue'
import { missingSellerFields } from '@/lib/invoices/seller'
import { deferAfterCommit } from '@/lib/shop/defer'
import type { ShopSetting } from '@/payload-types'

/**
 * "Invoicing started" is set once, when the required Invoice details are first complete; older
 * payments are never invoiced afterwards. Only the system may change it.
 */
const markInvoicingStart: GlobalBeforeChangeHook = ({ data, originalDoc, req }) => {
  const stored = (originalDoc as ShopSetting | undefined)?.invoice?.invoicingSince ?? null
  const incoming = (data as Partial<ShopSetting>).invoice
  if (req.context.shopSystem === true && incoming?.invoicingSince !== undefined) return data
  const details = { ...(originalDoc as ShopSetting | undefined)?.invoice, ...incoming }
  const since = stored ?? (missingSellerFields(details).length ? null : new Date().toISOString())
  return { ...data, invoice: { ...incoming, invoicingSince: since } }
}

/** After the settings are saved: invoices that were waiting for them (Invoice details, § 19). */
const createWaitingInvoices: GlobalAfterChangeHook = async ({ doc, req }) => {
  await deferAfterCommit(async () => {
    const { issued } = await issueMissingInvoices(req.payload)
    if (issued)
      req.payload.logger.info(`Created ${issued} missing invoice(s) after a settings change`)
  }, req.payload.logger)
  return doc
}

/** Shop-wide settings: VAT, the price note, owner notifications and the ordering switch. */
export const ShopSettings: GlobalConfig = {
  slug: 'shop-settings',
  label: 'Shop settings',
  admin: {
    group: ADMIN_GROUPS.sales,
    description: 'Applies to every service. Prices on the website are always net.',
  },
  access: { read: anyone, update: isAdmin },
  hooks: {
    beforeChange: [markInvoicingStart],
    afterChange: [revalidateGlobal, createWaitingInvoices],
  },
  endpoints: [
    {
      // "Create missing invoices" in the admin.
      path: '/create-missing-invoices',
      method: 'post',
      handler: async (req) => {
        if (req.user?.collection !== 'users')
          return Response.json({ error: 'Forbidden' }, { status: 403 })
        return Response.json(await issueMissingInvoices(req.payload))
      },
    },
  ],
  fields: [
    {
      name: 'orderingEnabled',
      label: 'Online ordering is open',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Off hides every order button and blocks checkout. Quote links stay visible.',
      },
    },
    {
      name: 'vatRate',
      label: 'VAT',
      type: 'select',
      required: true,
      defaultValue: '0',
      options: [
        { label: '0 % (small business, §19 UStG)', value: '0' },
        { label: '19 %', value: '19' },
      ],
      admin: {
        description:
          'Added on top of net prices at checkout. Every customer pays the same. The pricing table follows this setting; if you change it, also update the VAT texts on the Pricing page (advantages and FAQ).',
      },
    },
    {
      name: 'priceNote',
      type: 'text',
      localized: true,
      maxLength: 200,
      admin: {
        description: 'Shown under totals, e.g. "All prices net plus 19% VAT" or the §19 UStG note.',
      },
    },
    {
      name: 'orderNotificationEmail',
      label: 'Order notification email',
      type: 'email',
      access: { read: isAdminField, update: isAdminField },
      admin: { description: 'Where new paid orders are announced.' },
    },
    {
      name: 'invoice',
      label: 'Invoice details',
      type: 'group',
      access: { read: isAdminField, update: isAdminField },
      admin: {
        description:
          'Printed on every invoice. Invoices are created only when the required details are filled in. Never shown on the website.',
      },
      fields: [
        {
          name: 'legalName',
          label: 'Legal name',
          type: 'text',
          maxLength: 120,
          admin: { description: 'For example "Rheino – Inhaber Max Mustermann".' },
        },
        {
          type: 'row',
          fields: [
            { name: 'street', type: 'text', maxLength: 120 },
            { name: 'postalCode', label: 'Postal code', type: 'text', maxLength: 12 },
            { name: 'city', type: 'text', maxLength: 80 },
            { name: 'country', type: 'text', maxLength: 60, defaultValue: 'Deutschland' },
          ],
        },
        {
          type: 'row',
          fields: [
            { name: 'email', type: 'email' },
            { name: 'phone', type: 'text', maxLength: 40 },
            { name: 'website', type: 'text', maxLength: 120 },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'taxNumber',
              label: 'Tax number (Steuernummer)',
              type: 'text',
              maxLength: 40,
            },
            { name: 'vatId', label: 'VAT ID (USt-IdNr.)', type: 'text', maxLength: 20 },
          ],
        },
        {
          name: 'smallBusiness',
          label: 'Small business under § 19 UStG',
          type: 'checkbox',
          defaultValue: true,
          admin: {
            description:
              'On: invoices say that no VAT is charged. An invoice whose VAT does not match this setting is not created.',
          },
        },
        {
          type: 'row',
          fields: [
            { name: 'bankName', label: 'Bank', type: 'text', maxLength: 80 },
            { name: 'iban', label: 'IBAN', type: 'text', maxLength: 42 },
            { name: 'bic', label: 'BIC', type: 'text', maxLength: 11 },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'numberPrefix',
              label: 'Number prefix',
              type: 'text',
              defaultValue: 'RE',
              validate: (value: string | null | undefined) =>
                !value || /^[A-Z]{1,6}$/.test(value) ? true : 'Use 1–6 capital letters, e.g. RE.',
              admin: { description: 'Invoice numbers look like RE-2026-0001.' },
            },
            {
              name: 'firstNumber',
              label: 'First number',
              type: 'number',
              defaultValue: 1,
              min: 1,
              validate: (value: number | number[] | null | undefined) =>
                value == null ||
                (typeof value === 'number' && Number.isSafeInteger(value) && value >= 1)
                  ? true
                  : 'Enter a whole number from 1.',
              admin: {
                description:
                  'Only for the very first real invoice, e.g. to continue from your previous tool. Later years start at 1.',
              },
            },
          ],
        },
        {
          name: 'footerNote',
          label: 'Footer note',
          type: 'text',
          maxLength: 160,
          admin: { description: 'Optional, e.g. "Vielen Dank für Ihr Vertrauen."' },
        },
        {
          name: 'invoicingSince',
          label: 'Invoicing started',
          type: 'date',
          admin: {
            readOnly: true,
            description:
              'Set when the required details were first complete. Older payments are never invoiced afterwards.',
          },
        },
        {
          name: 'createMissingInvoices',
          type: 'ui',
          admin: { components: { Field: '/components/admin/create-missing-invoices' } },
        },
      ],
    },
  ],
}
