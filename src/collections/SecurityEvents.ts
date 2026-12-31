import type { CollectionConfig } from 'payload'

import { isAdmin } from '@/access'
import { ADMIN_GROUPS } from '@/lib/cms'
import { securityEvents } from '@/lib/security-events'

const readOnly = { readOnly: true } as const

/**
 * Logins, account changes, downloads and limits, written by the system only
 * (src/lib/security-log.ts) and deleted after 90 days. Names accounts by their ID and visitors by
 * the network part of their address. Never holds passwords, codes, cookies, links or form texts.
 */
export const SecurityEvents: CollectionConfig = {
  slug: 'security-events',
  labels: { singular: 'Security event', plural: 'Security log' },
  admin: {
    group: ADMIN_GROUPS.settings,
    useAsTitle: 'event',
    defaultColumns: ['event', 'account', 'detail', 'visitor', 'createdAt'],
    description: 'Logins, account changes and downloads of the last 90 days. Written by the system.',
  },
  defaultSort: '-createdAt',
  access: {
    read: isAdmin,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [
    {
      name: 'event',
      type: 'select',
      required: true,
      index: true,
      options: Object.entries(securityEvents).map(([value, { label }]) => ({ value, label })),
      admin: readOnly,
    },
    { name: 'account', type: 'text', index: true, admin: readOnly },
    { name: 'detail', type: 'text', maxLength: 200, admin: readOnly },
    { name: 'visitor', type: 'text', admin: readOnly },
  ],
}
