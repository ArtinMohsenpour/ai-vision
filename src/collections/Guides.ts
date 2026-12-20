import {
  BlockquoteFeature,
  BoldFeature,
  EXPERIMENTAL_TableFeature,
  FixedToolbarFeature,
  HeadingFeature,
  InlineCodeFeature,
  InlineToolbarFeature,
  ItalicFeature,
  LinkFeature,
  OrderedListFeature,
  ParagraphFeature,
  UnorderedListFeature,
  UploadFeature,
  lexicalEditor,
} from '@payloadcms/richtext-lexical'
import type { CollectionConfig } from 'payload'

import { isAdmin, publishedOrAdmin } from '@/access'
import { guideDraftEndpoint } from '@/endpoints/guide-draft'
import { validateN8nTemplateUrl } from '@/fields/n8n-template'
import { validateExternalURL } from '@/fields/link'
import { rowLabel } from '@/fields/row-label'
import { seoFields } from '@/fields/seo'
import { slugField } from '@/fields/slug'
import { protectCollectionDrafts } from '@/hooks/protect-drafts'
import { indexNowGuide } from '@/hooks/indexnow'
import { revalidateDeletedDocument, revalidateDocument } from '@/hooks/revalidate'
import { setPublishedAt } from '@/hooks/set-published-at'
import { ADMIN_GROUPS, CMS_VERSION_LIMIT } from '@/lib/cms'
import { imagesOnly } from '@/lib/media'

/**
 * Only what the guide page renders (src/components/site/rich-text.tsx): external links only (no
 * internal document picker), images from `media`, no relationship blocks. The page title is the
 * H1, so the body starts at H2. The toolbars keep the editor usable on a phone.
 */
const guideFeatures = ({ headingsAndTables }: { headingsAndTables: boolean }) => [
  ParagraphFeature(),
  ...(headingsAndTables ? [HeadingFeature({ enabledHeadingSizes: ['h2', 'h3'] })] : []),
  BoldFeature(),
  ItalicFeature(),
  OrderedListFeature(),
  UnorderedListFeature(),
  BlockquoteFeature(),
  InlineCodeFeature(),
  LinkFeature({ enabledCollections: [] }),
  UploadFeature({ enabledCollections: ['media'] }),
  ...(headingsAndTables ? [EXPERIMENTAL_TableFeature()] : []),
  FixedToolbarFeature(),
  InlineToolbarFeature(),
]

const guideEditor = lexicalEditor({ features: guideFeatures({ headingsAndTables: true }) })
// Answers are short and sit under a question heading: no headings, no tables.
const answerEditor = lexicalEditor({ features: guideFeatures({ headingsAndTables: false }) })

/** Practical guides (Ratgeber) at /ratgeber/<slug> (German) and /en/guides/<slug> (English). */
export const Guides: CollectionConfig = {
  slug: 'guides',
  labels: { singular: 'Guide', plural: 'Ratgeber (guides)' },
  defaultSort: '-publishedAt',
  admin: {
    group: ADMIN_GROUPS.guides,
    useAsTitle: 'title',
    defaultColumns: ['title', 'service', '_status', 'publishedAt'],
    description:
      'Published guides appear on the website. Publish changes to make them live. Switch the language at the top.',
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
    beforeChange: [setPublishedAt],
    afterChange: [revalidateDocument, indexNowGuide],
    afterDelete: [revalidateDeletedDocument],
  },
  versions: { drafts: true, maxPerDoc: CMS_VERSION_LIMIT },
  // POST /api/guides/draft: creates German drafts for the `guide:draft` script (bearer token).
  endpoints: [guideDraftEndpoint],
  fields: [
    slugField('Shared by both languages: /ratgeber/<slug> and /en/guides/<slug>. Avoid changing it after publishing.'),
    {
      name: 'publishedAt',
      type: 'date',
      admin: {
        position: 'sidebar',
        date: { pickerAppearance: 'dayAndTime' },
        description: 'Set automatically on first publish. Edit to change the shown date.',
      },
    },
    {
      name: 'reviewedAt',
      label: 'Last reviewed',
      type: 'date',
      admin: {
        position: 'sidebar',
        description: 'Set when you have checked the guide is still correct.',
      },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Guide',
          fields: [
            {
              name: 'title',
              label: 'Title (H1)',
              type: 'text',
              required: true,
              localized: true,
              maxLength: 120,
            },
            {
              name: 'summary',
              type: 'textarea',
              required: true,
              localized: true,
              maxLength: 320,
              admin: { description: 'Lead paragraph and card text.' },
            },
            { name: 'body', type: 'richText', required: true, localized: true, editor: guideEditor },
            {
              name: 'service',
              type: 'relationship',
              relationTo: 'services',
              required: true,
              admin: { description: 'The service this guide leads to.' },
            },
            { name: 'author', type: 'relationship', relationTo: 'authors', required: true },
            {
              name: 'cover',
              type: 'upload',
              relationTo: 'media',
              filterOptions: imagesOnly,
              admin: { description: 'Optional image on the guide card and page.' },
            },
          ],
        },
        {
          label: 'Extras',
          fields: [
            {
              name: 'templateUrl',
              label: 'n8n template URL',
              type: 'text',
              validate: (value: unknown) => validateN8nTemplateUrl(value),
              admin: {
                placeholder: 'https://n8n.io/workflows/1234',
                description: 'Optional link to a public n8n workflow template.',
              },
            },
            {
              name: 'faq',
              label: 'Questions and answers',
              type: 'array',
              localized: true,
              labels: { singular: 'Question', plural: 'Questions' },
              admin: { components: { RowLabel: rowLabel(['question'], 'Question') } },
              fields: [
                { name: 'question', type: 'text', required: true, maxLength: 200 },
                { name: 'answer', type: 'richText', required: true, editor: answerEditor },
              ],
            },
            {
              name: 'sources',
              type: 'array',
              localized: true,
              labels: { singular: 'Source', plural: 'Sources' },
              admin: { components: { RowLabel: rowLabel(['title'], 'Source') } },
              fields: [
                { name: 'title', type: 'text', required: true, maxLength: 200 },
                {
                  name: 'url',
                  type: 'text',
                  required: true,
                  validate: validateExternalURL(true),
                  admin: { placeholder: 'https://' },
                },
              ],
            },
          ],
        },
        { label: 'SEO', fields: seoFields },
      ],
    },
  ],
}
