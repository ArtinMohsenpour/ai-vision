/**
 * Starter content in German and English. Both languages are built by the same functions, so
 * arrays have the same structure in each locale. No prices, contact details, client names or
 * legal texts are invented: those must come from the company and are marked as placeholders.
 */
import { aboutData } from './about'
import { E_INVOICE_SLUG, eInvoiceContent, eInvoiceOrdering, eInvoiceSeed, eInvoiceSeo } from './e-invoice'
import { catalogExtras } from './service-extras'
import { faqData } from './faq'
import { howItWorksData } from './how-it-works'
import { serviceContent } from './service-content'
import { ONLINE_SHOP_SLUG, onlineShopSeed, onlineShopService } from './online-shop'
import { servicesOverviewData } from './services-overview'
import {
  action,
  buttons,
  cards,
  comparison,
  faq,
  fullWidth,
  navLink,
  offer,
  page,
  pricingTable,
  service,
  steps,
  testimonials,
  text,
  twoColumns,
  whoWeHelp,
} from './builders'

export type Locale = 'de' | 'en'
/** Published services by slug, so starter content can link to them. */
type ServiceRef = { id: number; slug: string }
const pick = (locale: Locale) => (de: string, en: string) => (locale === 'de' ? de : en)

export const serviceSeeds = [
  {
    slug: 'ki-telefon-und-chat-assistenten',
    sortOrder: 10,
    de: {
      title: 'KI-Telefon- und Chat-Assistenten',
      summary:
        'Ein Assistent, der Anrufe und Chat-Anfragen rund um die Uhr annimmt, häufige Fragen beantwortet und Termine oder Rückrufe aufnimmt.',
      points: ['Erreichbar auch außerhalb der Öffnungszeiten', 'Antworten auf Basis Ihrer eigenen Informationen', 'Übergabe an Ihr Team, wenn es nötig ist'],
    },
    en: {
      title: 'AI phone and chat assistants',
      summary:
        'An assistant that answers calls and chat messages around the clock, handles common questions and takes bookings or callback requests.',
      points: ['Reachable outside opening hours', 'Answers based on your own information', 'Hands over to your team when needed'],
    },
  },
  {
    slug: 'ki-automatisierung',
    sortOrder: 20,
    de: {
      title: 'KI-Automatisierung mit n8n',
      summary:
        'Wiederkehrende Abläufe wie Anfragen, Rechnungen oder Datenübertragungen automatisieren, damit Ihr Team Zeit für die eigentliche Arbeit hat.',
      points: ['Verbindet die Tools, die Sie bereits nutzen', 'Selbst gehostet möglich', 'Nachvollziehbare, dokumentierte Abläufe'],
    },
    en: {
      title: 'AI automation with n8n',
      summary:
        'Automate repeating work such as enquiries, invoices or data transfers, so your team has time for the work that matters.',
      points: ['Connects the tools you already use', 'Can be self-hosted', 'Clear, documented workflows'],
    },
  },
  {
    slug: 'websites',
    sortOrder: 30,
    de: {
      title: 'Websites',
      summary:
        'Schnelle, gut auffindbare Websites für kleine Unternehmen, die Sie selbst pflegen können – zweisprachig, wenn Sie möchten.',
      points: ['Für Smartphone, Tablet und Desktop', 'Inhalte selbst bearbeiten', 'Barrierearm und datensparsam'],
    },
    en: {
      title: 'Websites',
      summary:
        'Fast websites for small businesses that are easy to find and easy to update yourself, in two languages if you like.',
      points: ['Works on phone, tablet and desktop', 'Edit the content yourself', 'Accessible and privacy-friendly'],
    },
  },
  {
    slug: 'seo-und-ki-suche',
    sortOrder: 40,
    active: false,
    de: {
      title: 'SEO und KI-Suche',
      summary:
        'Damit Kundinnen und Kunden Sie finden – in Google, in Karten-Apps und in KI-Assistenten wie ChatGPT.',
      points: ['Technische Prüfung Ihrer Website', 'Inhalte, die echte Fragen beantworten', 'Lokale Sichtbarkeit'],
    },
    en: {
      title: 'SEO and AI search',
      summary: 'Help customers find you in Google, in map apps and in AI assistants such as ChatGPT.',
      points: ['Technical review of your website', 'Content that answers real questions', 'Local visibility'],
    },
  },
  eInvoiceSeed,
  {
    slug: 'software-und-apps',
    sortOrder: 50,
    de: {
      title: 'Individuelle Software und Apps',
      summary:
        'Wenn Standardsoftware nicht passt: Web-Apps, interne Tools und Schnittstellen, zugeschnitten auf Ihre Abläufe.',
      points: ['Klarer Umfang vor dem Start', 'Schrittweise Lieferung', 'Wartung nach dem Start'],
    },
    en: {
      title: 'Custom software and apps',
      summary: "When off-the-shelf software doesn't fit: web apps, internal tools and integrations built around how you work.",
      points: ['Clear scope before we start', 'Delivered in steps', 'Maintenance after launch'],
    },
  },
  // Last, so the services it links to (SEO) exist when the seed creates it.
  onlineShopSeed,
] as const

const contactCta = (locale: Locale) => {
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

/**
 * One service page. Services with written content (scripts/seed/service-content.ts) get the full
 * page: who it is for, advantages, process, package and price, FAQ and a call to action. The
 * "Package and price" section needs the service's own id, so it is added once the service exists
 * (`selfId`); until then the page has every other section.
 */
export function serviceData(
  seed: (typeof serviceSeeds)[number],
  locale: Locale,
  selfId?: number,
  services: ServiceRef[] = [],
) {
  if (seed.slug === ONLINE_SHOP_SLUG) {
    const seoServiceId = services.find((entry) => entry.slug === 'seo-und-ki-suche')?.id
    return onlineShopService(locale, selfId, seoServiceId)
  }
  const t = pick(locale)
  const copy = seed[locale]
  const content = seed.slug === E_INVOICE_SLUG ? eInvoiceContent : serviceContent[seed.slug]
  const tr = ([de, en]: [string, string]) => t(de, en)
  const base = {
    slug: seed.slug,
    sortOrder: seed.sortOrder,
    title: copy.title,
    summary: copy.summary,
    ...('active' in seed ? { active: seed.active } : {}),
    ...(seed.slug === E_INVOICE_SLUG
      ? { ordering: eInvoiceOrdering(locale), seo: eInvoiceSeo[locale] }
      : { ordering: { extras: Object.values(catalogExtras(seed.slug, locale)) } }),
  }
  if (!content) {
    return {
      ...base,
      keyPoints: copy.points.map((point) => ({ text: point })),
    sections: [
      twoColumns(
        { title: t('Was Sie bekommen', 'What you get') },
        [
          text(
            t(
              `${copy.summary}\n\nWir klären zuerst, was Sie erreichen möchten, und schlagen dann eine Lösung vor, die zu Ihrem Budget und Ihren Abläufen passt.`,
              `${copy.summary}\n\nWe first clarify what you want to achieve, then propose a solution that fits your budget and the way you work.`,
            ),
          ),
        ],
        [
          cards(
            [
              [t('Gespräch', 'Conversation'), t('Wir verstehen Ihr Ziel und Ihren Alltag.', 'We learn your goal and your day-to-day work.')],
              [t('Angebot', 'Quote'), t('Fester Umfang, fester Preis.', 'A fixed scope at a fixed price.')],
              [t('Umsetzung', 'Delivery'), t('Schrittweise, mit Zwischenständen.', 'In steps, with regular previews.')],
            ],
            true,
          ),
        ],
      ),
      fullWidth({ title: t('Pakete und Preise', 'Packages and prices'), tone: 'surface' }, [
        text(
          t(
            'Pakete mit Festpreis und optionalen Erweiterungen finden Sie bald hier. Für individuelle Vorhaben erstellen wir ein Angebot.',
            'Fixed-price packages with optional add-ons will be listed here soon. For custom projects we prepare a quote.',
          ),
        ),
        buttons([[t('Projekt anfragen', 'Start a project'), page('contact')]]),
      ]),
    ],
  }
  }
  const heading = (section: { eyebrow: [string, string]; title: [string, string]; subtitle?: [string, string] }) => ({
    eyebrow: tr(section.eyebrow),
    title: tr(section.title),
    ...(section.subtitle ? { subtitle: tr(section.subtitle) } : {}),
  })
  return {
    ...base,
    keyPoints: content.points.map((point) => ({ text: tr(point) })),
    sections: [
      fullWidth(heading(content.audience), [
        cards(content.audience.cards.map(([title, body, icon]) => [tr(title), tr(body), icon])),
      ]),
      fullWidth({ ...heading(content.benefits), tone: 'surface', headingPosition: 'beside' }, [
        cards(content.benefits.cards.map(([title, body, icon, tag]) => [tr(title), tr(body), icon, tr(tag)])),
      ]),
      fullWidth(heading(content.steps), [
        steps(content.steps.steps.map(([title, body, icon]) => [tr(title), tr(body), icon])),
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
    ],
  }
}

const legalPlaceholder = (locale: Locale, title: string) => {
  const t = pick(locale)
  return {
    title,
    sections: [
      fullWidth({}, [
        text(
          t(
            '**Platzhalter:** Dieser Text muss vor dem Start durch den geprüften Rechtstext ersetzt werden.',
            '**Placeholder:** Replace this text with the reviewed legal text before launch.',
          ),
        ),
      ]),
    ],
    seo: { noIndex: true },
  }
}

export function pageData(locale: Locale, services: ServiceRef[] = []): Record<string, Record<string, unknown>> {
  const t = pick(locale)
  const serviceId = (slug: string) => services.find((entry) => entry.slug === slug)?.id
  return {
    home: {
      eyebrow: t('Software- und KI-Studio aus Köln', 'Software and AI studio in Cologne'),
      title: t('Software, Websites und KI für Ihr Unternehmen', 'Software, websites and AI for your business'),
      subtitle: t(
        'Wir helfen Selbstständigen, Läden, Restaurants und kleinen Unternehmen, Zeit zu sparen und online gefunden zu werden – mit klaren Paketen und festen Preisen.',
        'We help freelancers, shops, restaurants and small companies save time and get found online, with clear packages and fixed prices.',
      ),
      actions: [
        action(t('Leistungen ansehen', 'View services'), page('services-overview')),
        action(t('Kontakt', 'Contact'), page('contact'), 'secondary'),
      ],
      sections: [
        fullWidth(
          {
            eyebrow: t('Warum Rheino', 'Why Rheino'),
            title: t('Warum mit uns arbeiten', 'Why work with us'),
            subtitle: t(
              'Ein kleines Studio mit festen Preisen, klarer Sprache und Servern in Deutschland.',
              'A small studio with fixed prices, plain language and servers in Germany.',
            ),
            tone: 'surface',
            headingPosition: 'beside',
          },
          [
            cards([
              [t('Feste Preise', 'Fixed prices'), t('Sie wissen vorher, was es kostet.', 'You know the cost before we start.'), 'payment', t('Festpreis pro Paket', 'Fixed price per package')],
              [t('Für kleine Unternehmen', 'Built for small businesses'), t('Lösungen in einer Größe, die zu Ihnen passt.', 'Solutions sized to fit your business.'), 'shop', t('Läden · Restaurants · Selbstständige', 'Shops · restaurants · freelancers')],
              [t('Daten in Deutschland', 'Data in Germany'), t('Hosting in Deutschland, datensparsam umgesetzt.', 'Hosted in Germany, built with privacy in mind.'), 'shield', t('Server bei Hetzner in Deutschland', 'Hetzner servers in Germany')],
            ]),
          ],
        ),
        fullWidth(
          {
            eyebrow: t('Ablauf', 'Process'),
            title: t('So arbeiten wir', 'How we work'),
            subtitle: t('Vom ersten Gespräch bis nach dem Start – in vier klaren Schritten.', 'From the first conversation to after launch, in four clear steps.'),
          },
          [
            steps([
              [t('Gespräch', 'Conversation'), t('Sie beschreiben Ihr Vorhaben, wir klären Ziele und Umfang.', 'You describe your project; we clarify goals and scope.'), 'chatbot', ['googlemeet', 'whatsapp']],
              [t('Paket oder Angebot', 'Package or quote'), t('Sie bestellen ein Paket oder erhalten ein Angebot zum Festpreis.', 'You order a package or receive a fixed-price quote.'), 'payment', ['stripe']],
              [t('Umsetzung', 'Delivery'), t('Wir setzen um und zeigen Ihnen regelmäßig Zwischenstände.', 'We build it and show you regular previews.'), 'code', ['nextdotjs', 'payloadcms', 'n8n']],
              [t('Start und Betreuung', 'Launch and care'), t('Gemeinsamer Test, dann live. Auf Wunsch übernehmen wir die Wartung.', 'We test together, then go live. If you like, we handle maintenance.'), 'launch', ['hetzner']],
            ]),
            buttons([[t('Ablauf im Detail', 'The process in detail'), page('how-it-works'), 'secondary']]),
          ],
        ),
        fullWidth(
          {
            eyebrow: t('Kundenstimmen', 'Testimonials'),
            title: t('Was unsere Kunden sagen', 'What our customers say'),
            tone: 'surface',
          },
          [
            // Placeholders only: replace with real, approved customer feedback before launch.
            testimonials([
              [
                t('Platzhalter: Hier steht ein echtes Zitat, zum Beispiel zum KI-Assistenten eines Restaurants.', 'Placeholder: a real quote goes here, for example about a restaurant’s AI assistant.'),
                t('Platzhalter Kundenname', 'Placeholder customer name'),
                t('Restaurant · vor dem Start ersetzen', 'Restaurant · replace before launch'),
              ],
              [
                t('Platzhalter: Hier steht ein echtes Zitat, zum Beispiel zur neuen Website eines Ladens.', 'Placeholder: a real quote goes here, for example about a shop’s new website.'),
                t('Platzhalter Kundenname', 'Placeholder customer name'),
                t('Laden · vor dem Start ersetzen', 'Shop · replace before launch'),
              ],
              [
                t('Platzhalter: Hier steht ein echtes Zitat, zum Beispiel zu einer Automatisierung.', 'Placeholder: a real quote goes here, for example about an automation.'),
                t('Platzhalter Kundenname', 'Placeholder customer name'),
                t('Selbstständig · vor dem Start ersetzen', 'Freelancer · replace before launch'),
              ],
            ]),
          ],
        ),
        fullWidth(
          {
            eyebrow: t('Für wen', 'Who we help'),
            title: t('Was wir für Unternehmen wie Ihres bauen', 'What we build for businesses like yours'),
            subtitle: t('Typische Aufgaben aus dem Alltag – und wie wir sie lösen.', 'Everyday problems, and how we solve them.'),
          },
          [
            whoWeHelp([
              [
                t('Restaurants', 'Restaurants'),
                t('Das Telefon klingelt im Service, Reservierungen gehen verloren.', 'The phone rings during service and bookings get lost.'),
                t('Ein KI-Assistent beantwortet Fragen und nimmt Reservierungen an – rund um die Uhr.', 'An AI assistant answers questions and takes bookings, day and night.'),
                'restaurant',
                serviceId('ki-telefon-und-chat-assistenten'),
              ],
              [
                t('Läden', 'Shops'),
                t('Kundinnen und Kunden finden Sie online nicht.', "Customers can't find you online."),
                t('Eine schnelle Website mit Öffnungszeiten und lokaler Suchmaschinenoptimierung.', 'A fast website with opening hours and local search optimisation.'),
                'shop',
                serviceId('websites'),
              ],
              [
                t('Selbstständige', 'Freelancers'),
                t('Angebote, Rechnungen und E-Mails kosten jeden Abend Zeit.', 'Quotes, invoices and emails eat your evenings.'),
                t('Automatisierungen erledigen wiederkehrende Aufgaben im Hintergrund.', 'Automations handle the repetitive work in the background.'),
                'briefcase',
                serviceId('ki-automatisierung'),
              ],
              [
                t('Handwerk', 'Trades'),
                t('Aufträge und Termine stehen auf Zetteln und in Chats.', 'Jobs and appointments live on paper and in chats.'),
                t('Eine einfache App, in der alle Aufträge an einem Ort sind.', 'A simple app that keeps every job in one place.'),
                'tools',
                serviceId('software-und-apps'),
              ],
            ]),
          ],
        ),
        contactCta(locale),
      ],
    },
    'services-overview': servicesOverviewData(locale, services),
    pricing: {
      eyebrow: t('Pakete & Preise', 'Packages & pricing'),
      title: t('Klare Pakete, feste Preise', 'Clear packages, fixed prices'),
      subtitle: t(
        'Sie wählen ein Paket, ergänzen nur, was Sie brauchen – und wissen vor dem Start, was es kostet. Ohne Kleingedrucktes.',
        'Choose a package, add only what you need, and know the cost before we start. No small print.',
      ),
      sections: [
        fullWidth({}, [
          pricingTable([
            [
              t('Wartung & Betreuung', 'Maintenance & care'),
              t('Ab 50 € im Monat', 'From €50 a month'),
              t(
                'Wir halten Ihre Lösung sicher und aktuell – **Websites ab 50 €, Software ab 100 €** im Monat. **Wartung Plus** für Websites: **200 €**, alle Extras inklusive. Wählen Sie den Plan direkt bei der Bestellung.',
                'We keep your solution secure and up to date – **websites from €50, software from €100** a month. **Maintenance Plus** for websites: **€200**, every extra covered. Choose your plan right when you order.',
              ),
              [
                t('Updates und Sicherheitskorrekturen inklusive', 'Updates and security fixes included'),
                t('Eine kleine Änderung (bis 30 Minuten) pro Monat kostenlos', 'One small change (up to 30 minutes) free every month'),
                t('80 € statt 120 € pro Stunde für Änderungen und neue Funktionen', '€80 instead of €120 per hour for changes and new features'),
                t('Wartung Plus: alle Extras inklusive, bis zu 2 Stunden Änderungen frei', 'Maintenance Plus: every extra covered, up to 2 hours of changes free'),
              ],
              { label: t('Wartung anfragen', 'Ask about maintenance'), link: page('contact') },
            ],
            [
              t('Individuelles Projekt', 'Custom project'),
              t('Preis auf Anfrage', 'Price on request'),
              t(
                'Apps, KI-Assistenten, Automatisierungen oder eine größere Website: Wir prüfen Ihre Anforderungen und senden Ihnen ein Angebot zum Festpreis.',
                'Apps, AI assistants, automations or a larger website: we review your requirements and send you a fixed-price quote.',
              ),
              [
                t('Festpreis-Angebot vor dem Start', 'Fixed-price quote before we start'),
                t('Anzahlung zum Start, Rest später', 'A deposit to start, the rest later'),
                t('Extras und Wartung jederzeit möglich', 'Extras and maintenance any time'),
              ],
              { label: t('Angebot anfragen', 'Request a quote'), link: page('contact') },
            ],
          ]),
        ]),
        fullWidth(
          {
            eyebrow: t('Preismodell', 'Pricing model'),
            title: t('So funktionieren unsere Preise', 'How our pricing works'),
            subtitle: t(
              'Vier Wege, ein Prinzip: Sie kennen den Preis, bevor wir anfangen.',
              'Four options, one principle: you know the price before we start.',
            ),
          },
          [
            cards([
              [
                t('Beim Paket bleiben', 'Stick to your package'),
                t(
                  'Sie erhalten genau, was im Paket steht – zum angegebenen Festpreis. Keine versteckten Kosten.',
                  'You get exactly what the package lists, at the stated fixed price. No hidden costs.',
                ),
                'check',
                t('Festpreis', 'Fixed price'),
              ],
              [
                t('Extras hinzufügen', 'Add extras'),
                t(
                  'Wählen Sie Erweiterungen wie Online-Zahlungen oder einen KI-Chat – jede mit eigenem Festpreis, bei der Bestellung oder später.',
                  'Choose extras such as online payments or an AI chat, each at its own fixed price, when you order or later.',
                ),
                'sparkles',
                t('Festpreis pro Extra', 'Fixed price per extra'),
              ],
              [
                t('Eigene Funktionen anfragen', 'Ask for custom features'),
                t(
                  'Sie brauchen etwas Besonderes? Wir schätzen den Aufwand und senden ein Angebot zum Festpreis, bevor wir beginnen.',
                  'Need something special? We estimate the work and send a fixed-price quote before we begin.',
                ),
                'code',
                t('Festpreis-Angebot', 'Fixed-price quote'),
              ],
              [
                t('Betreuung vereinbaren', 'Add ongoing care'),
                t(
                  'Mit einem Wartungsvertrag bleibt Ihre Website sicher und aktuell. Einmal im Monat ist eine kleine Änderung bis 30 Minuten kostenlos, alles Weitere kostet 80 € pro Stunde.',
                  'With a maintenance plan your website stays secure and up to date. One small change of up to 30 minutes a month is free; everything else costs €80 per hour.',
                ),
                'support',
                t('80 € statt 120 € pro Stunde', '€80 instead of €120 per hour'),
              ],
            ]),
          ],
        ),
        fullWidth(
          {
            eyebrow: t('Ihre Vorteile', 'Your advantages'),
            title: t('Sechs Gründe, warum sich unsere Preise rechnen', 'Six reasons our prices add up'),
            subtitle: t(
              'Für Selbstständige und kleine Unternehmen: planbar, transparent und ohne Kleingedrucktes.',
              'For freelancers and small businesses: predictable, transparent and without small print.',
            ),
            tone: 'surface',
            headingPosition: 'beside',
          },
          [
            cards([
              [
                t('Festpreis statt Kostenfalle', 'A fixed price, not a running meter'),
                t(
                  'Der Preis steht **vor dem Start** fest und ändert sich **nur, wenn Sie mehr beauftragen**.',
                  'The price is set **before we start** and **only changes if you order more**.',
                ),
                'payment',
                t('Kein Kleingedrucktes', 'No small print'),
              ],
              [
                t('Keine 19 % Umsatzsteuer obendrauf', 'No 19% VAT on top'),
                t(
                  'Als Kleinunternehmer nach § 19 UStG berechnen wir **0 % Umsatzsteuer**. Der angezeigte Preis ist **Ihr Endpreis**.',
                  'As a small business under §19 UStG we charge **0% VAT**. The price you see is **your final price**.',
                ),
                'check',
                t('§ 19 UStG', '§19 UStG'),
              ],
              [
                t('In Tagen online, nicht in Monaten', 'Live in days, not months'),
                t(
                  'Jedes Paket nennt seine Lieferzeit vorab. Eine Starter-Website ist in **etwa 3 Werktagen** fertig.',
                  'Every package states its delivery time up front. A starter website is ready in **about 3 working days**.',
                ),
                'speed',
                t('Lieferzeit vorab bekannt', 'Delivery time up front'),
              ],
              [
                t('Erst Anzahlung, Rest später', 'Deposit first, the rest later'),
                t(
                  'Zum Start zahlen Sie nur eine **Anzahlung ab 20 %**, den Rest später – sicher über **Stripe**.',
                  'To start, you pay only a **deposit from 20%** and the rest later, securely via **Stripe**.',
                ),
                'lock',
                t('Zahlung über Stripe', 'Payments via Stripe'),
              ],
              [
                t('Mit Wartung ein Drittel günstiger', 'A third cheaper with maintenance'),
                t(
                  '**80 € statt 120 €** pro Stunde für Änderungen – und **einmal im Monat** eine kleine Änderung bis 30 Minuten **kostenlos**.',
                  '**€80 instead of €120** per hour for changes, plus **one small change of up to 30 minutes free every month**.',
                ),
                'support',
                t('Wartung ist freiwillig', 'Maintenance is optional'),
              ],
              [
                t('Klein starten, jederzeit wachsen', 'Start small, grow any time'),
                t(
                  'Ergänzen Sie **Extras zum Festpreis**, wann immer Sie sie brauchen – **ohne Neuanfang**.',
                  'Add **extras at fixed prices** whenever you need them, **without starting over**.',
                ),
                'launch',
                t('Extras jederzeit', 'Extras any time'),
              ],
            ]),
          ],
        ),
        fullWidth(
          {
            eyebrow: t('Wartung', 'Maintenance'),
            title: t('Mit oder ohne Wartungsvertrag', 'With or without a maintenance plan'),
            subtitle: t(
              'Wartung ist freiwillig. Sie können sie mit Ihrem Projekt oder jederzeit später vereinbaren.',
              'Maintenance is optional. You can agree on it with your project or any time later.',
            ),
          },
          [
            comparison(
              [t('Ohne Wartung', 'Without maintenance'), `*${t('Wartung', 'Maintenance')}`, t('Wartung Plus', 'Maintenance Plus')],
              [
                [t('Monatlicher Preis', 'Monthly price'), [t('0 €', '€0'), t('ab 50 € (je nach Leistung)', 'from €50 (depends on the service)'), t('200 € (Websites)', '€200 (websites)')]],
                [t('Paket und Extras', 'Package and extras'), [t('Festpreis', 'Fixed price'), t('Festpreis', 'Fixed price'), t('Festpreis', 'Fixed price')]],
                [t('Updates und Sicherheitskorrekturen', 'Updates and security fixes'), [t('Auf Anfrage, 120 € pro Stunde', 'On request, €120 per hour'), true, true]],
                [t('Extras in der Wartung', 'Extras covered'), [false, t('Einige Extras +20 € im Monat', 'Some extras +€20 a month'), t('Alle inklusive', 'All included')]],
                [t('Kostenlose Änderungen pro Monat', 'Free changes each month'), [false, t('1 kleine Änderung (bis 30 Minuten)', '1 small change (up to 30 minutes)'), t('Bis zu 2 Stunden', 'Up to 2 hours')]],
                [t('Weitere Änderungen und neue Funktionen', 'Further changes and new features'), [t('120 € pro Stunde', '€120 per hour'), t('80 € pro Stunde', '€80 per hour'), t('80 € pro Stunde', '€80 per hour')]],
                [t('Je angefangene halbe Stunde', 'Per started half hour'), [t('60 €', '€60'), t('40 €', '€40'), t('40 €', '€40')]],
                [t('Größere Erweiterungen', 'Larger extensions'), [t('Festpreis-Angebot', 'Fixed-price quote'), t('Festpreis-Angebot', 'Fixed-price quote'), t('Festpreis-Angebot', 'Fixed-price quote')]],
              ],
            ),
            buttons([[t('Wartung anfragen', 'Ask about maintenance'), page('contact'), 'secondary']]),
          ],
        ),
        fullWidth({ eyebrow: 'FAQ', title: t('Häufige Fragen zu Preisen', 'Pricing questions') }, [
          faq([
            [
              t('Muss ich Umsatzsteuer zahlen?', 'Do I have to pay VAT?'),
              t(
                'Nein. Wir sind Kleinunternehmer nach § 19 UStG und berechnen keine Umsatzsteuer. Der Preis, den Sie sehen, ist der Preis, den Sie zahlen – und auf der Rechnung steht der entsprechende Hinweis.',
                'No. We are a small business under §19 UStG (German VAT Act) and charge no VAT. The price you see is the price you pay, and the invoice says so.',
              ),
            ],
            [
              t('Was bringt mir das, wenn ich Vorsteuer abziehen kann?', 'What if I can reclaim input VAT?'),
              t(
                'Dann bleiben Ihre Kosten unterm Strich gleich, Sie zahlen aber weniger im Voraus. Voll spürbar ist der Vorteil, wenn Sie selbst Kleinunternehmer sind oder keine Vorsteuer abziehen können: Dann sparen Sie die vollen 19 %.',
                "Then your net cost stays the same, but you pay less up front. The full benefit shows if you are a small business yourself or can't reclaim input VAT: then you save the full 19%.",
              ),
            ],
            [
              t('Was bedeutet „ab“ beim Preis?', 'What does "from" mean?'),
              t(
                'Das ist der Festpreis des Grundpakets. Wählen Sie Extras dazu, sehen Sie den neuen Gesamtpreis sofort – bevor Sie bestellen.',
                'It is the fixed price of the base package. If you add extras, you see the new total right away, before you order.',
              ),
            ],
            [
              t('Sind die Preise wirklich fest?', 'Are the prices really fixed?'),
              t(
                'Ja. Was Sie bestellen oder per Angebot annehmen, kostet genau den vereinbarten Preis. Zusätzliche Kosten entstehen nur, wenn Sie selbst mehr beauftragen – und erst nach Ihrer Zustimmung.',
                'Yes. What you order or accept in a quote costs exactly the agreed price. Extra costs only arise if you ask for more, and only after you approve them.',
              ),
            ],
            [
              t('Was, wenn ich etwas brauche, das nicht im Paket ist?', "What if I need something that isn't in the package?"),
              t(
                'Viele Wünsche decken unsere Extras ab. Für alles andere senden wir Ihnen ein Angebot zum Festpreis.',
                'Many requests are covered by our extras. For everything else, we send you a fixed-price quote.',
              ),
            ],
            [
              t('Kann ich später Extras hinzufügen?', 'Can I add extras later?'),
              t(
                'Ja, jederzeit. Ihre Website wächst mit Ihrem Unternehmen, ohne dass Sie neu anfangen müssen.',
                'Yes, any time. Your website grows with your business without starting over.',
              ),
            ],
            [
              t('Wie und wann bezahle ich?', 'How and when do I pay?'),
              t(
                'Online über Stripe, bei der Bestellung oder nach Annahme eines Angebots. Oft reicht zum Start eine Anzahlung; den Rest fordern wir später an.',
                'Online via Stripe, when you order or after accepting a quote. Often a deposit is enough to start; we request the rest later.',
              ),
            ],
            [
              t('Wie lange dauert es?', 'How long does it take?'),
              t(
                'Jedes Paket nennt seine Lieferzeit, Extras können einige Tage hinzufügen. Die voraussichtliche Lieferzeit sehen Sie vor der Bestellung.',
                'Every package states its delivery time, and extras can add a few days. You see the estimated delivery time before you order.',
              ),
            ],
            [
              t('Was kosten Änderungen nach dem Start?', 'What do changes cost after launch?'),
              t(
                'Ohne Wartungsvertrag kosten Änderungen und neue Funktionen 120 € pro Stunde, abgerechnet je angefangene halbe Stunde (60 €). Mit Wartungsvertrag ist einmal im Monat eine kleine Änderung bis 30 Minuten kostenlos; alles Weitere kostet 80 € pro Stunde (40 € je angefangene halbe Stunde). Für größere Erweiterungen senden wir Ihnen ein Angebot zum Festpreis.',
                'Without a maintenance plan, changes and new features cost €120 per hour, billed per started half hour (€60). With a plan, one small change of up to 30 minutes a month is free; everything else costs €80 per hour (€40 per started half hour). For larger extensions, we send you a fixed-price quote.',
              ),
            ],
            [
              t('Was kostet die Wartung?', 'What does maintenance cost?'),
              t(
                'Jede Leistung hat ihren eigenen Monatspreis, den Sie bei ihrem Paket sehen – von **50 € für Websites** bis **100 € für individuelle Software**. Bei Websites kosten Inhalte selbst ändern (CMS) und Online-Zahlungen in der Wartung je **20 € im Monat** extra. **Wartung Plus** für Websites kostet **200 € im Monat** und deckt alle Extras ab. Sie wählen den Plan bei der Bestellung; abgerechnet wird monatlich ab dem Start.',
                'Each service has its own monthly price, shown on its package – from **€50 for websites** to **€100 for custom software**. For websites, the CMS and online payments each add **€20 a month** to maintenance. **Maintenance Plus** for websites costs **€200 a month** and covers every extra. You choose the plan when you order; billing is monthly from launch.',
              ),
            ],
            [
              t('Muss ich einen Wartungsvertrag abschließen?', 'Do I need a maintenance plan?'),
              t(
                'Nein, Wartung ist freiwillig. Ohne Vertrag erledigen wir Änderungen und neue Funktionen auf Anfrage für 120 € pro Stunde.',
                'No, maintenance is optional. Without a plan, we handle changes and new features on request for €120 per hour.',
              ),
            ],
            [
              t('Was bringt mir ein Wartungsvertrag?', 'What do I get with a maintenance plan?'),
              t(
                'Wir halten Ihre Website sicher und aktuell; Updates und Sicherheitskorrekturen sind inklusive. Einmal im Monat erledigen wir eine kleine Änderung bis 30 Minuten kostenlos, alles Weitere kostet 80 € statt 120 € pro Stunde. Mit **Wartung Plus** sind bis zu **2 Stunden** Änderungen im Monat frei. Größere Erweiterungen erhalten Sie wie immer als Festpreis-Angebot.',
                'We keep your website secure and up to date; updates and security fixes are included. Once a month we make one small change of up to 30 minutes for free, and everything else costs €80 instead of €120 per hour. With **Maintenance Plus**, up to **2 hours** of changes a month are free. Larger extensions come as a fixed-price quote as usual.',
              ),
            ],
            [
              t('Arbeiten Sie auch für Privatpersonen?', 'Do you work for private individuals?'),
              t(
                'Nein. Wir arbeiten ausschließlich für Unternehmen: Selbstständige, Läden, Restaurants und kleine Firmen.',
                'No. We work for businesses only: freelancers, shops, restaurants and small companies.',
              ),
            ],
          ]),
        ]),
        contactCta(locale),
      ],
    },
    about: aboutData(locale),
    'how-it-works': howItWorksData(locale),
    faq: faqData(locale),
    'guides-overview': {
      eyebrow: t('Wissen', 'Knowledge'),
      title: t('Ratgeber', 'Guides'),
      subtitle: t(
        'Praktische Ratgeber zu Automatisierung, E-Rechnung und KI für kleine Unternehmen.',
        'Practical guides on automation, e-invoicing and AI for small businesses.',
      ),
    },
    contact: {
      eyebrow: t('Kontakt', 'Contact'),
      title: t('Sprechen wir über Ihr Projekt', "Let's talk about your project"),
      subtitle: t(
        'Erzählen Sie uns, was Sie vorhaben – wir melden uns bei Ihnen.',
        "Tell us what you have in mind and we'll get back to you.",
      ),
      sections: [
        fullWidth(
          { title: t('So geht es weiter', 'What happens next') },
          [
            cards(
              [
                [t('Sie schreiben uns', 'You write to us'), t('Ein paar Sätze zu Ihrem Vorhaben genügen.', 'A few sentences about your project are enough.')],
                [t('Wir melden uns', 'We get back to you'), t('Mit Rückfragen oder einem Terminvorschlag.', 'With questions or a suggested call.')],
                [t('Sie erhalten ein Angebot', 'You receive a quote'), t('Mit festem Umfang und Preis.', 'With a fixed scope and price.')],
              ],
              true,
            ),
          ],
        ),
      ],
    },
    impressum: legalPlaceholder(locale, t('Impressum', 'Legal notice')),
    privacy: legalPlaceholder(locale, t('Datenschutzerklärung', 'Privacy policy')),
    terms: legalPlaceholder(locale, t('Allgemeine Geschäftsbedingungen', 'Terms and conditions')),
  }
}

export function navbarData(locale: Locale, services: { id: number; title: string; summary: string }[]) {
  const t = pick(locale)
  return {
    items: [
      {
        label: t('Leistungen', 'Services'),
        type: 'dropdown',
        children: [
          { ...navLink(t('Alle Leistungen', 'All services'), page('services-overview')), description: t('Überblick', 'Overview') },
          ...services.map((entry) => ({ ...navLink(entry.title, service(entry.id)), description: null })),
        ],
      },
      { label: t('Preise', 'Pricing'), type: 'link', appearance: 'link', link: { ...page('pricing'), newTab: false } },
      { label: t('So arbeiten wir', 'How we work'), type: 'link', appearance: 'link', link: { ...page('how-it-works'), newTab: false } },
      { label: t('Über uns', 'About'), type: 'link', appearance: 'link', link: { ...page('about'), newTab: false } },
      { label: 'FAQ', type: 'link', appearance: 'link', link: { ...page('faq'), newTab: false } },
      { label: t('Kontakt', 'Contact'), type: 'link', appearance: 'button', link: { ...page('contact'), newTab: false } },
    ],
  }
}

export function footerData(locale: Locale, services: { id: number; title: string }[]) {
  const t = pick(locale)
  return {
    tagline: t(
      'Software, Websites und KI für kleine Unternehmen. Aus Köln.',
      'Software, websites and AI for small businesses. From Cologne.',
    ),
    columns: [
      { title: t('Leistungen', 'Services'), links: services.map((entry) => navLink(entry.title, service(entry.id))) },
      {
        title: t('Unternehmen', 'Company'),
        links: [
          navLink(t('Über uns', 'About us'), page('about')),
          navLink(t('So arbeiten wir', 'How we work'), page('how-it-works')),
          navLink(t('Pakete & Preise', 'Packages & pricing'), page('pricing')),
          navLink('FAQ', page('faq')),
          navLink(t('Kontakt', 'Contact'), page('contact')),
        ],
      },
    ],
    legalLinks: [
      navLink(t('Impressum', 'Legal notice'), page('impressum')),
      navLink(t('Datenschutz', 'Privacy'), page('privacy')),
      navLink(t('AGB', 'Terms'), page('terms')),
    ],
  }
}
