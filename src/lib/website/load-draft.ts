import config from '@payload-config'
import { getPayload } from 'payload'

import type { Product, Service, User } from '@/payload-types'
import type { WebsiteLocale } from '@/lib/pages'
import type { WebsitePage } from './load'

/**
 * Draft reads for the live preview routes (src/app/(frontend)/[locale]/preview). Never cached:
 * no `unstable_cache`, no `website` tag, so a draft can never reach the public cache. Every read
 * runs as the admin with `overrideAccess: false`; the public loaders in ./load stay untouched.
 */

/**
 * The admin signed in to /admin, or null for visitors, customers and anyone else. The preview
 * routes answer 404 unless this returns a user. `DisableAutologin` keeps a configured admin
 * auto-login from ever opening a preview.
 */
export async function previewAdmin(headers: Headers): Promise<User | null> {
  const payload = await getPayload({ config })
  const request = new Headers(headers)
  request.set('DisableAutologin', 'true')
  const { user } = await payload.auth({ headers: request })
  return user?.collection === 'users' ? user : null
}

/** The newest draft of a page global (autosave included), as the admin sees it in the form. */
export async function loadDraftPage(
  slug: 'home',
  locale: WebsiteLocale,
  user: User,
): Promise<WebsitePage> {
  const payload = await getPayload({ config })
  const page = await payload.findGlobal({
    slug,
    locale,
    fallbackLocale: 'de',
    draft: true,
    user,
    overrideAccess: false,
    depth: 1,
  })
  return page as WebsitePage
}

/** The newest draft of a service by id, or null when there is none. */
export async function loadDraftService(
  id: number,
  locale: WebsiteLocale,
  user: User,
): Promise<Service | null> {
  const payload = await getPayload({ config })
  return payload.findByID({
    collection: 'services',
    id,
    locale,
    fallbackLocale: 'de',
    draft: true,
    user,
    overrideAccess: false,
    depth: 1,
    disableErrors: true,
  })
}

/** The newest draft of a product by id, or null when there is none. */
export async function loadDraftProduct(
  id: number,
  locale: WebsiteLocale,
  user: User,
): Promise<Product | null> {
  const payload = await getPayload({ config })
  return payload.findByID({
    collection: 'products',
    id,
    locale,
    fallbackLocale: 'de',
    draft: true,
    user,
    overrideAccess: false,
    depth: 1,
    disableErrors: true,
  })
}
