import type { Endpoint } from 'payload'

import { isAdmin } from '@/access'
import { customerRequest } from '@/lib/customer-auth/request'
import { authTransaction } from '@/lib/customer-auth/transaction'
import {
  endMaintenance,
  lockMaintenance,
  maintenanceEndDate,
  readMaintenance,
  retrieveOwnedSubscription,
  type MaintenanceReference,
} from './maintenance'
import { stripeClient } from './stripe'

const fail = (error: string, status: number) => Response.json({ error }, { status })

export function maintenanceAdminEndpoint(kind: MaintenanceReference['kind']): Endpoint {
  return {
    method: 'post',
    path: '/:id/manage-maintenance/:operation',
    handler: async (req) => {
      if (!isAdmin({ req }) || !(await customerRequest()))
        return fail('Sign in to the CMS on its configured address.', 403)
      const id = Number(req.routeParams?.id)
      const operation = req.routeParams?.operation
      if (
        !Number.isInteger(id) ||
        id < 1 ||
        id > 2_147_483_647 ||
        (operation !== 'replacement' &&
          operation !== 'preview-cancellation' &&
          operation !== 'cancel')
      )
        return fail('Maintenance action not found.', 404)
      const ref = { kind, id }

      try {
        const input = operation === 'cancel' ? await req.json?.() : null
        if (operation === 'cancel' && typeof input?.endsAt !== 'string')
          return fail('Review the cancellation date first.', 400)
        return await authTransaction(req.payload, async (transaction) => {
          await lockMaintenance(transaction, id, kind)
          const target = await readMaintenance(transaction, ref)
          if (!target?.billing?.subscriptionId)
            return fail('This record has no Stripe subscription.', 404)

          if (operation === 'replacement') {
            // A product's price comes from its packages; the customer changes the package.
            if (kind === 'product') return fail('Maintenance action not found.', 404)
            const field = kind === 'order' ? 'replacesProject' : 'replacesSubscription'
            const {
              docs: [existing],
            } = await req.payload.find({
              collection: 'maintenance-enrollments',
              req: transaction,
              depth: 0,
              limit: 1,
              where: {
                customer: { equals: target.customerId },
                offerStatus: { equals: 'draft' },
                [field]: { equals: id },
              },
            })
            if (existing) return Response.json({ id: existing.id })
            const draft = await req.payload.create({
              collection: 'maintenance-enrollments',
              req: transaction,
              depth: 0,
              locale: target.locale,
              data: {
                customer: target.customerId,
                title: target.name,
                monthlyNet: target.offer?.net,
                offerStatus: 'draft',
                [field]: id,
              },
            })
            return Response.json({ id: draft.id })
          }

          const stripe = stripeClient()
          if (!stripe) return fail('Stripe is unavailable.', 503)
          const { stripeCustomerId } = await req.payload.findByID({
            collection: 'customers',
            id: target.customerId,
            req: transaction,
            depth: 0,
            select: { stripeCustomerId: true },
          })
          if (!stripeCustomerId) return fail('The customer has no linked Stripe account.', 409)
          if (operation === 'cancel') {
            const canceled = await endMaintenance(
              stripe,
              transaction,
              target,
              stripeCustomerId,
              input.endsAt,
            )
            return canceled
              ? Response.json({ endsAt: input.endsAt })
              : fail('The subscription or cancellation date changed. Review it again.', 409)
          }
          const subscription = await retrieveOwnedSubscription(stripe, target, stripeCustomerId)
          const endsAt = subscription && maintenanceEndDate(subscription, new Date(), kind)
          return endsAt
            ? Response.json({ endsAt })
            : fail('Stripe has no active subscription to cancel for this record.', 409)
        })
      } catch (error) {
        req.payload.logger.error(
          { err: error, id, kind, operation },
          'CMS maintenance action failed',
        )
        return fail('Could not complete the maintenance action. Refresh and try again.', 502)
      }
    },
  }
}
