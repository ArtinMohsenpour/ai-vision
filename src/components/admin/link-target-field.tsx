import type { SelectFieldServerComponent } from 'payload'

import { websitePages } from '@/lib/pages'
import { LinkTargetPicker, type TargetGroup } from './link-target-picker'

type Target = {
  id: number
  title?: string | null
  slug?: string | null
  _status?: string | null
}
type Targets = { services: Target[]; products: Target[] }

/**
 * Admin field for an internal link (src/fields/link.ts): one picker with every website page,
 * service page and product page, grouped and color-coded. The last two are read once per form
 * render.
 */
const LinkTargetField: SelectFieldServerComponent = async ({
  clientField,
  path,
  payload,
  req,
  readOnly,
}) => {
  const context = req.context as { linkTargets?: Promise<Targets> }
  const load = async (collection: 'services' | 'products') => {
    const { docs } = await payload.find({
      collection,
      depth: 0,
      draft: true,
      locale: req.locale ?? 'de',
      pagination: false,
      select: { title: true, slug: true, _status: true },
      sort: 'title',
      req,
    })
    return docs as Target[]
  }
  context.linkTargets ??= (async () => ({
    services: await load('services'),
    products: await load('products'),
  }))()
  const { services, products } = await context.linkTargets
  const options = (kind: 'service' | 'product', path: string, targets: Target[]) =>
    targets.map(({ id, title, slug, _status }) => ({
      label: `${title || slug} · ${path}/${slug}${_status === 'published' ? '' : ' (draft)'}`,
      value: `${kind}:${id}`,
    }))

  const groups: TargetGroup[] = [
    {
      label: 'Website pages',
      options: websitePages.map(({ slug, en, path: url }) => ({
        label: `${en} · ${url}`,
        value: `page:${slug}`,
      })),
    },
    {
      label: 'Service pages',
      options: options('service', '/services', services),
    },
    {
      label: 'Product pages',
      options: options('product', '/products', products),
    },
  ]

  return (
    <LinkTargetPicker
      path={path}
      label={typeof clientField.label === 'string' ? clientField.label : 'Page'}
      groups={groups}
      readOnly={readOnly}
    />
  )
}

export default LinkTargetField
