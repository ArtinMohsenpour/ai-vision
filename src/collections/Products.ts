import type { CollectionConfig } from 'payload'

import { isAdmin, publishedOrAdmin } from '@/access'
import { sectionsField } from '@/blocks/layouts'
import { validateExternalURL } from '@/fields/link'
import { productOrderingTab } from '@/fields/product-ordering'
import { seoFields } from '@/fields/seo'
import { slugField } from '@/fields/slug'
import { indexNowProduct } from '@/hooks/indexnow'
import { protectCollectionDrafts } from '@/hooks/protect-drafts'
import { revalidateDeletedDocument, revalidateDocument } from '@/hooks/revalidate'
import { ADMIN_GROUPS, CMS_VERSION_LIMIT } from '@/lib/cms'
import { imagesOnly } from '@/lib/media'
import { PREVIEW_AUTOSAVE, productLivePreview } from '@/lib/preview'

/**
 * Ready-made software, the same for every customer; services are made for one customer. One page
 * per product at /produkte/<slug> (German) and /en/products/<slug> (English). A product in
 * preparation is only listed on the overview.
 */
export const Products: CollectionConfig = {
  slug: 'products',
  labels: { singular: 'Product page', plural: 'Product pages' },
  defaultSort: 'sortOrder',
  // Links need the slug and whether the product has a page.
  defaultPopulate: { slug: true, title: true, state: true },
  admin: {
    group: ADMIN_GROUPS.website,
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'state', '_status', 'sortOrder'],
    description:
      'Published products appear on the website. Changes save as a draft by themselves and show in Live Preview; publish to make them live. Switch the language at the top.',
    livePreview: productLivePreview,
  },
  access: {
    read: publishedOrAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
    readVersions: isAdmin,
  },
  hooks: {
    beforeOperation: [protectCollectionDrafts],
    afterChange: [revalidateDocument, indexNowProduct],
    afterDelete: [revalidateDeletedDocument],
  },
  versions: { drafts: { autosave: PREVIEW_AUTOSAVE }, maxPerDoc: CMS_VERSION_LIMIT },
  fields: [
    slugField(
      'Shared by both languages: /produkte/<slug> (German) and /en/products/<slug> (English). Avoid changing it after publishing.',
    ),
    {
      name: 'state',
      type: 'select',
      required: true,
      defaultValue: 'preparing',
      options: [
        { label: 'Available (has its own page)', value: 'available' },
        { label: 'In preparation (only on the overview)', value: 'preparing' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'sortOrder',
      type: 'number',
      required: true,
      defaultValue: 100,
      index: true,
      admin: { position: 'sidebar', description: 'Lower numbers appear first.' },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Heading',
          fields: [
            {
              name: 'title',
              label: 'Product name',
              type: 'text',
              required: true,
              localized: true,
              maxLength: 80,
            },
            {
              name: 'audience',
              label: 'Who it is for',
              type: 'text',
              localized: true,
              maxLength: 60,
              admin: { description: 'Short line above the name, for example "For opticians".' },
            },
            {
              name: 'headline',
              label: 'Main sentence',
              type: 'text',
              localized: true,
              maxLength: 120,
              admin: { description: 'What the customer gets, in one sentence. Shown large on the product page.' },
            },
            {
              name: 'summary',
              type: 'textarea',
              required: true,
              localized: true,
              maxLength: 320,
              admin: { description: 'Two or three sentences. Shown on the product page and the overview.' },
            },
            {
              name: 'demoUrl',
              label: 'Demo link',
              type: 'text',
              localized: true,
              validate: validateExternalURL(false),
              admin: {
                placeholder: 'https://',
                description: 'Optional. Adds a "Try it live" button that opens in a new tab.',
              },
            },
            {
              name: 'demoNote',
              label: 'Note about the demo',
              type: 'text',
              localized: true,
              maxLength: 120,
              admin: {
                description: 'Say honestly what the demo is, for example "Klarvik is our invented example shop".',
              },
            },
            {
              name: 'image',
              label: 'Phone screenshot',
              type: 'upload',
              relationTo: 'media',
              filterOptions: imagesOnly,
              admin: {
                description:
                  'Optional. An upright screenshot, about 780 × 1560 px. The page shows it in a phone frame, the overview only its upper part.',
              },
            },
            {
              name: 'imageNote',
              label: 'Note below the screenshot',
              type: 'text',
              localized: true,
              maxLength: 120,
              admin: { description: 'For example "Real screenshot. The person was made with AI."' },
            },
          ],
        },
        { label: 'Content', fields: [sectionsField()] },
        productOrderingTab,
        { label: 'SEO', fields: seoFields },
      ],
    },
  ],
}
