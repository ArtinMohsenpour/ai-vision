import type { SanitizedConfig } from 'payload'

import { isAdmin } from '.'

/** Payload's own collections that open to "any signed-in user", which here includes customers. */
const INTERNAL = new Set(['payload-locked-documents', 'payload-preferences'])

/**
 * Closes Payload's internal collections to customers. Payload adds them after our collections are
 * configured, so this runs on the finished config. Without it a customer could list, create and
 * delete the admin's edit locks and store any amount of data as "preferences". The preference
 * endpoints check only that somebody is signed in, so their handlers are guarded too.
 */
export function closeInternalCollections(config: SanitizedConfig): SanitizedConfig {
  for (const collection of config.collections) {
    if (!INTERNAL.has(collection.slug)) continue
    const { access } = collection
    for (const operation of ['create', 'read', 'update', 'delete'] as const) {
      const rule = access[operation]
      access[operation] = async (args) => Boolean(await isAdmin(args)) && (await rule(args))
    }
    if (collection.endpoints)
      collection.endpoints = collection.endpoints.map((endpoint) => ({
        ...endpoint,
        handler: async (req) =>
          req.user?.collection === 'users'
            ? endpoint.handler(req)
            : Response.json({ errors: [{ message: 'Forbidden' }] }, { status: 403 }),
      }))
  }
  return config
}
