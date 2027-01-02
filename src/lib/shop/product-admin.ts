import type { Endpoint } from 'payload'

import { isAdmin } from '@/access'
import { customerRequest } from '@/lib/customer-auth/request'
import { markProductReady } from './product-trial'
import { stripeClient } from './stripe'

const fail = (error: string, status: number) => Response.json({ error }, { status })

const PROBLEMS = {
  notOrdered: 'Stripe has not confirmed this order yet.',
  ended: 'This subscription has ended.',
} as const

/** POST /api/product-subscriptions/:id/ready, the "Ready" button (product-controls.tsx). */
export const productReadyEndpoint: Endpoint = {
  method: 'post',
  path: '/:id/ready',
  handler: async (req) => {
    if (!isAdmin({ req }) || !(await customerRequest()))
      return fail('Sign in to the CMS on its configured address.', 403)
    const id = Number(req.routeParams?.id)
    if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647)
      return fail('Subscription not found.', 404)
    const stripe = stripeClient()
    if (!stripe) return fail('Stripe is unavailable.', 503)
    try {
      const result = await markProductReady(req.payload, stripe, id)
      return result.ok ? Response.json({ ok: true }) : fail(PROBLEMS[result.problem], 409)
    } catch (error) {
      req.payload.logger.error({ err: error, id }, 'A product could not be marked as ready')
      return fail('Could not update the subscription. Refresh and try again.', 502)
    }
  },
}
