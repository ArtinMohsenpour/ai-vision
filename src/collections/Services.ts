import { ValidationError, type CollectionConfig } from 'payload'

import { isAdmin } from '@/access'
import { sectionsField } from '@/blocks/layouts'
import { orderingTab } from '@/fields/ordering'
import { rowLabel } from '@/fields/row-label'
import { seoFields } from '@/fields/seo'
import { slugField } from '@/fields/slug'
import { protectCollectionDrafts } from '@/hooks/protect-drafts'
import { indexNowService } from '@/hooks/indexnow'
import { revalidateDeletedDocument, revalidateDocument } from '@/hooks/revalidate'
import { ADMIN_GROUPS, CMS_VERSION_LIMIT } from '@/lib/cms'
import { imagesOnly } from '@/lib/media'
import { PREVIEW_AUTOSAVE, serviceLivePreview } from '@/lib/preview'

const MAX_HERO_FEATURES = 8

/** One page per service at /leistungen/<slug> (German) and /en/services/<slug> (English). */
export const Services: CollectionConfig = {
  slug: 'services',
  labels: { singular: 'Service page', plural: 'Service pages' },
  defaultSort: 'sortOrder',
  // Links need the slug, and "Who we help" cards show the title as the link text; service cards
  // load their own fields.
  defaultPopulate: { slug: true, title: true },
  admin: {
    group: ADMIN_GROUPS.website,
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'active', '_status', 'sortOrder'],
    description:
      'Active, published services appear on the website. Changes save as a draft by themselves and show in Live Preview; publish to make them live. Switch the language at the top.',
    livePreview: serviceLivePreview,
  },
  access: {
    read: ({ req: { user } }) =>
      user?.collection === 'users' || { _status: { equals: 'published' }, active: { equals: true } },
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
    readVersions: isAdmin,
  },
  hooks: {
    beforeOperation: [protectCollectionDrafts],
    afterChange: [revalidateDocument, indexNowService],
    afterDelete: [revalidateDeletedDocument],
  },
  versions: { drafts: { autosave: PREVIEW_AUTOSAVE }, maxPerDoc: CMS_VERSION_LIMIT },
  fields: [
    slugField(
      'Shared by both languages: /leistungen/<slug> (German) and /en/services/<slug> (English). Avoid changing it after publishing.',
    ),
    {
      name: 'active',
      label: 'Active on website',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description: 'Turn off and publish to hide this service in both languages and pause new orders and quote requests.',
      },
    },
    {
      name: 'showInHero',
      label: 'Show in home page hero',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description:
          'The hero has room for six: the ticked services with the lowest sort order. All other services stay in the menu and on the services page.',
      },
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
              label: 'Page title (H1)',
              type: 'text',
              required: true,
              localized: true,
              maxLength: 120,
            },
            {
              name: 'heroFeatures',
              label: 'Highlights',
              type: 'array',
              maxRows: MAX_HERO_FEATURES,
              hooks: {
                beforeValidate: [
                  ({ value, req }) => {
                    if (Array.isArray(value) && value.length > MAX_HERO_FEATURES) {
                      throw new ValidationError({
                        collection: 'services',
                        errors: [
                          {
                            path: 'heroFeatures',
                            message: req.t('validation:requiresNoMoreThan', {
                              count: MAX_HERO_FEATURES,
                              label: req.t('general:rows'),
                            }),
                          },
                        ],
                      })
                    }
                  },
                ],
              },
              labels: { singular: 'Highlight', plural: 'Highlights' },
              admin: {
                description:
                  'Up to eight highlights, shown below the service heading. Translate each label with the language selector. Images and row order are shared across languages.',
                components: { RowLabel: rowLabel(['label'], 'Highlight') },
              },
              fields: [
                { name: 'label', type: 'text', required: true, localized: true, maxLength: 40 },
                {
                  name: 'image',
                  type: 'upload',
                  relationTo: 'media',
                  filterOptions: imagesOnly,
                  admin: { description: 'Optional landscape illustration for this highlight.' },
                },
              ],
            },
            {
              name: 'summary',
              type: 'textarea',
              required: true,
              localized: true,
              maxLength: 240,
              admin: { description: 'Lead paragraph and card text.' },
            },
            {
              name: 'keyPoints',
              label: 'Key points',
              type: 'array',
              localized: true,
              maxRows: 6,
              admin: {
                description:
                  'Shown as "At a glance" with check marks only when the service has no Highlights (otherwise they would repeat each other). Wrap key words in **double asterisks** to show them bold.',
              },
              fields: [{ name: 'text', type: 'text', required: true, maxLength: 120 }],
            },
            {
              name: 'image',
              type: 'upload',
              relationTo: 'media',
              filterOptions: imagesOnly,
              admin: { description: 'Optional image next to the summary and on the service card.' },
            },
          ],
        },
        { label: 'Content', fields: [sectionsField()] },
        orderingTab,
        { label: 'SEO', fields: seoFields },
      ],
    },
  ],
}
