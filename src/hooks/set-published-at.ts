import type { CollectionBeforeChangeHook } from 'payload'

/** Sets `publishedAt` to now the first time a document is published. Later edits keep it. */
export const setPublishedAt: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if (data._status === 'published' && !data.publishedAt && !originalDoc?.publishedAt) {
    return { ...data, publishedAt: new Date().toISOString() }
  }
  return data
}
