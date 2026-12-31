import type { Field, GlobalConfig } from 'payload'

import { isAdmin } from '@/access'
import { ADMIN_GROUPS } from '@/lib/cms'

const onOff = (name: string, label: string, description: string): Field => ({
  name,
  label,
  type: 'checkbox',
  defaultValue: true,
  admin: { description },
})

/**
 * Turns parts of the website off at once, without a deployment, when costs or abuse rise
 * (docs/security.md). Read on every request, never cached. Online ordering has its own switch in
 * the shop settings.
 */
export const SiteSwitches: GlobalConfig = {
  slug: 'site-switches',
  label: 'Off switches',
  admin: {
    group: ADMIN_GROUPS.settings,
    description:
      'Untick and save to stop a part of the website at once. Online ordering is in Shop settings.',
  },
  access: { read: isAdmin, update: isAdmin },
  fields: [
    onOff(
      'aiChat',
      'AI answers in the website chat',
      'Off: the chat still suggests matching pages, but nothing goes to Google Gemini and nothing is charged.',
    ),
    onOff(
      'aiDrafts',
      'AI reply drafts for enquiries',
      'Off: new enquiries arrive as usual, without a draft. No enquiry text leaves the website.',
    ),
    onOff(
      'signUp',
      'New customer accounts',
      'Off: nobody can create an account. Existing customers sign in as usual.',
    ),
  ],
}
