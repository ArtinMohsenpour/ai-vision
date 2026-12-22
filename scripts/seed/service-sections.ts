/** Sections shared by the service pages with written content (service-content.ts, ai-start.ts). */
import { buttons, cards, faq, fullWidth, offer, page, processFlow } from './builders'
import type { ServiceContent } from './service-content'

type Locale = 'de' | 'en'
const pick = (locale: Locale) => (de: string, en: string) => (locale === 'de' ? de : en)

export const contactCta = (locale: Locale) => {
  const t = pick(locale)
  return fullWidth(
    {
      title: t('Lassen Sie uns über Ihr Vorhaben sprechen', "Let's talk about your project"),
      subtitle: t(
        'Beschreiben Sie kurz, was Sie vorhaben. Wir melden uns mit einer ehrlichen Einschätzung.',
        "Tell us briefly what you have in mind. We'll get back to you with an honest assessment.",
      ),
      tone: 'strong',
    },
    [buttons([[t('Kontakt aufnehmen', 'Get in touch'), page('contact')]])],
  )
}

/** The sections of a service page with written content; `selfId` adds "Package and price". */
export function serviceSections(content: ServiceContent, locale: Locale, selfId?: number) {
  const t = pick(locale)
  const tr = ([de, en]: [string, string]) => t(de, en)
  const heading = (section: { eyebrow: [string, string]; title: [string, string]; subtitle?: [string, string] }) => ({
    eyebrow: tr(section.eyebrow),
    title: tr(section.title),
    ...(section.subtitle ? { subtitle: tr(section.subtitle) } : {}),
  })
  return [
    // Open columns and the numbered flow instead of card grids (see design.md).
    fullWidth(heading(content.audience), [
      cards(content.audience.cards.map(([title, body, icon]) => [tr(title), tr(body), icon]), { style: 'open' }),
    ]),
    fullWidth({ ...heading(content.benefits), tone: 'surface', headingPosition: 'beside' }, [
      cards(content.benefits.cards.map(([title, body, icon, tag]) => [tr(title), tr(body), icon, tr(tag)]), { style: 'open' }),
    ]),
    fullWidth(heading(content.steps), [
      processFlow(content.steps.steps.map(([title, body, icon]) => ({ title: tr(title), text: tr(body), icon }))),
      buttons([[t('Unser Ablauf im Detail', 'Our process in detail'), page('how-it-works'), 'secondary']]),
    ]),
    ...(selfId
      ? [
          fullWidth(heading(content.price), [
            offer(selfId, 'extras'),
            buttons([[t('Alle Preise ansehen', 'View all prices'), page('pricing'), 'secondary']]),
          ]),
        ]
      : []),
    fullWidth({ eyebrow: 'FAQ', title: t('Häufige Fragen', 'Frequently asked questions') }, [
      faq(content.faq.map(([question, answer]) => [tr(question), tr(answer)])),
    ]),
    contactCta(locale),
  ]
}
