import type { Payload } from 'payload'

/** Whether a part of the website is on (Admin → Off switches). On until somebody turns it off. */
export async function switchedOn(payload: Payload, name: 'aiChat' | 'aiDrafts' | 'signUp') {
  const switches = await payload.findGlobal({
    slug: 'site-switches',
    depth: 0,
    overrideAccess: true,
  })
  return switches[name] !== false
}
