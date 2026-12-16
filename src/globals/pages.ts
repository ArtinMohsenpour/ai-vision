import type { GlobalConfig, Tab } from 'payload'

import { isAdmin, publishedOrAdmin } from '@/access'
import { sectionsField } from '@/blocks/layouts'
import { pageHeadingFields } from '@/fields/heading'
import { validateExternalURL } from '@/fields/link'
import { rowLabel } from '@/fields/row-label'
import { seoFields } from '@/fields/seo'
import { protectGlobalDrafts } from '@/hooks/protect-drafts'
import { indexNowGlobal } from '@/hooks/indexnow'
import { revalidateGlobal } from '@/hooks/revalidate'
import { localizedPath } from '@/i18n/routing'
import { ADMIN_GROUPS, CMS_VERSION_LIMIT } from '@/lib/cms'
import { websitePages, type WebsitePageSlug } from '@/lib/pages'
import { imagesOnly } from '@/lib/media'

// Sidebar labels where the admin needs more context than the public page name.
const adminLabels: Partial<Record<WebsitePageSlug, string>> = {
  'services-overview': 'Services overview',
  'guides-overview': 'Guides overview (Ratgeber)',
  impressum: 'Legal notice (Impressum)',
  terms: 'Terms and conditions (AGB)',
}

const headingTab = (slug: WebsitePageSlug): Tab =>
  slug === 'home'
    ? {
        label: 'Hero',
        description:
          'Published services surround the Rheino wordmark. The eyebrow appears beneath the name and buttons appear at the foot of the landscape.',
        fields: [
          ...pageHeadingFields,
          {
            name: 'heroArtwork',
            label: 'Hero artwork',
            type: 'upload',
            relationTo: 'media',
            filterOptions: imagesOnly,
            localized: true,
            admin: {
              description:
                'Optional. Leave empty to use the Rhine landscape behind the wordmark and service links.',
            },
          },
        ],
      }
    : { label: 'Heading', fields: pageHeadingFields }

const portfolioTab: Tab = {
  label: 'Portfolio',
  fields: [
    {
      name: 'projects',
      type: 'array',
      labels: { singular: 'Project', plural: 'Projects' },
      admin: {
        initCollapsed: true,
        description:
          'Each project becomes a bubble above the footer. Drag rows to change their order. An empty list hides the section.',
        components: { RowLabel: rowLabel(['title'], 'Project') },
      },
      fields: [
        {
          name: 'title',
          label: 'Project name',
          type: 'text',
          localized: true,
          required: true,
          maxLength: 70,
        },
        {
          name: 'category',
          type: 'text',
          localized: true,
          maxLength: 45,
          admin: { placeholder: 'e.g. Web design' },
        },
        {
          name: 'image',
          label: 'Cover image',
          type: 'upload',
          relationTo: 'media',
          filterOptions: imagesOnly,
          admin: {
            description:
              'Choose an image with a centered subject. It also serves as the poster when a video is attached.',
          },
        },
        {
          name: 'video',
          label: 'Project video',
          type: 'upload',
          relationTo: 'media',
          filterOptions: { mimeType: { in: ['video/mp4', 'video/webm'] } },
          admin: {
            description:
              'Optional MP4 or WebM screen recording. The bubble shows a muted preview. Opening the project shows the full recording with playback controls.',
          },
        },
        {
          name: 'description',
          type: 'textarea',
          localized: true,
          maxLength: 1200,
          admin: { description: 'Shown when a visitor opens the bubble.' },
        },
        {
          name: 'url',
          label: 'Project website',
          type: 'text',
          validate: validateExternalURL(false),
          admin: { placeholder: 'https://', description: 'Optional link to the live project.' },
        },
      ],
    },
  ],
}

/**
 * One global per fixed website page (see src/lib/pages.ts), each with its own editor in the
 * "Pages" sidebar group. They share one model: heading (Hero on Home), page sections and SEO,
 * with drafts and versions.
 */
export const PageGlobals: GlobalConfig[] = websitePages.map(({ slug, path, en }) => {
  const url = path === '/' ? '' : path
  return {
    slug,
    label: adminLabels[slug] ?? en,
    admin: {
      group: ADMIN_GROUPS.pages,
      description: `Page at ${localizedPath('de', url) || '/'} (German) and ${localizedPath('en', url)} (English). Save a draft while editing, then publish. Switch the language at the top.`,
    },
    access: { read: publishedOrAdmin, update: isAdmin, readVersions: isAdmin },
    hooks: {
      beforeOperation: [protectGlobalDrafts],
      afterChange: [revalidateGlobal, indexNowGlobal],
    },
    versions: { drafts: true, max: CMS_VERSION_LIMIT },
    fields: [
      {
        type: 'tabs',
        tabs: [
          headingTab(slug),
          { label: 'Content', fields: [sectionsField()] },
          ...(slug === 'home' ? [portfolioTab] : []),
          { label: 'SEO', fields: seoFields },
        ],
      },
    ],
  }
})
