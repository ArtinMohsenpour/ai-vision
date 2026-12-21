import { s3Storage } from '@payloadcms/storage-s3'
import os from 'node:os'
import path from 'node:path'
import type { PayloadRequest } from 'payload'

/**
 * Where `media` files live.
 *
 * - Default (local development, the Hetzner server): the server's disk, as PLAN.md describes.
 * - With `S3_BUCKET` set (the temporary Vercel deployment): an S3-compatible bucket, today Neon
 *   Object Storage. Vercel's disk is temporary, so uploads would vanish there.
 *
 * Files are always served through Payload's own `/api/media/file/...` route (access control and
 * `mediaResponseHeaders` stay in force), so the bucket can stay private and image URLs stay on the
 * site's domain. Moving back to disk is: copy the bucket's files into the media folder, unset
 * `S3_BUCKET`. The database rows don't change.
 *
 * Own variable names, not the AWS_* ones Neon writes: no other AWS SDK client picks them up.
 */
const bucket = process.env.S3_BUCKET

/**
 * Payload still uses the collection's local folder with a bucket: `overwriteExistingFiles`
 * deletes older resized copies there. With a bucket, point it at a scratch folder, so a script run
 * from a checkout with bucket settings (e.g. `pnpm content:seed` against Neon) can't delete files
 * from the project's own `media/` folder. Without a bucket, Payload's default (`media/`) applies.
 */
export const mediaStaticDir = bucket ? path.join(os.tmpdir(), 'rheino-media-scratch') : undefined

export const mediaStorage = s3Storage({
  enabled: Boolean(bucket),
  // Same schema (the plugin's `prefix` field) with and without the bucket, so every environment
  // runs the same migrations.
  alwaysInsertFields: true,
  collections: { media: true },
  bucket: bucket || '',
  config: {
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION,
    // Neon (and most S3-compatible stores) need path-style addressing.
    forcePathStyle: true,
    // Newer AWS SDKs add checksums Neon doesn't accept on every request.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
    },
  },
})

/**
 * Call before each media upload that shares a `req` with an earlier one (a migration that creates
 * several images in one transaction). Payload's storage plugin (3.93.0) keeps the first upload of
 * a request in `req.context._payloadCloudStorage`, and a later update without a file in the same
 * request (such as setting the English alt text) uploads that cached file again under the updated
 * document's filenames. So the second image's alt update overwrote its files in the bucket with the
 * first image's bytes (seen on Neon with the Taxful screenshot, 2026-12-21). Without a bucket the key
 * is never set, so this does nothing.
 */
export function forgetEarlierUpload(req?: PayloadRequest) {
  if (req?.context) delete req.context._payloadCloudStorage
}
