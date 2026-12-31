import { getPayload } from 'payload'

import { readBody } from '@/lib/http/bearer'
import { noteSecurityEvent } from '@/lib/security-log'
import { handleStripeEvent } from '@/lib/shop/webhook'
import { verifyStripeEvent } from '@/lib/shop/stripe'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

const MAX_BODY = 1_000_000

/** Stripe → Rheino. Signature-checked on the raw body; each event is applied once. */
export async function POST(request: Request) {
  const body = await readBody(request, MAX_BODY)
  if (body === null) return new Response('Payload too large', { status: 413 })

  const payload = await getPayload({ config })
  let event
  try {
    event = verifyStripeEvent(body, request.headers.get('stripe-signature'))
  } catch {
    await noteSecurityEvent(payload, 'webhook-rejected', { headers: request.headers })
    return new Response('Invalid signature', { status: 400 })
  }

  try {
    await handleStripeEvent(payload, event)
  } catch (error) {
    payload.logger.error(
      { err: error, eventId: event.id, type: event.type },
      'Stripe webhook could not be processed',
    )
    await noteSecurityEvent(payload, 'webhook-failed', { detail: `${event.type} ${event.id}` })
    // Stripe retries on 5xx.
    return new Response('Processing failed', { status: 500 })
  }
  return Response.json({ received: true })
}
