import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Stripe from 'stripe'

import { POST } from '@/app/(frontend)/api/stripe/webhook/route'

export type Mail = { to: string; subject: string; html: string; text?: string }

/** What a Checkout Session event needs from the order or bill: its stored session and metadata. */
type SessionTarget = {
  metadata: Record<string, string>
  payments?: readonly { checkoutSessionId?: string | null; amount: number }[] | null
}

/**
 * Signed Stripe events posted to the webhook route, and the local mail outbox, for one test file.
 * `setUp` points the webhook secret and the outbox at this file's own values; `tearDown` restores
 * the previous environment. IDs carry `stamp`, so cleanup can find this file's `stripe-events`.
 */
export function stripeWebhook(stamp: string) {
  const secret = `whsec_test_${stamp}`
  let previous: { secret?: string; mailDir?: string } = {}
  let outbox = ''
  let sequence = 0

  const nextId = (prefix: string) => `${prefix}_${stamp}_${++sequence}`

  async function setUp() {
    previous = {
      secret: process.env.STRIPE_WEBHOOK_SECRET,
      mailDir: process.env.RHEINO_LOCAL_MAIL_DIR,
    }
    outbox = await mkdtemp(join(tmpdir(), 'rheino-shop-mail-'))
    process.env.RHEINO_LOCAL_MAIL_DIR = outbox
    process.env.STRIPE_WEBHOOK_SECRET = secret
  }

  async function tearDown() {
    if (outbox) await rm(outbox, { recursive: true, force: true })
    if (previous.secret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET
    else process.env.STRIPE_WEBHOOK_SECRET = previous.secret
    if (previous.mailDir === undefined) delete process.env.RHEINO_LOCAL_MAIL_DIR
    else process.env.RHEINO_LOCAL_MAIL_DIR = previous.mailDir
  }

  /** The emails sent to `to` so far. */
  async function mails(to: string): Promise<Mail[]> {
    const files = await readdir(outbox).catch(() => [] as string[])
    const all = await Promise.all(
      files.map(async (file) => JSON.parse(await readFile(join(outbox, file), 'utf8')) as Mail),
    )
    return all.filter((mail) => mail.to === to)
  }

  /** A paid Checkout Session event for a session stored on `target`, with billing details. */
  function sessionEvent(
    type: string,
    target: SessionTarget,
    sessionId: string,
    overrides: Record<string, unknown> = {},
  ) {
    return {
      id: nextId('evt_test'),
      object: 'event',
      type,
      livemode: false,
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          id: sessionId,
          object: 'checkout.session',
          payment_status: 'paid',
          amount_total: target.payments?.find((p) => p.checkoutSessionId === sessionId)?.amount,
          payment_intent: `pi_${sessionId}`,
          metadata: target.metadata,
          customer_details: {
            name: 'Ada Muster',
            business_name: 'Muster GmbH',
            address: {
              line1: 'Rheinufer 1',
              line2: null,
              postal_code: '50667',
              city: 'Köln',
              country: 'DE',
            },
            tax_ids: [{ type: 'eu_vat', value: 'DE123456789' }],
          },
          ...overrides,
        },
      },
    }
  }

  /** A `charge.refunded` event for a payment intent; Stripe copies the intent's metadata. */
  function refundEvent(
    paymentIntent: string,
    amountRefunded: number,
    metadata: Record<string, string> = {},
  ) {
    return {
      id: nextId('evt_test'),
      object: 'event',
      type: 'charge.refunded',
      livemode: false,
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          id: nextId('ch_test'),
          object: 'charge',
          payment_intent: paymentIntent,
          amount_refunded: amountRefunded,
          metadata,
        },
      },
    }
  }

  /** Posts the event to the webhook route, signed with this file's secret unless `signature` is given. */
  async function deliver(event: object, signature?: string) {
    const body = JSON.stringify(event)
    const header = signature ?? Stripe.webhooks.generateTestHeaderString({ payload: body, secret })
    return POST(
      new Request('http://localhost/api/stripe/webhook', {
        method: 'POST',
        body,
        headers: { 'content-type': 'application/json', 'stripe-signature': header },
      }),
    )
  }

  return { nextId, setUp, tearDown, mails, sessionEvent, refundEvent, deliver }
}
