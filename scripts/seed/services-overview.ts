import {
  action,
  buttons,
  cards,
  faq,
  fullWidth,
  page,
  processFlow,
  serviceCards,
  whoWeHelp,
  whoWeHelpList,
} from './builders'
import type { WebsiteLocale } from '../../src/lib/pages'
import { E_INVOICE_SLUG } from './e-invoice'

type ServiceRef = { id: number; slug: string }

export const invoiceUseCase = (locale: WebsiteLocale, id: number | undefined) => {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return [
    t('Teams mit Rechnungseingang', 'Teams that receive invoices'),
    t('Lieferanten schicken XML-Dateien, ZUGFeRD-PDFs und Scans. Ihr Team braucht eine lesbare Ansicht und klare Prüfergebnisse.', 'Suppliers send XML files, ZUGFeRD PDFs and scans. Your team needs a readable view and clear validation results.'),
    t('Eine E-Rechnungsanwendung zeigt die Rechnungsdaten, bündelt Prüfergebnisse und hält die Originaldatei zum Abgleich bereit.', 'An e-invoicing app displays invoice data, collects validation results and keeps the original file available for review.'),
    'briefcase',
    id,
  ] satisfies Parameters<typeof whoWeHelp>[0][number]
}

export const servicesOverviewDescription = {
  de: 'Websites, individuelle Software, KI-Assistenten und E-Rechnungen für kleine Unternehmen. Leistungen vergleichen oder ein Angebot bei Rheino anfragen.',
  en: 'Compare websites, custom software, AI assistants, automation and e-invoicing for small businesses. See package prices or request a quote from Rheino in Cologne.',
}

/** Short intros for the page heading and the price section (shared with the 20261219_030000 migration). */
export const servicesOverviewIntro = {
  de: {
    subtitle:
      'Ein Studio aus Köln für Selbstständige, Läden, Gastronomie, Handwerk und den Mittelstand. Umfang, Einstiegspreis und Lieferzeit sehen Sie vor der Bestellung.',
    prices: 'Die Grundpakete im Vergleich. Den Preis für Ihre Auswahl zeigt der Konfigurator.',
  },
  en: {
    subtitle:
      'A Cologne studio for freelancers, shops, restaurants, trades and mid-sized companies. See the scope, starting price and delivery time before you order.',
    prices: 'The base packages side by side. The configurator shows the price for your selection.',
  },
}

/** Where to start: a highlighted list, one line per business, each linking to its service. */
export function startingPointsSection(locale: WebsiteLocale, serviceId: (slug: string) => number | undefined) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return fullWidth(
    {
      title: t('Wo Sie anfangen können', 'Where you could start'),
      subtitle: t('Fünf Beispiele aus dem Alltag.', 'Five everyday examples.'),
    },
    [
      whoWeHelpList([
        {
          title: t('Handwerksbetriebe', 'Trades'),
          solution: t('Ein KI-Telefonassistent nimmt Anliegen und **Rückrufnummer** auf, während Sie arbeiten.', 'An AI phone assistant takes the request and **callback number** while you work.'),
          icon: 'support',
          serviceId: serviceId('ki-telefon-und-chat-assistenten'),
        },
        {
          title: t('Restaurants und Cafés', 'Restaurants and cafés'),
          solution: t('Eine Website fürs Handy mit **Speisekarte, Öffnungszeiten und Anfahrt**.', 'A phone-friendly website with **menu, opening hours and directions**.'),
          icon: 'restaurant',
          serviceId: serviceId('websites'),
        },
        {
          title: t('Teams mit Rechnungseingang', 'Teams that receive invoices'),
          solution: t('E-Rechnungen **lesbar anzeigen und prüfen**, mit der Originaldatei zum Abgleich.', 'E-invoices **shown clearly and validated**, with the original file for review.'),
          icon: 'mail',
          serviceId: serviceId(E_INVOICE_SLUG),
        },
        {
          title: t('Selbstständige und kleine Teams', 'Freelancers and small teams'),
          solution: t('Ein n8n-Ablauf überträgt Anfragen **automatisch** zwischen E-Mail, Tabelle und Kalender.', 'An n8n workflow moves enquiries **automatically** between email, spreadsheet and calendar.'),
          icon: 'automation',
          serviceId: serviceId('ki-automatisierung'),
        },
        {
          title: t('Mittelständische Unternehmen', 'Mid-sized companies'),
          solution: t('Kundenportale und **Web-Apps mit Zugriffsrechten** für Ihr Team.', 'Customer portals and **web apps with user permissions** for your team.'),
          icon: 'briefcase',
          serviceId: serviceId('software-und-apps'),
        },
      ]),
    ],
  )
}

/** What you know before we start: four short assurances in open columns, no cards. */
export function assurancesSection(locale: WebsiteLocale) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return fullWidth({ title: t('Was Sie vor dem Start wissen', 'What you’ll know before we start') }, [
    cards(
      [
        [t('Festpreis und Lieferzeit', 'Fixed price and delivery time'), t('Paket, Extras und Werktage sehen Sie vor der Bestellung.', 'You see the package, extras and working days before you order.'), 'payment'],
        [t('Fürs Handy gebaut', 'Built for phones'), t('Wir testen die wichtigen Abläufe am Handy und am Desktop.', 'We test the key tasks on phones and desktops.'), 'mobile'],
        [t('Hosting in Deutschland', 'Hosting in Germany'), t('Welche weiteren Dienste beteiligt sind, klären wir vorab.', 'We agree up front which other services are involved.'), 'server'],
        [t('Wartung nach dem Start', 'Maintenance after launch'), t('Updates und Sicherheitskorrekturen, wenn Sie möchten.', 'Updates and security fixes, if you like.'), 'tools'],
      ],
      { style: 'open' },
    ),
    buttons([[t('Pakete und Wartung ansehen', 'View packages and maintenance'), page('pricing'), 'secondary']]),
  ])
}

/** From brief to handover: the numbered flow, one short line per step. */
export function handoverSection(locale: WebsiteLocale) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return fullWidth({ title: t('Vom ersten Briefing bis zur Übergabe', 'From brief to handover') }, [
    processFlow([
      { title: t('Bedarf beschreiben', 'Describe what you need'), text: t('Sie schildern eine Aufgabe aus Ihrem Alltag.', 'You describe one task from your day.'), icon: 'edit' },
      { title: t('Umfang festlegen', 'Agree on the scope'), text: t('Paket mit Extras oder Angebot zum Festpreis.', 'A package with extras or a fixed-price quote.'), icon: 'check' },
      { title: t('Bauen und testen', 'Build and test'), text: t('Sie prüfen das Ergebnis an echten Aufgaben.', 'You try the result on real tasks.'), icon: 'tools' },
      { title: t('Übergeben und betreuen', 'Hand over and support'), text: t('Verständlich erklärt, Betreuung auf Wunsch.', 'Explained in plain words, support if you like.'), icon: 'launch' },
    ]),
    buttons([[t('Mehr zur Zusammenarbeit', 'More about how we work'), page('how-it-works'), 'secondary']]),
  ])
}

export function servicesOverviewData(locale: WebsiteLocale, services: ServiceRef[]) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  const serviceId = (slug: string) => services.find((service) => service.slug === slug)?.id

  return {
    eyebrow: null,
    title: t(
      'Websites, Software und KI für kleine Unternehmen',
      'Websites, software and AI for small businesses',
    ),
    subtitle: servicesOverviewIntro[locale].subtitle,
    actions: [action(t('Pakete und Preise', 'Packages and pricing'), page('pricing'), 'secondary')],
    seo: {
      title: t(
        'Websites, Software & KI für kleine Unternehmen in Köln | Rheino',
        'Web Design, Software & AI for Small Businesses in Cologne | Rheino',
      ),
      description: servicesOverviewDescription[locale],
    },
    sections: [
      fullWidth(
        {
          title: t('Leistungen und Einstiegspreise', 'Services and starting prices'),
          subtitle: servicesOverviewIntro[locale].prices,
        },
        [serviceCards(true)],
      ),
      startingPointsSection(locale, serviceId),
      assurancesSection(locale),
      handoverSection(locale),
      fullWidth({ title: t('Häufige Fragen vor dem Start', 'Questions before you get started') }, [
        faq([
          [
            t('Was ist im Festpreis enthalten?', 'What does the fixed price cover?'),
            t(
              'Das Grundpaket umfasst die Punkte auf der jeweiligen Leistungsseite. Extras und kostenpflichtige Optionen sehen Sie im Konfigurator, bevor Sie bestellen. Die aktuellen Einstiegspreise stehen oben bei den Leistungen.',
              'The base package covers the items listed on the service page. The configurator shows extras and paid options before you order. Current starting prices appear in the service cards above.',
            ),
          ],
          [
            t(
              'Wie schnell können wir starten und was brauchen Sie von mir?',
              'How soon can we launch and what do you need from me?',
            ),
            t(
              'Die geschätzte Lieferzeit steht beim Paket. Extras, fehlende Inhalte oder Zugänge können den Termin beeinflussen. Für eine Website brauchen wir etwa Ihre Leistungsangaben, Kontaktdaten und vorhandene Bilder. Für eine Automatisierung hilft ein Beispiel dafür, wie die Aufgabe heute abläuft.',
              'The package shows its delivery estimate. Extras, missing content or access can affect the date. For a website, we typically need your service details, contact information and existing photos. For automation, an example of how the task works today helps us get started.',
            ),
          ],
          [
            t(
              'Wann reicht eine Website, wann brauche ich eine Web-App?',
              'When is a website enough, and when do I need a web app?',
            ),
            t(
              'Eine Website reicht oft, wenn Menschen Leistungen, Preise oder Öffnungszeiten finden und Kontakt aufnehmen sollen. Eine Web-App passt, wenn Kunden oder Mitarbeitende sich anmelden, Daten bearbeiten oder mehrere Arbeitsschritte erledigen müssen.',
              'A website is often enough when people need to find services, prices or opening hours and get in touch. A web app can help when customers or staff need to sign in, update data or complete a multi-step task.',
            ),
          ],
          [
            t(
              'Können Sie meine Website, Rufnummer oder Programme weiterverwenden?',
              'Can you work with my existing website, phone number or tools?',
            ),
            t(
              'Wir prüfen zuerst die vorhandenen Zugänge und Schnittstellen. Bei der Telefonie hängt eine Weiterleitung von Ihrer Anlage und Ihrem Anbieter ab. Senden Sie uns die Namen der Systeme, dann können wir das vor der Bestellung einschätzen.',
              'We first check the available access and integrations. Call forwarding depends on your phone setup and provider. Tell us which systems you use so we can assess what is possible before you order.',
            ),
          ],
          [
            t(
              'Was bedeutet Hosting in Deutschland bei externen Diensten?',
              'What does hosting in Germany mean when third-party tools are involved?',
            ),
            t(
              'Der Standort des Website-Servers beschreibt den Betrieb der Website. Telefonie, KI-Modelle oder angebundene Programme können Daten separat verarbeiten. Wir klären die beteiligten Anbieter und die Datenwege für Ihr Projekt vor dem Start.',
              'The website server location describes where the site is hosted. Telephony, AI models and connected apps can process data separately. Before we start, we clarify which providers are involved and where project data goes.',
            ),
          ],
          [
            t('Kann ich nach dem Start Wartung dazubuchen?', 'Can I add maintenance after launch?'),
            t(
              'Ja. Auf der Seite „Pakete und Preise“ sehen Sie, wie sich die Wartungsoptionen unterscheiden. Beim jeweiligen Angebot sehen Sie, welche laufenden Leistungen und Kosten für Ihr Projekt gelten.',
              'Yes. The packages and pricing page compares the maintenance options. Check your service offer for the ongoing work and costs that apply to your project.',
            ),
          ],
          [
            t(
              'Soll ich ein Paket wählen oder ein Angebot anfragen?',
              'Should I choose a package or ask for a quote?',
            ),
            t(
              'Wählen Sie ein Paket, wenn der beschriebene Umfang passt. Brauchen Sie besondere Schnittstellen, mehrere zusammenhängende Abläufe oder sind Sie noch unsicher, beschreiben Sie Ihr Vorhaben über das Kontaktformular. Rheino arbeitet für Unternehmen und Selbstständige.',
              'Choose a package if the listed scope fits. If you need a specialist integration, several connected workflows or help choosing, tell us what you have in mind through the contact form. Rheino works with businesses and freelancers.',
            ),
          ],
        ]),
      ]),
      fullWidth(
        {
          title: t('Erzählen Sie uns, was Sie vorhaben', 'Tell us what you have in mind'),
          subtitle: t(
            'Nennen Sie Ihren Betrieb, die Aufgabe und Ihren Wunschtermin. Wir sagen Ihnen, ob ein Paket passt oder ein individuelles Angebot sinnvoll ist.',
            'Tell us about your business, what you need and when you’d like it ready. We’ll tell you whether a package fits or whether to request a custom quote.',
          ),
          tone: 'strong',
        },
        [buttons([[t('Projekt anfragen', 'Discuss your project'), page('contact')]])],
      ),
    ],
  }
}
