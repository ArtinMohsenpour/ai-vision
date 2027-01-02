import { sql } from '@payloadcms/db-postgres'
import {
  APIError,
  AuthenticationError,
  type CollectionConfig,
  type CollectionSlug,
  type JoinField,
  type PayloadRequest,
  type Where,
} from 'payload'

import { isAdmin, isAdminField, isAdminOrSelf } from '@/access'
import { hasGrantedCustomerSession } from '@/access/customer-session'
import { ADMIN_GROUPS } from '@/lib/cms'
import { customerEmail } from '@/lib/customer-auth/email'
import { verifyCustomerLogin } from '@/lib/customer-auth/mfa'
import { CUSTOMER_SESSION_SECONDS } from '@/lib/customer-auth/policy'
import {
  advanceCredentialEpoch,
  captureCredentialEpoch,
  grantCustomerSession,
  revokeCustomerSessions,
} from '@/lib/customer-auth/session-grants'
import { authDatabase } from '@/lib/customer-auth/transaction'
import { profileFieldRules } from '@/lib/customer-auth/validation/fields'
import { noteSecurityEvent } from '@/lib/security-log'

const customerRecordAccess: typeof isAdminOrSelf = async (args) =>
  (await hasGrantedCustomerSession(args.req)) ? isAdminOrSelf(args) : false

/**
 * A list of the customer's records in another collection (admin only). The website never reads
 * these: the Customers `beforeOperation` hook skips joins unless an admin reads.
 */
function join(
  name: string,
  collection: CollectionSlug,
  label: string,
  admin: { description?: string; defaultColumns: string[]; allowCreate?: boolean },
): JoinField {
  return {
    name,
    type: 'join',
    collection,
    on: 'customer',
    label,
    defaultSort: '-createdAt',
    access: { read: isAdminField },
    admin,
  }
}

/**
 * Website customer accounts. Customers log in on the website's own pages, never in /admin:
 * payload.config.ts sets `admin.user` to `users`, so a customer session cannot open the admin.
 * Business customers only (§14 BGB): registration requires business confirmation.
 */
export const Customers: CollectionConfig = {
  slug: 'customers',
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'company', 'firstName', 'lastName', 'createdAt', 'suspended'],
    group: ADMIN_GROUPS.customers,
  },
  auth: {
    verify: {
      generateEmailHTML: ({ req, token }) => customerEmail('verify', req, token).html,
      generateEmailSubject: ({ req }) => customerEmail('verify', req).subject,
    },
    forgotPassword: {
      expiration: 30 * 60 * 1000,
      minRequestInterval: 60_000,
      generateEmailHTML: (input) => customerEmail('reset', input?.req, input?.token).html,
      generateEmailSubject: (input) => customerEmail('reset', input?.req).subject,
    },
    useSessions: true,
    tokenExpiration: CUSTOMER_SESSION_SECONDS,
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000,
  },
  access: {
    create: ({ req }) =>
      isAdmin({ req }) ||
      (req.payloadAPI === 'local' && req.context?.customerRegistration === true),
    read: customerRecordAccess,
    update: customerRecordAccess,
    delete: isAdmin,
  },
  // The website actions own customer credentials and their rate limits. Keep CMS CRUD available.
  endpoints: [
    '/login',
    '/logout',
    '/first-register',
    '/refresh-token',
    '/forgot-password',
    '/reset-password',
    '/verify/:id',
  ].map((path) => ({
    path,
    method: 'post' as const,
    handler: () => new Response(null, { status: 404 }),
  })),
  hooks: {
    beforeDelete: [
      async ({ id, req }) => {
        const count = async (
          collection: 'orders' | 'bills' | 'product-subscriptions',
          where: Where,
        ) =>
          (await req.payload.count({ collection, where, overrideAccess: true, req })).totalDocs
        // Orders (and the invoices behind them) must be kept for 8 years.
        if (await count('orders', { customer: { equals: id } }))
          throw new APIError(
            'Customers with orders cannot be deleted. Orders must be kept for 8 years.',
            400,
          )
        // Stripe bills these every month, and its invoices must be kept as well.
        if (
          await count('product-subscriptions', {
            customer: { equals: id },
            'maintenanceBilling.subscriptionId': { exists: true },
          })
        )
          throw new APIError(
            'Customers with a product subscription cannot be deleted. Its invoices must be kept for 8 years.',
            400,
          )
        // Remove an unused bill explicitly in Bills before deleting its customer.
        const everSent: Where = {
          and: [
            { customer: { equals: id } },
            { or: [{ sentAt: { exists: true } }, { status: { not_equals: 'draft' } }] },
          ],
        }
        if (await count('bills', everSent))
          throw new APIError(
            'Customers with sent payment requests cannot be deleted. Review the linked records in Bills.',
            400,
          )
        // A draft that was moved to another customer keeps old versions naming this one, and that
        // column cannot be emptied: those old snapshots go (the bill and its newer versions stay).
        const moved = await authDatabase(req).execute(sql`
          DELETE FROM _bills_v AS version USING bills AS bill
          WHERE version.parent_id = bill.id
            AND version.version_customer_id = ${id}
            AND bill.customer_id <> ${id}
        `)
        if (moved.rowCount)
          req.payload.logger.info(
            `Deleted ${moved.rowCount} old bill version(s) of customer ${id} whose bill now belongs to another customer`,
          )
        // What is left (messages, draft bills and quote requests) goes with the customer, deleted as the
        // system. The bill delete names drafts itself, so a sent bill could never be caught by it.
        const leftovers: {
          collection: 'customer-messages' | 'bills' | 'quote-requests' | 'product-subscriptions'
          where: Where
        }[] = [
          // Messages are updates only; they go with the customer.
          { collection: 'customer-messages', where: { customer: { equals: id } } },
          {
            collection: 'bills',
            where: {
              and: [
                { customer: { equals: id } },
                { status: { equals: 'draft' } },
                { sentAt: { exists: false } },
              ],
            },
          },
          { collection: 'quote-requests', where: { customer: { equals: id } } },
          // Only checkouts that never became a subscription are left (see above).
          { collection: 'product-subscriptions', where: { customer: { equals: id } } },
        ]
        // Passing `context` with `req` replaces `req.context`; the customer delete gets its own back.
        const context = req.context
        try {
          for (const { collection, where } of leftovers) {
            const { errors } = await req.payload.delete({
              collection,
              where,
              depth: 0,
              overrideAccess: true,
              context: { shopSystem: true },
              req,
            })
            if (errors.length) {
              req.payload.logger.error(
                { errors },
                `Could not delete the ${collection} of customer ${id}`,
              )
              throw new APIError(`Could not delete the customer's ${collection}.`, 500)
            }
          }
        } finally {
          req.context = context
        }
      },
    ],
    afterChange: [
      async ({ context, doc, previousDoc, req, operation }) => {
        const passwordChanged = context.customerPasswordChanged === true
        const suspended = doc.suspended && !previousDoc?.suspended
        if (operation === 'update' && (passwordChanged || suspended)) {
          const db = authDatabase(req)
          if (passwordChanged) {
            await db.execute(sql`
              UPDATE customers SET reset_password_token = NULL, reset_password_expiration = NULL
              WHERE id = ${doc.id}
            `)
          }
          await advanceCredentialEpoch(db, doc.id)
          await revokeCustomerSessions(db, doc.id)
          if (suspended)
            await noteSecurityEvent(req.payload, 'customer-suspended', {
              account: `customer ${doc.id}`,
              detail: req.user?.collection === 'users' ? `by admin ${req.user.id}` : undefined,
            })
        }
        return doc
      },
    ],
    beforeLogin: [
      async ({ user, req }) => {
        if (user.suspended) throw new AuthenticationError(req.t)
        // The email reset uses Payload's reset operation but discards its session before commit.
        if (req.payloadAPI === 'local' && req.context.customerRecoveryOnly === true) return user
        await verifyCustomerLogin(req, user.id)
        return user
      },
    ],
    afterLogin: [
      async ({ user, req, token }) => {
        if (req.context.customerRecoveryOnly === true) return user
        if (req.context.customerWebsiteLogin === true)
          await grantCustomerSession(req, user.id, token)
        const afterReauthentication = req.context.customerAfterReauthentication
        if (req.payloadAPI === 'local' && typeof afterReauthentication === 'function') {
          await (afterReauthentication as (req: PayloadRequest, token: string) => Promise<void>)(
            req,
            token,
          )
        }
        return user
      },
    ],
    beforeOperation: [
      async ({ args, req, operation, overrideAccess }) => {
        if (operation === 'login' && typeof args.data.email === 'string')
          await captureCredentialEpoch(req, args.data.email)
        // The related lists (orders, bills, messages, …) are for the admin. Skip their queries on
        // every other read, above all the session check that loads the customer on each request.
        // (The hook's `args` type is shared by every operation; find and findByID take `joins`.)
        if (operation === 'read' && req.user?.collection !== 'users')
          Object.assign(args, { joins: false })
        if (operation !== 'update' && operation !== 'updateByID') return args
        // Filter before Payload reads the password, email or internal auth fields for an update.
        if (!overrideAccess && req.user?.collection === 'customers') {
          const profile = ['firstName', 'lastName', 'company', 'address', 'vatId', 'phone']
          if (req.payloadAPI === 'local' && req.context.customerPasswordChange === true)
            profile.push('password')
          args.data = Object.fromEntries(
            Object.entries(args.data).filter(([key]) => profile.includes(key)),
          )
        }
        // Payload removes the plaintext password before calling afterChange.
        req.context.customerPasswordChanged =
          typeof args.data.password === 'string' && args.data.password.length > 0
        return args
      },
    ],
  },
  // Unnamed tabs only arrange the form: the data keeps its top-level names. Payload shows the
  // sign-in block (email, password, verified) above the tabs.
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Profile',
          description: 'The contact person and how to reach them.',
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'firstName', type: 'text', ...profileFieldRules.firstName },
                { name: 'lastName', type: 'text', ...profileFieldRules.lastName },
              ],
            },
            {
              name: 'company',
              type: 'text',
              ...profileFieldRules.company,
              label: 'Company or trade name',
              hooks: {
                beforeValidate: [
                  ({ value }) => (typeof value === 'string' ? value.trim() || null : value),
                ],
              },
            },
            { name: 'phone', type: 'text' },
          ],
        },
        {
          label: 'Business & tax',
          description: 'Printed on invoices. Customers order as businesses only (§14 BGB).',
          fields: [
            {
              name: 'address',
              type: 'group',
              label: 'Business address',
              fields: [
                { name: 'street', type: 'text' },
                {
                  type: 'row',
                  fields: [
                    { name: 'postalCode', type: 'text' },
                    { name: 'city', type: 'text' },
                    { name: 'country', type: 'text', defaultValue: 'DE' },
                  ],
                },
              ],
            },
            { name: 'vatId', type: 'text', label: 'VAT ID (optional)' },
            {
              name: 'businessConfirmedAt',
              label: 'Business confirmed at',
              type: 'date',
              required: true,
              admin: {
                description:
                  'When the customer confirmed ordering as a business (set by the registration form).',
              },
            },
          ],
        },
        {
          label: 'Projects',
          description: 'Packages the customer ordered and the projects they requested a quote for.',
          fields: [
            join('orders', 'orders', 'Orders', {
              description: 'Package orders and their payments.',
              defaultColumns: ['number', 'status', 'paymentStatus', 'balanceDue', 'createdAt'],
            }),
            join('quoteRequests', 'quote-requests', 'Quote requests', {
              description: 'Requests from the website, with your reply and the project status.',
              defaultColumns: ['number', 'serviceTitle', 'status', 'projectStatus', 'createdAt'],
              allowCreate: false,
            }),
          ],
        },
        {
          label: 'Billing',
          description: 'What the customer pays: monthly maintenance, separate bills and invoices.',
          fields: [
            join(
              'maintenanceSubscriptions',
              'maintenance-enrollments',
              'Maintenance subscriptions',
              {
                description:
                  'Use Add new to assign maintenance. The customer activates it in Payments.',
                defaultColumns: [
                  'title',
                  'monthlyNet',
                  'offerStatus',
                  'maintenanceBilling.status',
                  'maintenanceBilling.renewsAt',
                ],
              },
            ),
            join('productSubscriptions', 'product-subscriptions', 'Product subscriptions', {
              description: 'Ordered by the customer on a product page.',
              defaultColumns: ['title', 'packageName', 'maintenanceBilling.status', 'readyAt'],
              allowCreate: false,
            }),
            join('directBills', 'bills', 'Bills', {
              description:
                'Payment requests for quoted or extra work. Add a separate one if needed.',
              defaultColumns: ['number', 'title', 'status', 'total', 'paymentStatus'],
            }),
            join('invoices', 'invoices', 'Invoices', {
              description: 'Issued automatically for every payment and kept for 8 years.',
              defaultColumns: ['number', 'kind', 'amount', 'issuedAt'],
              allowCreate: false,
            }),
          ],
        },
        {
          label: 'Messages',
          description: 'Updates sent to this customer by email and in their account.',
          fields: [
            join('messages', 'customer-messages', 'Messages', {
              defaultColumns: ['subject', 'status', 'sentAt', 'readAt'],
            }),
          ],
        },
      ],
    },
    // Admin controls in the sidebar.
    {
      name: 'suspended',
      type: 'checkbox',
      defaultValue: false,
      access: { read: isAdminField, create: isAdminField, update: isAdminField },
      admin: {
        position: 'sidebar',
        description: 'Blocks sign-in and ends every session of this customer.',
      },
    },
    {
      name: 'adminNotes',
      type: 'textarea',
      access: { read: isAdminField, create: isAdminField, update: isAdminField },
      admin: { position: 'sidebar', description: 'Only visible here, never to the customer.' },
    },
    {
      name: 'stripeCustomerId',
      label: 'Stripe customer ID',
      type: 'text',
      access: { read: isAdminField, create: isAdminField, update: isAdminField },
      admin: { position: 'sidebar', readOnly: true },
    },
  ],
}
