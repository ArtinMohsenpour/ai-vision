import type { CollectionConfig } from 'payload'

import { anyone, isAdmin } from '@/access'
import { validateExternalURL } from '@/fields/link'
import { slugField } from '@/fields/slug'
import { revalidateDeletedDocument, revalidateDocument } from '@/hooks/revalidate'
import { ADMIN_GROUPS } from '@/lib/cms'
import { imagesOnly } from '@/lib/media'

/** People named as the author of a guide. Shown publicly on guide pages. */
export const Authors: CollectionConfig = {
  slug: 'authors',
  labels: { singular: 'Author', plural: 'Authors' },
  admin: {
    group: ADMIN_GROUPS.settings,
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'role'],
    description: 'Authors are named on guides and in their structured data.',
  },
  access: { read: anyone, create: isAdmin, update: isAdmin, delete: isAdmin },
  // No drafts here, so every change is public at once and refreshes the website cache.
  hooks: { afterChange: [revalidateDocument], afterDelete: [revalidateDeletedDocument] },
  fields: [
    { name: 'name', type: 'text', required: true, maxLength: 80 },
    slugField('Used in links to this author. Avoid changing it after publishing.'),
    { name: 'role', type: 'text', required: true, localized: true, maxLength: 80 },
    {
      name: 'photo',
      type: 'upload',
      relationTo: 'media',
      filterOptions: imagesOnly,
    },
    {
      name: 'bio',
      type: 'textarea',
      required: true,
      localized: true,
      maxLength: 600,
    },
    {
      name: 'profiles',
      label: 'Profile links',
      type: 'array',
      labels: { singular: 'Profile link', plural: 'Profile links' },
      admin: { description: 'Public profiles such as LinkedIn or GitHub.' },
      fields: [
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
}
