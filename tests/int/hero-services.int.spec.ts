import { describe, expect, it } from 'vitest'

import { heroServices } from '@/lib/website/hero-services'

import { serviceSeeds } from '../../scripts/seed/content'

const service = (id: number, showInHero?: boolean | null) => ({ id, showInHero })

describe('heroServices', () => {
  it('keeps the order, leaves out unticked services and stops at six', () => {
    const services = [service(1, false), service(2, true), service(3, null), service(4), ...[5, 6, 7, 8].map((id) => service(id, true))]
    expect(heroServices(services).map(({ id }) => id)).toEqual([2, 3, 4, 5, 6, 7])
  })

  it('shows six starter services: the AI starter package instead of the chat assistant', () => {
    const active = serviceSeeds.filter((seed) => !('active' in seed && seed.active === false))
    const slugs = heroServices(
      [...active]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((seed) => ({ slug: seed.slug, showInHero: 'showInHero' in seed ? seed.showInHero : true })),
    ).map(({ slug }) => slug)
    expect(slugs).toHaveLength(6)
    expect(slugs).toContain('ki-einstieg')
    expect(slugs).not.toContain('ki-chat-assistenten')
    expect(active).toHaveLength(7)
  })
})
