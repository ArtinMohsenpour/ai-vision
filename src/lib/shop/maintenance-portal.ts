import type Stripe from 'stripe'

const version = 'rheino-maintenance-v1'

export async function openMaintenancePortal(stripe: Stripe, customer: string, returnUrl: string) {
  // Rheino applies the notice period. This Stripe portal is for payment details and invoices.
  const usable = (config: Stripe.BillingPortal.Configuration) =>
    config.metadata?.rheino === version &&
    !config.features.subscription_cancel.enabled &&
    !config.features.subscription_update.enabled

  let configuration: Stripe.BillingPortal.Configuration | undefined
  for await (const candidate of stripe.billingPortal.configurations.list({ active: true })) {
    if (usable(candidate)) {
      configuration = candidate
      break
    }
  }
  configuration ??= await stripe.billingPortal.configurations.create(
    {
      metadata: { rheino: version },
      features: {
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: { enabled: false },
        subscription_update: { enabled: false },
      },
    },
    { idempotencyKey: version },
  )
  if (!usable(configuration)) throw new Error('Stripe maintenance portal configuration was changed')
  const session = await stripe.billingPortal.sessions.create({
    customer,
    configuration: configuration.id,
    return_url: returnUrl,
  })
  return session.url
}
