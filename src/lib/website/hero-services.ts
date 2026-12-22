import type { Service } from '@/payload-types'

/** The service map around the wordmark has six places. */
export const HERO_SERVICE_COUNT = 6

/** The services in the home page hero: the first six with "Show in home page hero" ticked. */
export const heroServices = <T extends Pick<Service, 'showInHero'>>(services: T[]): T[] =>
  services.filter(({ showInHero }) => showInHero !== false).slice(0, HERO_SERVICE_COUNT)
