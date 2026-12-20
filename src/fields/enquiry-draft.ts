import type { UIField } from 'payload'

import { enquiryAssistantConfig } from '@/lib/enquiry-assistant/config'
import type { EnquiryCollection } from '@/lib/enquiry-assistant/types'

/** The admin's "AI draft" box on a saved enquiry (see src/components/admin/enquiry-draft.tsx). */
export const enquiryDraftField = (collection: EnquiryCollection): UIField => ({
  name: 'aiDraft',
  type: 'ui',
  admin: {
    condition: (data) => Boolean(data?.id),
    components: {
      Field: {
        path: '/components/admin/enquiry-draft',
        clientProps: { collection, enabled: enquiryAssistantConfig() !== null },
      },
    },
  },
})
