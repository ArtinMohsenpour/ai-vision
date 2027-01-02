import { APIError, type CollectionConfig } from 'payload'

import { isAdmin, isAdminField } from '@/access'
import { ownCustomerRecords } from '@/access/customer-records'
import { maintenanceBillingField } from '@/fields/maintenance-billing'
import { storedEuroAmount } from '@/fields/money'
import { ADMIN_GROUPS } from '@/lib/cms'
import { deferAfterCommit } from '@/lib/shop/defer'
import { lockMaintenance, maintenanceIsOpen } from '@/lib/shop/maintenance'
import { maintenanceAdminEndpoint } from '@/lib/shop/maintenance-admin'
import { productReadyEndpoint } from '@/lib/shop/product-admin'
import { sendPackageChanged, sendProductOrdered, sendProductReady } from '@/lib/shop/product-email'

const readOnly = { readOnly: true } as const

/**
 * Written only by checkout, Stripe's webhooks and the actions below (context.maintenanceSystem);
 * a save in the admin keeps every one of them and changes the notes only.
 */
const SYSTEM_FIELDS = [
  'customer',
  'product',
  'title',
  'packageId',
  'packageName',
  'monthlyNet',
  'vatRate',
  'trialMonths',
  'trialCode',
  'needsSetup',
  'readyAt',
  'reminderSentFor',
  'checkoutLocale',
  'termsAcceptedAt',
  'maintenanceBilling',
] as const

/** A customer's subscription to one package of a product, with the price they agreed to. */
export const ProductSubscriptions: CollectionConfig = {
  slug: 'product-subscriptions',
  labels: { singular: 'Product subscription', plural: 'Product subscriptions' },
  admin: {
    group: ADMIN_GROUPS.sales,
    useAsTitle: 'title',
    defaultColumns: [
      'title',
      'packageName',
      'customer',
      'maintenanceBilling.status',
      'readyAt',
      'maintenanceBilling.renewsAt',
    ],
    description:
      'Created when a customer orders a product with a monthly package. Stripe collects the money. Press "Ready" once the product works for the customer.',
  },
  access: {
    read: ownCustomerRecords(),
    create: () => false,
    update: isAdmin,
    delete: isAdmin,
  },
  endpoints: [maintenanceAdminEndpoint('product'), productReadyEndpoint],
  disableDuplicate: true,
  hooks: {
    beforeOperation: [
      async ({ operation, args, req }) => {
        if (operation === 'update' && 'id' in args && args.id && !req.context.maintenanceSystem)
          await lockMaintenance(req, Number(args.id), 'product')
      },
    ],
    beforeChange: [
      ({ data, originalDoc, operation, req }) => {
        if (operation === 'update' && originalDoc && !req.context.maintenanceSystem)
          for (const key of SYSTEM_FIELDS) data[key] = originalDoc[key]
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        if (operation !== 'update') return doc
        // Stripe confirmed the order for the first time.
        if (doc.maintenanceBilling?.subscriptionId && !previousDoc?.maintenanceBilling?.subscriptionId)
          await deferAfterCommit(() => sendProductOrdered(req.payload, doc), req.payload.logger)
        if (doc.readyAt && !previousDoc?.readyAt)
          await deferAfterCommit(() => sendProductReady(req.payload, doc), req.payload.logger)
        if (previousDoc?.packageId && doc.packageId !== previousDoc.packageId)
          await deferAfterCommit(
            () => sendPackageChanged(req.payload, doc, previousDoc.packageName),
            req.payload.logger,
          )
        return doc
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        await lockMaintenance(req, Number(id), 'product')
        const record = await req.payload.findByID({
          collection: 'product-subscriptions',
          id,
          req,
          depth: 0,
        })
        const status = record.maintenanceBilling?.status
        if (status === 'checkout' || maintenanceIsOpen(status))
          throw new APIError(
            'Wait for the checkout to expire or the subscription to end before deleting it.',
            409,
          )
      },
    ],
  },
  fields: [
    {
      type: 'row',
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
          name: 'product',
          type: 'relationship',
          relationTo: 'products',
          index: true,
          admin: readOnly,
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'title', label: 'Ordered as', type: 'text', required: true, admin: readOnly },
        { name: 'packageName', label: 'Package', type: 'text', required: true, admin: readOnly },
      ],
    },
    { name: 'packageId', type: 'text', admin: { hidden: true } },
    {
      type: 'row',
      fields: [
        {
          name: 'monthlyNet',
          label: 'Price per month (net)',
          type: 'number',
          required: true,
          admin: storedEuroAmount,
        },
        { name: 'vatRate', label: 'VAT rate (%)', type: 'number', admin: readOnly },
        { name: 'trialMonths', label: 'Free months', type: 'number', admin: readOnly },
      ],
    },
    {
      name: 'trialCode',
      label: 'Free-month code used',
      type: 'relationship',
      relationTo: 'trial-codes',
      index: true,
      access: { read: isAdminField },
      admin: { ...readOnly, condition: (data) => Boolean(data?.trialCode) },
    },
    {
      name: 'productControls',
      type: 'ui',
      admin: { components: { Field: '/components/admin/product-controls' } },
    },
    { name: 'needsSetup', type: 'checkbox', defaultValue: false, admin: { hidden: true } },
    {
      name: 'readyAt',
      label: 'Ready since',
      type: 'date',
      admin: { ...readOnly, position: 'sidebar' },
    },
    { name: 'reminderSentFor', type: 'date', admin: { hidden: true }, access: { read: isAdminField } },
    {
      name: 'termsAcceptedAt',
      label: 'Terms accepted',
      type: 'date',
      admin: { ...readOnly, position: 'sidebar' },
    },
    {
      name: 'checkoutLocale',
      label: 'Language',
      type: 'select',
      options: ['de', 'en'],
      defaultValue: 'de',
      admin: { ...readOnly, position: 'sidebar' },
    },
    {
      type: 'collapsible',
      label: 'Stripe records',
      admin: { initCollapsed: true },
      fields: [maintenanceBillingField({ label: 'Subscription at Stripe', controls: false })],
    },
    {
      name: 'adminNotes',
      label: 'Internal notes',
      type: 'textarea',
      access: { read: isAdminField, update: isAdminField },
      admin: { description: 'For example the address of the customer’s website. Only you see them.' },
    },
  ],
}
