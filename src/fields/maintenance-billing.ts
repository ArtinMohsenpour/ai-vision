import type { GroupField } from 'payload'

import { isAdminField } from '@/access'

/** `controls`: replacement offers and cancellation with notice; products have their own. */
export function maintenanceBillingField({
  label = 'Automatic maintenance and hosting billing',
  controls = true,
}: { label?: string; controls?: boolean } = {}): GroupField {
  const admin = { readOnly: true }
  return {
    name: 'maintenanceBilling',
    label,
    type: 'group',
    admin: { description: 'Subscription and latest renewal status synchronized from Stripe.' },
    fields: [
      { name: 'sessionId', type: 'text', admin, access: { read: isAdminField } },
      { name: 'attempt', type: 'text', admin, access: { read: isAdminField } },
      { name: 'subscriptionId', type: 'text', index: true, admin, access: { read: isAdminField } },
      { name: 'plan', type: 'select', options: ['basic', 'plus'], admin },
      { name: 'monthlyNet', label: 'Monthly subscription total (net, cents)', type: 'number', admin },
      { name: 'authorizedAt', type: 'date', admin },
      { name: 'consentedAt', type: 'date', admin },
      { name: 'status', type: 'text', admin },
      { name: 'renewsAt', type: 'date', admin },
      { name: 'endsAt', type: 'date', admin },
      { name: 'invoiceStatus', type: 'text', admin },
      { name: 'invoiceUrl', type: 'text', admin },
      ...(controls
        ? [
            {
              name: 'maintenanceControls',
              type: 'ui' as const,
              admin: { components: { Field: '/components/admin/maintenance-controls' } },
            },
          ]
        : []),
    ],
  }
}
