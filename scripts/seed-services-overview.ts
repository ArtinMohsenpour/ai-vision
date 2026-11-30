/**
 * Upgrades the original Services overview on an existing install.
 * Run with pnpm payload run scripts/seed-services-overview.ts.
 * Customized or unpublished pages and pending drafts are left for the editor.
 */
import { isDeepStrictEqual } from 'node:util'
import config from '@payload-config'
import {
  commitTransaction,
  createLocalReq,
  getPayload,
  initTransaction,
  killTransaction,
} from 'payload'

import type { ServicesOverview } from '../src/payload-types'
import { buttons, fullWidth, page, serviceCards } from './seed/builders'
import { contentValues } from './seed/compare'
import { servicesOverviewData } from './seed/services-overview'

const slug = 'services-overview'
const locales = ['de', 'en'] as const

function originalOverview(locale: (typeof locales)[number]) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return {
    title: t('Unsere Leistungen', 'Our services'),
    eyebrow: t('Leistungen', 'Services'),
    subtitle: t(
      'Von der Website bis zum KI-Assistenten: Wählen Sie ein Paket oder fragen Sie ein individuelles Angebot an.',
      'From websites to AI assistants: choose a package or ask for a custom quote.',
    ),
    sections: [
      fullWidth({}, [serviceCards()]),
      fullWidth(
        {
          title: t('Lassen Sie uns über Ihr Vorhaben sprechen', "Let's talk about your project"),
          subtitle: t(
            'Beschreiben Sie kurz, was Sie vorhaben. Wir melden uns mit einer ehrlichen Einschätzung.',
            "Tell us briefly what you have in mind. We'll get back to you with an honest assessment.",
          ),
          tone: 'strong',
        },
        [buttons([[t('Kontakt aufnehmen', 'Get in touch'), page('contact')]])],
      ),
    ],
  }
}

const payload = await getPayload({ config })
const req = await createLocalReq({}, payload)
await initTransaction(req)
try {
  const options = { slug, depth: 0, fallbackLocale: false, req } as const
  let safeToUpgrade = true
  for (const locale of locales) {
    // Payload sets req.locale during each operation, so use the transaction request serially.
    const published = await payload.findGlobal({ ...options, locale })
    const latest = await payload.findGlobal({ ...options, locale, draft: true })
    const { title, eyebrow, subtitle, sections, actions, seo, _status } = published
    safeToUpgrade =
      safeToUpgrade &&
      _status === 'published' &&
      isDeepStrictEqual(published, latest) &&
      isDeepStrictEqual(
        contentValues({ title, eyebrow, subtitle, sections, actions, seo }),
        contentValues(originalOverview(locale)),
      )
  }
  if (safeToUpgrade) {
    const { docs: services } = await payload.find({
      collection: 'services',
      depth: 0,
      pagination: false,
      where: { _status: { equals: 'published' } },
      req,
    })
    let actionRows: ServicesOverview['actions']
    for (const locale of locales) {
      const data = servicesOverviewData(locale, services)
      const published = await payload.updateGlobal({
        ...options,
        locale,
        data: {
          ...data,
          // Actions share their row IDs across locales; sections are localized arrays.
          actions: data.actions.map((action, index) => ({
            ...action,
            id: actionRows?.[index]?.id,
          })),
          sections: data.sections as ServicesOverview['sections'],
          _status: 'published',
        },
      })
      actionRows = published.actions
    }
    await commitTransaction(req)
    payload.logger.info('Published the new Services overview in German and English.')
  } else {
    await killTransaction(req)
    payload.logger.info(
      'Skipped Services overview because it differs from the original publication.',
    )
  }
} catch (error) {
  await killTransaction(req)
  throw error
}
process.exit(0)
