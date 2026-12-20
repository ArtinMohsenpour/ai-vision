import {
  APIError,
  type CollectionConfig,
  type RelationshipFieldSingleValidation,
  type Where,
} from 'payload'

import { relationship } from 'payload/shared'

import { isAdmin, isAdminField } from '@/access'
import { ownCustomerRecords } from '@/access/customer-records'
import { maintenanceBillingField } from '@/fields/maintenance-billing'
import { moneyField } from '@/fields/money'
import { ADMIN_GROUPS } from '@/lib/cms'
import { deferAfterCommit } from '@/lib/shop/defer'
import { sendMaintenanceOffer } from '@/lib/shop/maintenance-offer-email'
import { vatRateOf } from '@/lib/shop/config'
import { lockMaintenance, maintenanceIsOpen } from '@/lib/shop/maintenance'
import { maintenanceAdminEndpoint } from '@/lib/shop/maintenance-admin'

const relationId = (value: number | { id: number } | null | undefined) =>
  typeof value === 'object' ? value?.id : value

const customerOrQuote: RelationshipFieldSingleValidation = (value, options) => {
  if (
    (value == null || value === '') &&
    (options.siblingData as { quoteRequest?: unknown }).quoteRequest
  )
    return true
  return relationship(value, options)
}

export const MaintenanceEnrollments: CollectionConfig = {
  slug: 'maintenance-enrollments',
  labels: { singular: 'Maintenance subscription', plural: 'Maintenance subscriptions' },
  admin: {
    group: ADMIN_GROUPS.sales,
    useAsTitle: 'title',
    defaultColumns: [
      'title',
      'customer',
      'monthlyNet',
      'offerStatus',
      'maintenanceBilling.status',
      'maintenanceBilling.renewsAt',
    ],
    description:
      'Assign an existing package or a custom monthly price to a customer. They accept and start payment from their account.',
  },
  access: {
    read: ownCustomerRecords({ offerStatus: { equals: 'sent' } }),
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  endpoints: [maintenanceAdminEndpoint('enrollment')],
  hooks: {
    beforeOperation: [
      async ({ operation, args, req }) => {
        if (operation === 'update' && 'id' in args && args.id && !req.context.maintenanceSystem)
          await lockMaintenance(req, Number(args.id), 'enrollment')
      },
    ],
    beforeValidate: [
      async ({ data, originalDoc, operation, req }) => {
        if (!data || req.context.maintenanceSystem) return data
        if (operation === 'update' && originalDoc?.maintenanceBilling?.consentedAt) {
          for (const field of [
            'customer',
            'plan',
            'title',
            'description',
            'monthlyNet',
            'vatRate',
            'quoteRequest',
            'replacesSubscription',
            'replacesProject',
            'offerStatus',
          ]) {
            data[field] = originalDoc[field]
          }
          return data
        }
        const quoteId = relationId(data.quoteRequest ?? originalDoc?.quoteRequest)
        if (quoteId) {
          const quote = await req.payload.findByID({
            collection: 'quote-requests',
            id: quoteId,
            req,
            depth: 0,
          })
          const owner = relationId(quote.customer)
          const chosen = relationId(data.customer ?? originalDoc?.customer)
          if (chosen && chosen !== owner)
            throw new APIError('The quote request belongs to another customer.', 400)
          data.customer = owner
        }
        const previousSubscription = relationId(
          data.replacesSubscription === undefined
            ? originalDoc?.replacesSubscription
            : data.replacesSubscription,
        )
        const previousProject = relationId(
          data.replacesProject === undefined ? originalDoc?.replacesProject : data.replacesProject,
        )
        if (previousSubscription && previousProject)
          throw new APIError('Choose one maintenance plan to replace.', 400)
        if (previousSubscription || previousProject) {
          const id = previousSubscription || previousProject!
          const previous = previousSubscription
            ? await req.payload.findByID({
                collection: 'maintenance-enrollments',
                id,
                req,
                depth: 0,
              })
            : await req.payload.findByID({ collection: 'orders', id, req, depth: 0 })
          if (
            (previousSubscription && id === originalDoc?.id) ||
            relationId(previous.customer) !== relationId(data.customer ?? originalDoc?.customer) ||
            !previous.maintenanceBilling?.subscriptionId
          )
            throw new APIError(
              'Choose an existing Stripe maintenance subscription for this customer.',
              400,
            )
        }
        const planId = relationId(data.plan ?? originalDoc?.plan)
        if (planId && (operation === 'create' || planId !== relationId(originalDoc?.plan))) {
          const plan = await req.payload.findByID({
            collection: 'maintenance-plans',
            id: planId,
            req,
            depth: 0,
          })
          data.title ||= plan.title
          data.description ||= plan.description
          data.monthlyNet ??= plan.monthlyNet
        }
        if (
          !(data.title ?? originalDoc?.title)?.trim() ||
          !(data.monthlyNet ?? originalDoc?.monthlyNet)
        )
          throw new APIError('Select a package or enter a custom title and monthly price.', 400)
        if (operation === 'create') {
          data.checkoutLocale = req.locale === 'en' ? 'en' : 'de'
          const settings = await req.payload.findGlobal({ slug: 'shop-settings', req, depth: 0 })
          data.vatRate = vatRateOf(settings.vatRate)
        }
        return data
      },
    ],
    beforeChange: [
      ({ data, originalDoc, operation, req }) => {
        if (!req.context.maintenanceSystem) {
          data.maintenanceBilling = originalDoc?.maintenanceBilling ?? null
          data.source = originalDoc?.source ?? 'assigned'
          if (operation === 'update') data.vatRate = originalDoc.vatRate
          data.sentAt = originalDoc?.sentAt ?? null
          if (
            (data.offerStatus ?? originalDoc?.offerStatus ?? 'sent') === 'sent' &&
            (operation === 'create' || originalDoc.offerStatus !== 'sent')
          )
            data.sentAt = new Date().toISOString()
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        if (
          !req.context.maintenanceSystem &&
          !doc.maintenanceBilling?.consentedAt &&
          doc.offerStatus === 'sent' &&
          doc.sentAt &&
          doc.sentAt !== previousDoc?.sentAt
        ) {
          await deferAfterCommit(() => sendMaintenanceOffer(req.payload, doc), req.payload.logger)
        }
        return doc
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        await lockMaintenance(req, Number(id), 'enrollment')
        const record = await req.payload.findByID({
          collection: 'maintenance-enrollments',
          id,
          req,
          depth: 0,
        })
        if (
          record.maintenanceBilling?.status === 'checkout' ||
          maintenanceIsOpen(record.maintenanceBilling?.status)
        )
          throw new APIError(
            'Wait for checkout to expire or maintenance to end before deleting this subscription.',
            409,
          )
      },
    ],
  },
  fields: [
    {
      name: 'customer',
      type: 'relationship',
      relationTo: 'customers',
      required: true,
      validate: customerOrQuote,
      index: true,
    },
    {
      name: 'quoteRequest',
      type: 'relationship',
      relationTo: 'quote-requests',
      index: true,
      admin: {
        description:
          'Optional. Link this offer to a quote request or assign it directly to the customer.',
      },
    },
    {
      name: 'offerStatus',
      type: 'select',
      defaultValue: 'sent',
      required: true,
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Send to customer', value: 'sent' },
        { label: 'Withdraw offer', value: 'withdrawn' },
      ],
      admin: {
        description:
          'Sending shows the offer under Open payments and emails the customer. After Checkout starts, the price and offer status are locked.',
      },
    },
    { name: 'sentAt', type: 'date', admin: { readOnly: true } },
    {
      name: 'replacesSubscription',
      type: 'relationship',
      relationTo: 'maintenance-enrollments',
      index: true,
      admin: {
        description:
          'Optional. The customer can activate this new offer after their previous standalone subscription ends.',
      },
    },
    {
      name: 'replacesProject',
      type: 'relationship',
      relationTo: 'orders',
      index: true,
      filterOptions: ({ siblingData }): Where => {
        const customer = relationId(
          (siblingData as { customer?: number | { id: number } })?.customer,
        )
        const where: Where = { 'maintenanceBilling.subscriptionId': { exists: true } }
        if (customer) where.customer = { equals: customer }
        return where
      },
      admin: {
        description:
          'Optional. Choose this when replacing maintenance that was activated from a project order.',
      },
    },
    {
      name: 'plan',
      type: 'relationship',
      relationTo: 'maintenance-plans',
      index: true,
      admin: {
        description:
          'Optional. Saving fills in any blank title, description and monthly price from this plan.',
      },
    },
    {
      name: 'checkoutLocale',
      type: 'select',
      options: ['de', 'en'],
      defaultValue: 'de',
      admin: { hidden: true },
    },
    {
      name: 'title',
      type: 'text',
      maxLength: 100,
      admin: {
        description: 'For a custom offer, enter a name such as Website maintenance — example.de.',
      },
    },
    {
      name: 'description',
      type: 'textarea',
      maxLength: 600,
      admin: {
        description: 'Optional scope and details shown in the customer portal and offer email.',
      },
    },
    moneyField('monthlyNet', {
      label: 'Monthly price (net)',
      description:
        'The price the customer will see before approving automatic billing. Leave empty to use the selected package price.',
    }),
    { name: 'vatRate', type: 'number', admin: { readOnly: true } },
    {
      name: 'source',
      type: 'select',
      options: ['assigned', 'self'],
      defaultValue: 'assigned',
      admin: { readOnly: true },
      access: { update: isAdminField },
    },
    maintenanceBillingField(),
  ],
}
