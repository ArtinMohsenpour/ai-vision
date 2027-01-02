import { describe, expect, it } from 'vitest'

import { GERMAN_SEGMENTS, internalPath, publicPath, redirectTarget } from '@/i18n/paths'
import { localizedPath } from '@/i18n/routing'
import { resolveLink, richTextHref } from '@/lib/links'

const entries = Object.entries(GERMAN_SEGMENTS)

describe('German path table', () => {
  it('has exactly the agreed segments', () => {
    expect(GERMAN_SEGMENTS).toEqual({
      about: 'ueber-uns',
      pricing: 'preise',
      'how-it-works': 'so-arbeiten-wir',
      contact: 'kontakt',
      privacy: 'datenschutz',
      terms: 'agb',
      services: 'leistungen',
      products: 'produkte',
      guides: 'ratgeber',
    })
  })

  it.each(entries)('translates /%s to /%s for German only', (internal, german) => {
    expect(publicPath('de', `/${internal}`)).toBe(`/${german}`)
    expect(publicPath('de', `/${internal}/some-slug`)).toBe(`/${german}/some-slug`)
    expect(publicPath('en', `/${internal}`)).toBe(`/${internal}`)
    expect(publicPath('en', `/${internal}/some-slug`)).toBe(`/${internal}/some-slug`)
  })

  it.each(entries)('maps /%s back from its German path', (internal) => {
    for (const path of [`/${internal}`, `/${internal}/some-slug`]) {
      expect(internalPath(publicPath('de', path))).toBe(path)
    }
  })

  it('translates German paths', () => {
    expect(publicPath('de', '/about')).toBe('/ueber-uns')
    expect(publicPath('en', '/about')).toBe('/about')
  })

  it('translates only the first segment and keeps the query and hash', () => {
    expect(publicPath('de', '/services/websites/order?extras=a,b#x')).toBe(
      '/leistungen/websites/order?extras=a,b#x',
    )
    expect(publicPath('de', '/about?ref=nav')).toBe('/ueber-uns?ref=nav')
    expect(publicPath('de', '/about#team')).toBe('/ueber-uns#team')
    expect(publicPath('de', '/services/about')).toBe('/leistungen/about')
  })

  it('leaves paths outside the table unchanged', () => {
    for (const path of ['/faq', '/impressum', '/', '/account/orders', '/login?next=%2Fabout']) {
      expect(publicPath('de', path)).toBe(path)
    }
  })

  it('translates only whole segments', () => {
    expect(publicPath('de', '/aboutness')).toBe('/aboutness')
    expect(internalPath('/aboutness')).toBe('/aboutness')
    expect(internalPath('/ueber-unsere')).toBe('/ueber-unsere')
  })

  it('passes unknown and internal segments through internalPath unchanged', () => {
    for (const path of ['/', '/faq', '/about', '/services/x', '/account/orders', '/constructor']) {
      expect(internalPath(path)).toBe(path)
    }
    expect(publicPath('de', '/constructor')).toBe('/constructor')
  })

  it('keeps the query and hash when mapping back', () => {
    expect(internalPath('/leistungen/x/order?extras=a#summary')).toBe(
      '/services/x/order?extras=a#summary',
    )
  })
})

describe('localizedPath with the path table', () => {
  it('builds German paths without a prefix and English paths with /en', () => {
    expect(localizedPath('de', '/guides')).toBe('/ratgeber')
    expect(localizedPath('de', '/services/x/quote')).toBe('/leistungen/x/quote')
    expect(localizedPath('en', '/guides/x')).toBe('/en/guides/x')
    expect(localizedPath('en', '/services')).toBe('/en/services')
    expect(localizedPath('de', '/')).toBe('/')
    expect(localizedPath('en', '/')).toBe('/en')
  })

  it('also accepts German public paths, as CMS editors may type them', () => {
    expect(localizedPath('en', '/ueber-uns')).toBe('/en/about')
    expect(localizedPath('de', '/ueber-uns')).toBe('/ueber-uns')
    expect(localizedPath('en', '/leistungen/x')).toBe('/en/services/x')
    expect(localizedPath('de', '/leistungen/x/order?extras=a#summary')).toBe(
      '/leistungen/x/order?extras=a#summary',
    )
  })
})

describe('redirectTarget', () => {
  it('sends old German paths to the German path', () => {
    expect(redirectTarget('/about')).toBe('/ueber-uns')
    expect(redirectTarget('/services')).toBe('/leistungen')
    expect(redirectTarget('/services/x/order')).toBe('/leistungen/x/order')
  })

  it('drops /de and translates the segment in one step', () => {
    expect(redirectTarget('/de/about')).toBe('/ueber-uns')
    expect(redirectTarget('/de/services/x/quote')).toBe('/leistungen/x/quote')
    expect(redirectTarget('/de/ueber-uns')).toBe('/ueber-uns')
    expect(redirectTarget('/de/faq')).toBe('/faq')
    expect(redirectTarget('/de')).toBe('/')
  })

  it('sends German segments under /en to the English path', () => {
    expect(redirectTarget('/en/leistungen/x')).toBe('/en/services/x')
    expect(redirectTarget('/en/ueber-uns')).toBe('/en/about')
    expect(redirectTarget('/en/leistungen')).toBe('/en/services')
  })

  it('sends the old chat assistant address to the new one in one step', () => {
    const old = 'ki-telefon-und-chat-assistenten'
    expect(redirectTarget(`/leistungen/${old}`)).toBe('/leistungen/ki-chat-assistenten')
    expect(redirectTarget(`/services/${old}/order`)).toBe('/leistungen/ki-chat-assistenten/order')
    expect(redirectTarget(`/de/services/${old}`)).toBe('/leistungen/ki-chat-assistenten')
    expect(redirectTarget(`/en/services/${old}/quote`)).toBe('/en/services/ki-chat-assistenten/quote')
    expect(redirectTarget(`/en/leistungen/${old}`)).toBe('/en/services/ki-chat-assistenten')
    expect(redirectTarget(`/leistungen/${old}-x`)).toBeNull()
    expect(redirectTarget('/leistungen/ki-chat-assistenten')).toBeNull()
  })

  it('leaves canonical paths and paths outside the table alone', () => {
    for (const path of [
      '/ueber-uns',
      '/en/about',
      '/faq',
      '/',
      '/impressum',
      '/leistungen',
      '/leistungen/x/order',
      '/account/orders',
      '/login',
      '/en',
      '/en/faq',
      '/en/services/x/quote',
      '/en/account/orders',
      '/aboutness',
      '/dex',
      '/english',
    ]) {
      expect(redirectTarget(path)).toBeNull()
    }
  })

  it.each(entries)('redirects every wrong form of /%s once, without chains', (internal, german) => {
    for (const path of [
      `/${internal}`,
      `/${internal}/x/order`,
      `/de/${internal}`,
      `/de/${german}/x`,
      `/en/${german}`,
      `/en/${german}/x/quote`,
      `/de/en/${german}`,
    ]) {
      const target = redirectTarget(path)
      expect(target, path).not.toBeNull()
      expect(redirectTarget(target!), `${path} → ${target}`).toBeNull()
    }
  })
})

describe('links stay internal until rendered', () => {
  it('renders stored rich-text links as the public path (Review Focus 2)', () => {
    expect(richTextHref('/about', 'de')).toBe('/ueber-uns')
    expect(richTextHref('/services/x', 'de')).toBe('/leistungen/x')
    expect(richTextHref('/about', 'en')).toBe('/en/about')
  })

  it('resolves CMS links to internal paths', () => {
    expect(resolveLink({ type: 'internal', page: 'about' })?.href).toBe('/about')
  })
})
