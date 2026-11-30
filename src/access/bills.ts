import type { FieldAccess } from 'payload'

import type { Bill } from '@/payload-types'

/** Bill content can be edited only while it is a draft; the admin then shows it read-only. */
export const editableWhileDraft: FieldAccess<Bill> = ({ doc }) => !doc || doc.status === 'draft'
