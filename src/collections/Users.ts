import { ValidationError, type CollectionConfig, type PayloadRequest } from 'payload'

import { isAdmin } from '@/access'
import {
  adminLoginEndpoint,
  adminResetFactorEndpoint,
  adminResetPasswordEndpoint,
  closedFirstRegister,
} from '@/endpoints/admin-auth'
import { verifyAdminLogin, type AdminFactorInput } from '@/lib/admin-auth/second-factor'
import { ADMIN_GROUPS } from '@/lib/cms'
import { adminPasswordProblem } from '@/lib/customer-auth/validation/password'
import { noteSecurityEvent } from '@/lib/security-log'

const production = process.env.NODE_ENV === 'production'
const actingAdmin = ({ user }: PayloadRequest) =>
  user?.collection === 'users' ? `by admin ${user.id}` : 'by the server'

/**
 * Admin accounts. The only collection allowed into /admin (see `admin.user` in payload.config.ts).
 * Every login passes `beforeLogin`, which asks for the second factor (docs/security.md).
 */
export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Admin user', plural: 'Admin users' },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['firstName', 'lastName', 'email'],
    group: ADMIN_GROUPS.settings,
  },
  auth: {
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000,
    useSessions: true,
    // Two hours without activity; the admin renews it while it is open.
    tokenExpiration: 2 * 60 * 60,
    // `Secure` needs https, which the production server requires (src/lib/production-check.ts).
    cookies: {
      sameSite: 'Lax',
      secure: production && !process.env.NEXT_PUBLIC_SERVER_URL?.startsWith('http://'),
    },
    forgotPassword: { expiration: 30 * 60 * 1000, minRequestInterval: 60_000 },
  },
  access: {
    read: isAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
    unlock: isAdmin,
    admin: ({ req: { user } }) => user?.collection === 'users',
  },
  endpoints: [
    adminLoginEndpoint,
    adminResetPasswordEndpoint,
    adminResetFactorEndpoint,
    // The first admin of a new production database is made with scripts/admin-account.ts.
    ...(production ? [closedFirstRegister] : []),
  ],
  hooks: {
    beforeOperation: [
      // Payload itself accepts three characters. Covers new accounts, changes and email resets.
      ({ args, operation, req }) => {
        if (!['create', 'update', 'updateByID', 'resetPassword'].includes(operation)) return args
        const { password } = (args as { data?: { password?: unknown } }).data ?? {}
        const message = typeof password === 'string' && password && adminPasswordProblem(password)
        if (message)
          throw new ValidationError({
            collection: 'users',
            errors: [{ path: 'password', message }],
          })
        // Payload removes the password before afterChange.
        req.context.adminPasswordChanged = typeof password === 'string' && password.length > 0
        return args
      },
    ],
    afterChange: [
      async ({ doc, operation, req }) => {
        if (operation !== 'create' && req.context.adminPasswordChanged !== true) return doc
        await noteSecurityEvent(
          req.payload,
          operation === 'create' ? 'admin-created' : 'admin-password-changed',
          { account: `admin ${doc.id}`, detail: actingAdmin(req) },
        )
        return doc
      },
    ],
    afterDelete: [
      async ({ id, req }) => {
        await noteSecurityEvent(req.payload, 'admin-deleted', {
          account: `admin ${id}`,
          detail: actingAdmin(req),
        })
      },
    ],
    beforeLogin: [
      async ({ user, req }) => {
        // A password reset by email ends without a session (src/endpoints/admin-auth.ts).
        if (req.context.adminRecoveryOnly === true) return user
        await verifyAdminLogin(req, user.id, (req.context.adminFactor ?? {}) as AdminFactorInput)
        return user
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'firstName', type: 'text', required: true, maxLength: 75, admin: { width: '50%' } },
        { name: 'lastName', type: 'text', required: true, maxLength: 75, admin: { width: '50%' } },
      ],
    },
    {
      name: 'secondFactor',
      type: 'ui',
      admin: { position: 'sidebar', components: { Field: '/components/admin/second-factor' } },
    },
  ],
}
