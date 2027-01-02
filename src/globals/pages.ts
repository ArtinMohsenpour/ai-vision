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
import { homeLivePreview, PREVIEW_AUTOSAVE } from '@/lib/preview'

// Pages outside the Website group in the sidebar.
const pageGroups: Partial<Record<WebsitePageSlug, string>> = {
  'guides-overview': ADMIN_GROUPS.guides,
  impressum: ADMIN_GROUPS.settings,
  privacy: ADMIN_GROUPS.settings,
  terms: ADMIN_GROUPS.settings,
}

// Sidebar labels where the admin needs more context than the public page name.
const adminLabels: Partial<Record<WebsitePageSlug, string>> = {
  'services-overview': 'Services overview',
  'products-overview': 'Products overview',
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
          'Each project becomes a case study above the footer: the screenshot in a browser frame beside its explanation. Drag rows to change their order. An empty list hides the section. Only show work you may show, and say honestly what your part was.',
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
          admin: { placeholder: 'e.g. Website for a media studio' },
        },
        {
          name: 'status',
          label: 'Status badge',
          type: 'text',
          localized: true,
          maxLength: 40,
          admin: { placeholder: 'e.g. Live since 2026', description: 'Optional, for example "Live" or "New version in progress".' },
        },
        {
          name: 'image',
          label: 'Screenshot',
          type: 'upload',
          relationTo: 'media',
          filterOptions: imagesOnly,
          admin: {
            description:
              'A screenshot of the website, about 1600 px wide. The frame shows it from the top at 16:10; visitors can open it in full. It also serves as the poster when a video is attached.',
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
              'Optional MP4 or WebM screen recording. It plays muted in the browser frame while visible, with a pause button. Opening the project shows it with playback controls.',
          },
        },
        {
          name: 'role',
          label: 'Our role',
          type: 'text',
          localized: true,
          maxLength: 90,
          admin: {
            description:
              'What we did, worded honestly: for example "Concept, design and development" or "Development in a team".',
          },
        },
        {
          name: 'description',
          label: 'Explanation',
          type: 'textarea',
          localized: true,
          maxLength: 1200,
          admin: { description: 'Shown beside the screenshot: what the project is and who it is for.' },
        },
        {
          name: 'features',
          label: 'Highlights',
          type: 'array',
          maxRows: 6,
          labels: { singular: 'Highlight', plural: 'Highlights' },
          admin: {
            description: 'Up to six short points about what the project does.',
            components: { RowLabel: rowLabel(['text'], 'Highlight') },
          },
          fields: [{ name: 'text', type: 'text', localized: true, required: true, maxLength: 90 }],
        },
        {
          name: 'stack',
          label: 'Technology',
          type: 'text',
          maxLength: 120,
          admin: {
            placeholder: 'Next.js, Payload CMS, PostgreSQL',
            description: 'Optional. Separate with commas; shown as small tags.',
          },
        },
        {
          name: 'url',
          label: 'Project website',
          type: 'text',
          validate: validateExternalURL(false),
          admin: { placeholder: 'https://', description: 'Optional link to the live project. It opens in a new tab.' },
        },
      ],
    },
  ],
}

/**
 * One global per fixed website page (see src/lib/pages.ts), each with its own editor in the
 * admin sidebar (Website, or Guides & media and Settings, see `pageGroups`). They share one model: heading (Hero on Home), page sections and SEO,
 * with drafts and versions. Home also has a live preview and autosaves its draft (src/lib/preview.ts).
 */
export const PageGlobals: GlobalConfig[] = websitePages.map(({ slug, path, en }) => {
  const url = path === '/' ? '' : path
  const isHome = slug === 'home'
  return {
    slug,
    label: adminLabels[slug] ?? en,
    admin: {
      group: pageGroups[slug] ?? ADMIN_GROUPS.website,
      description: isHome
        ? 'Page at / (German) and /en (English). Changes save as a draft by themselves and show in Live Preview; publish to make them live. Switch the language at the top.'
        : `Page at ${localizedPath('de', url) || '/'} (German) and ${localizedPath('en', url)} (English). Save a draft while editing, then publish. Switch the language at the top.`,
      ...(isHome ? { livePreview: homeLivePreview } : {}),
    },
    access: { read: publishedOrAdmin, update: isAdmin, readVersions: isAdmin },
    hooks: {
      beforeOperation: [protectGlobalDrafts],
      afterChange: [revalidateGlobal, indexNowGlobal],
    },
    versions: {
      drafts: isHome ? { autosave: PREVIEW_AUTOSAVE } : true,
      max: CMS_VERSION_LIMIT,
    },
    fields: [
      {
        type: 'tabs',
        tabs: [
          headingTab(slug),
          { label: 'Content', fields: [sectionsField()] },
          ...(isHome ? [portfolioTab] : []),
          { label: 'SEO', fields: seoFields },
        ],
      },
    ],
  }
})
