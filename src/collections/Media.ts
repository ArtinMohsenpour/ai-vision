import type { CollectionConfig } from 'payload'

import { anyone, isAdmin } from '@/access'
import { revalidateDeletedDocument, revalidateDocument } from '@/hooks/revalidate'
import { ADMIN_GROUPS } from '@/lib/cms'
import { IMAGE_SIZES, MAX_IMAGE_SIDE, MEDIA_MIME_TYPES, mediaResponseHeaders, webp } from '@/lib/media'
import { mediaStaticDir } from '@/lib/media-storage'

/** Public website images and videos, on the server's disk or in a bucket (src/lib/media-storage.ts). */
export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Image or video', plural: 'Media library' },
  admin: {
    group: ADMIN_GROUPS.guides,
    description:
      'Public website images (PNG, JPEG, WebP or SVG) and videos (MP4 or WebM) for portfolio projects and order previews. Images are resized automatically. Videos are stored as uploaded.',
  },
  access: {
    read: anyone,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    afterChange: [revalidateDocument],
    afterDelete: [revalidateDeletedDocument],
  },
  fields: [
    {
      name: 'alt',
      label: 'Description (alt text)',
      type: 'text',
      required: true,
      localized: true,
      maxLength: 300,
      admin: { description: 'Describe what the image or video shows, for screen readers and search engines.' },
    },
  ],
  upload: {
    staticDir: mediaStaticDir,
    mimeTypes: MEDIA_MIME_TYPES,
    // The server never downloads a file from an address someone pastes.
    pasteURL: false,
    // Applied to raster images only; SVG is stored unchanged.
    formatOptions: webp,
    resizeOptions: { width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: 'inside', withoutEnlargement: true },
    imageSizes: IMAGE_SIZES.map(({ name, width }) => ({ name, width, formatOptions: webp })),
    adminThumbnail: 'thumbnail',
    focalPoint: true,
    modifyResponseHeaders: mediaResponseHeaders,
  },
}
