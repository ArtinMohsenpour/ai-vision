import type Stripe from 'stripe'

type Session = { id: string; url: string; status: 'open' | 'complete' | 'expired'; subscription: string | null; input: Stripe.Checkout.SessionCreateParams }

/**
 * The part of Stripe that product subscriptions use, in memory: checkout sessions, subscriptions
 * and prices. `complete` is the customer paying on Stripe's page.
 */
export function fakeStripeBilling(stamp: string) {
  const sessions: Session[] = []
  const subscriptions = new Map<string, Stripe.Subscription>()
  const prices = new Map<string, Stripe.PriceCreateParams>()
  const updates: Stripe.SubscriptionUpdateParams[] = []
  let count = 0
  const id = (kind: string) => `${kind}_${stamp}_${++count}`
  const seconds = (days = 0) => Math.floor(Date.now() / 1000) + days * 86_400

  const session = (wanted: string) => {
    const found = sessions.find((entry) => entry.id === wanted)
    if (!found) throw new Error(`No session ${wanted}`)
    return found
  }
  const subscription = (wanted: string) => {
    const found = subscriptions.get(wanted)
    if (!found) throw new Error(`No subscription ${wanted}`)
    return found
  }

  const client = {
    taxRates: {
      async *list() {},
      create: async () => ({ id: 'txr_test' }),
    },
    prices: {
      create: async (input: Stripe.PriceCreateParams) => {
        const price = id('price')
        prices.set(price, input)
        return { id: price }
      },
    },
    checkout: {
      sessions: {
        create: async (input: Stripe.Checkout.SessionCreateParams) => {
          const created: Session = { id: id('cs_test'), url: '', status: 'open', subscription: null, input }
          created.url = `https://checkout.stripe.com/c/pay/${created.id}`
          sessions.push(created)
          return created
        },
        retrieve: async (wanted: string) => session(wanted),
        expire: async (wanted: string) => Object.assign(session(wanted), { status: 'expired' }),
      },
    },
    subscriptions: {
      retrieve: async (wanted: string) => subscription(wanted),
      update: async (wanted: string, input: Stripe.SubscriptionUpdateParams) => {
        updates.push(input)
        const current = subscription(wanted)
        if (typeof input.trial_end === 'number') {
          current.trial_end = input.trial_end
          current.items.data[0].current_period_end = input.trial_end
        }
        if (typeof input.cancel_at === 'number') current.cancel_at = input.cancel_at
        return current
      },
    },
  } as unknown as Stripe

  const gateway = {
    ensureCustomer: async ({ customerId, existing }: { customerId: number; existing: string | null }) =>
      existing ?? `cus_${stamp}_${customerId}`,
    createCheckoutSession: async (input: { expiresAt: number }) => {
      const order = id('cs_order')
      return { id: order, url: `https://checkout.stripe.com/c/pay/${order}`, expiresAt: input.expiresAt }
    },
    expireCheckoutSession: async () => undefined,
  }

  /** The customer finishes the payment page: Stripe starts the subscription. */
  function complete(wanted: string) {
    const entry = session(wanted)
    const data = entry.input.subscription_data!
    const days = data.trial_period_days ?? 0
    const end = seconds(days || 30)
    const created = {
      id: id('sub'),
      object: 'subscription',
      status: days ? 'trialing' : 'active',
      customer: entry.input.customer,
      metadata: data.metadata,
      trial_end: days ? end : null,
      cancel_at: null,
      cancel_at_period_end: false,
      ended_at: null,
      latest_invoice: null,
      items: { data: [{ id: id('si'), current_period_end: end }] },
    } as unknown as Stripe.Subscription
    subscriptions.set(created.id, created)
    entry.status = 'complete'
    entry.subscription = created.id
    return created
  }

  return { client, gateway, sessions, subscriptions, prices, updates, complete, seconds }
}
