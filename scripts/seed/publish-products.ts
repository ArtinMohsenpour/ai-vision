import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Payload, PayloadRequest } from 'payload'

import { forgetEarlierUpload } from '../../src/lib/media-storage'
import { productSeeds, tryOnImage } from './products'
import { withRowIds } from './row-ids'

const assets = fileURLToPath(new URL('../../src/migrations/assets/products/', import.meta.url))

/** Imports the phone screenshot through Payload, so it gets the normal media volume and sizes. */
async function ensureImage(payload: Payload, req?: PayloadRequest): Promise<number> {
  const { filename, de, en } = tryOnImage
  const { docs } = await payload.find({
    collection: 'media',
    where: { filename: { equals: filename } },
    limit: 1,
    depth: 0,
    select: { filename: true },
    req,
  })
  if (docs[0]) return docs[0].id
  forgetEarlierUpload(req)
  const { id } = await payload.create({
    collection: 'media',
    locale: 'de',
    depth: 0,
    data: { alt: de },
    filePath: join(assets, filename),
    // Reuse the reserved filename if an earlier run rolled back after writing the file.
    overwriteExistingFiles: true,
    req,
  })
  await payload.update({ collection: 'media', id, locale: 'en', depth: 0, data: { alt: en }, req })
  return id
}

/** Publishes the starter products in both languages. A product that already exists is left alone. */
export async function publishProducts(payload: Payload, req?: PayloadRequest) {
  const { docs } = await payload.find({
    collection: 'products',
    depth: 0,
    draft: true,
    pagination: false,
    select: { slug: true },
    req,
  })
  const existing = new Set(docs.map(({ slug }) => slug))
  if (productSeeds('de').every(({ slug }) => existing.has(slug))) return
  const image = await ensureImage(payload, req)
  const [german, english] = [productSeeds('de', image), productSeeds('en', image)]
  for (const [index, data] of german.entries()) {
    if (existing.has(data.slug)) continue
    const saved = await payload.create({
      collection: 'products',
      locale: 'de',
      depth: 0,
      data: { ...data, _status: 'published' } as never,
      req,
    })
    await payload.update({
      collection: 'products',
      id: saved.id,
      locale: 'en',
      depth: 0,
      // Packages are shared rows: the English update names the same ones.
      data: { ...(withRowIds(saved, english[index]) as object), _status: 'published' } as never,
      req,
    })
  }
}
