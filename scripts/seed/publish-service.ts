import type { Payload, PayloadRequest } from 'payload'

import { withRowIds } from './row-ids'

type Locale = 'de' | 'en'

export async function publishSeedService(
  payload: Payload,
  content: (locale: Locale, selfId?: number) => Record<string, unknown>,
  req?: PayloadRequest,
) {
  const data = (locale: Locale, id?: number) =>
    ({ ...content(locale, id), _status: 'published' }) as never
  const service = await payload.create({
    collection: 'services',
    locale: 'de',
    data: data('de'),
    req,
  })
  // The offer block needs the service's own id. Preserve shared highlight rows for translation.
  const german = await payload.update({
    collection: 'services',
    id: service.id,
    locale: 'de',
    data: data('de', service.id),
    req,
  })
  await payload.update({
    collection: 'services',
    id: service.id,
    locale: 'en',
    data: withRowIds(german, data('en', service.id)) as never,
    req,
  })
  return service
}
