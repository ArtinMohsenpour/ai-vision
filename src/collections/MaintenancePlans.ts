import type { CollectionConfig } from 'payload'

import { isAdmin } from '@/access'
import { moneyField, storedEuroAmount } from '@/fields/money'
import { ADMIN_GROUPS } from '@/lib/cms'

const price = moneyField('monthlyNet', { label: 'Monthly price (net)' })

export const MaintenancePlans: CollectionConfig = {
  slug: 'maintenance-plans',
  labels: { singular: 'Maintenance plan', plural: 'Maintenance plans' },
  admin: {
    group: ADMIN_GROUPS.sales,
    useAsTitle: 'title',
    defaultColumns: ['title', 'monthlyNet', 'availableOnline'],
    description:
      'Packages customers can subscribe to in Payments. Price changes apply to new subscriptions.',
  },
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  fields: [
    { name: 'title', type: 'text', localized: true, required: true, maxLength: 100 },
    { name: 'description', type: 'textarea', localized: true, maxLength: 600 },
    {
      ...price,
      required: true,
      admin: {
        ...price.admin,
        components: { ...price.admin?.components, Cell: storedEuroAmount.components.Cell },
      },
    },
    {
      name: 'availableOnline',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description:
          'Show this package in the customer Payments page. You can also assign it directly to a customer.',
      },
    },
  ],
}
