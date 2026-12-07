import type { Service } from '../../src/payload-types'

type Locale = 'de' | 'en'
type Copy = [de: string, en: string]
type Extra = NonNullable<NonNullable<Service['ordering']>['extras']>[number]

const scopes = {
  'ki-telefon-und-chat-assistenten': {
    language: [
      'Antworten des Assistenten in einer weiteren Sprache.',
      'Assistant responses in one additional language.',
    ],
    theme: ['das Chatfenster auf Ihrer Website', 'the chat widget on your website'],
    languagePrice: 15_000,
    languageDays: 1,
  },
  'ki-automatisierung': {
    language: [
      'Benachrichtigungen und Meldungstexte des eingerichteten Ablaufs in einer zweiten Sprache.',
      'Notifications and messages from the configured workflow in a second language.',
    ],
    theme: [
      'eine kompakte Statusansicht für den eingerichteten Ablauf',
      'a compact status view for the configured workflow',
    ],
  },
  websites: {
    language: [
      'Sprachumschalter, Navigation und Einbindung Ihrer Texte in beiden Sprachen für die enthaltenen Seiten.',
      'Language switcher, navigation and placement of your supplied content in both languages on the included pages.',
    ],
    theme: ['die im Paket enthaltenen Webseiten', 'the website pages included in your package'],
  },
  'online-shop': {
    language: [
      'Navigation, Shop und Transaktionsmails in einer zweiten Sprache.',
      'Shop navigation, storefront and transactional emails in a second language.',
    ],
    theme: [
      'die für Kundinnen und Kunden sichtbaren Shopseiten',
      'the customer-facing storefront pages',
    ],
    languagePrice: 69_000,
    languageDays: 4,
  },
  'e-rechnung-ki': {
    language: [
      'Bedienoberfläche, Formularhinweise und Meldungen der Rechnungs-App auf Deutsch und Englisch.',
      'The invoice app interface, form hints and messages in German and English.',
    ],
    theme: ['die Oberfläche der Rechnungs-App', 'the invoice app interface'],
  },
  'seo-und-ki-suche': {
    language: [
      'Seitentitel und Beschreibungen für eine vorhandene Sprachversion Ihrer Landingpage ergänzen.',
      'Add page titles and descriptions for an existing second-language version of one landing page.',
    ],
    theme: [
      'eine Landingpage auf einer Website mit kompatibler Technik',
      'one landing page on a website with compatible technology',
    ],
  },
  'software-und-apps': {
    language: [
      'Texte, Navigation und Meldungen der App in einer zweiten Sprache.',
      'App copy, navigation and messages in a second language.',
    ],
    theme: ['die im Paket enthaltene App-Oberfläche', 'the app screens included in your package'],
    languagePrice: 40_000,
    languageDays: 3,
  },
} satisfies Record<
  string,
  { language: Copy; theme: Copy; languagePrice?: number; languageDays?: number }
>

export type CatalogServiceSlug = keyof typeof scopes
export const catalogServiceSlugs = Object.keys(scopes) as CatalogServiceSlug[]

export function catalogExtras(slug: CatalogServiceSlug, locale: Locale) {
  const scope: (typeof scopes)[CatalogServiceSlug] = scopes[slug]
  const index = locale === 'de' ? 0 : 1
  const t = (de: string, en: string) => (locale === 'de' ? de : en)

  return {
    language: {
      active: true,
      icon: 'language',
      title: t('Zweite Sprache', 'Second language'),
      summary: t(
        'Erweitern Sie Ihr Projekt um eine weitere Sprache.',
        'Add one more language to your project.',
      ),
      description: scope.language[index],
      price: 'languagePrice' in scope ? scope.languagePrice : 24_000,
      days: 'languageDays' in scope ? scope.languageDays : 2,
    },
    theme: {
      active: true,
      icon: 'design',
      title: t('Heller und dunkler Modus', 'Light and dark modes'),
      summary: t('Zwei Farbvarianten mit Umschalter.', 'Two colour schemes with a theme switcher.'),
      description: t(
        `Wir gestalten ${scope.theme[0]} in einem hellen und einem dunklen Modus. Nutzer können zwischen beiden wechseln.`,
        `We style ${scope.theme[1]} in light and dark modes. Users can switch between them.`,
      ),
      price: 29_000,
      days: 2,
    },
  } satisfies Record<string, Extra>
}
