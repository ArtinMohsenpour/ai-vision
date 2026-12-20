/** Versions kept per document or global. Older ones are removed when a new version is saved. */
export const CMS_VERSION_LIMIT = 25

/**
 * Admin sidebar groups. Payload lists groups that contain collections first,
 * so the order of `collections` in payload.config.ts sets the group order. Each group's color,
 * icon and item order are in src/app/(payload)/admin-design.scss (see docs/admin-design.md).
 */
export const ADMIN_GROUPS = {
  website: 'Website',
  guides: 'Guides & media',
  customers: 'Customers',
  sales: 'Sales & billing',
  settings: 'Settings',
} as const
