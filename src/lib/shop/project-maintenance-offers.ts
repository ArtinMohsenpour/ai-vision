import type { Payload, PayloadRequest } from 'payload'

import type { Order } from '@/payload-types'
import { orderingConfig } from './config'
import { standaloneOffer } from './maintenance'
import { quoteMaintenance } from './pricing'

export type ProjectPlan = 'basic' | 'plus'

export async function projectMaintenanceOffers(
  payload: Payload,
  order: Order,
  req?: PayloadRequest,
) {
  const snapshot = order.snapshot
  let basic = snapshot.maintenanceBasicOffer
  let plus = snapshot.maintenancePlusOffer
  // Older orders did not store both offers. Look up only the extras recorded on the project.
  if (basic == null && plus == null && (snapshot.serviceId || snapshot.serviceSlug)) {
    const {
      docs: [service],
    } = await payload.find({
      collection: 'services',
      where: {
        ...(snapshot.serviceId
          ? { id: { equals: snapshot.serviceId } }
          : { slug: { equals: snapshot.serviceSlug } }),
        _status: { equals: 'published' },
      },
      depth: 0,
      limit: 1,
      req,
      draft: false,
    })
    if (service) {
      const config = orderingConfig(service)
      const extras = (snapshot.extras ?? []).map(({ extraId }) => extraId)
      if (
        config.maintenance.basic !== null &&
        extras.every(
          (id): id is string =>
            typeof id === 'string' && config.extras.some((extra) => extra.id === id),
        )
      )
        basic = quoteMaintenance(config, extras, 'basic')?.monthly
      if (config.maintenance.plus !== null) plus = quoteMaintenance(config, [], 'plus')?.monthly
    }
  }
  return (['basic', 'plus'] as const).flatMap((plan) => {
    const offer = standaloneOffer(plan === 'basic' ? basic : plus, snapshot.vatRate ?? 0)
    return offer ? [{ plan, ...offer }] : []
  })
}
