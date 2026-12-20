import { describe, expect, it } from 'vitest'

import { resolveLink, richTextHref, serviceLinkSlug } from '@/lib/links'
import { mediaPath } from '@/lib/media-url'

describe('CMS links', () => {
  it('resolves website pages, service pages and external URLs', () => {
    expect(resolveLink({ type: 'internal', page: 'about' })?.href).toBe('/about')
    expect(resolveLink({ type: 'internal', page: 'home' })?.href).toBe('/')
    expect(resolveLink({ type: 'internal', service: { slug: 'websites' } })?.href).toBe('/services/websites')
    expect(resolveLink({ type: 'external', url: 'https://example.com', newTab: true })).toEqual({
      href: 'https://example.com/',
      external: true,
      newTab: true,
    })
  })

  it('drops unsafe or incomplete links', () => {
    expect(resolveLink({ type: 'internal', page: 'unknown' })).toBeNull()
    expect(resolveLink({ type: 'internal', service: 4 })).toBeNull()
    expect(resolveLink({ type: 'internal' })).toBeNull()
    expect(resolveLink({ type: 'page', page: 'about' })).toBeNull()
    expect(resolveLink({ type: 'external', url: 'javascript:alert(1)' })).toBeNull()
    expect(resolveLink({ type: 'external', url: 'https://user:pass@example.com' })).toBeNull()
  })

  it('finds the service a rich-text link points at, by its internal or German path', () => {
    expect(serviceLinkSlug('/services/websites')).toBe('websites')
    expect(serviceLinkSlug('/leistungen/websites')).toBe('websites')
    expect(serviceLinkSlug('/leistungen/websites/')).toBe('websites')
    expect(serviceLinkSlug('/leistungen/websites/order?extras=a')).toBe('websites')
    expect(serviceLinkSlug('/leistungen/websites/quote#form')).toBe('websites')
    expect(serviceLinkSlug('/services/websites/order')).toBe('websites')
    for (const url of [
      '/leistungen',
      '/services',
      '/leistungen/websites/other',
      '/ueber-uns',
      '/ratgeber/websites',
      'https://example.com/leistungen/websites',
      '/en/services/websites',
      null,
    ]) {
      expect(serviceLinkSlug(url), String(url)).toBeUndefined()
    }
  })

  it('prefixes local rich-text links with /en for English and translates them for German', () => {
    expect(richTextHref('/about', 'en')).toBe('/en/about')
    expect(richTextHref('/', 'en')).toBe('/en')
    expect(richTextHref('/about', 'de')).toBe('/ueber-uns')
    expect(richTextHref('/services/websites/order?extras=a', 'de')).toBe(
      '/leistungen/websites/order?extras=a',
    )
    expect(richTextHref('/faq', 'de')).toBe('/faq')
    expect(richTextHref('/', 'de')).toBe('/')
    expect(richTextHref('mailto:hello@example.com', 'de')).toBe('mailto:hello@example.com')
    expect(richTextHref('https://example.com', 'de')).toBe('https://example.com/')
    expect(richTextHref('javascript:alert(1)', 'de')).toBeNull()
  })

  it('renders only media files from this site, as relative paths', () => {
    const origin = new URL(process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000').origin
    expect(mediaPath(`${origin}/api/media/file/photo.webp`)).toBe('/api/media/file/photo.webp')
    expect(mediaPath('/api/media/file/logo.svg')).toBe('/api/media/file/logo.svg')
    expect(mediaPath('https://evil.example/api/media/file/photo.webp')).toBeNull()
    expect(mediaPath(`${origin}/admin`)).toBeNull()
    expect(mediaPath(null)).toBeNull()
  })
})
