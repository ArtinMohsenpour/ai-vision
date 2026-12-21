import { s3Storage } from '@payloadcms/storage-s3'
import os from 'node:os'
import path from 'node:path'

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
