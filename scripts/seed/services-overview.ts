import {
  action,
  buttons,
  cards,
  faq,
  fullWidth,
  page,
  serviceCards,
  steps,
  whoWeHelp,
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

export function servicesOverviewData(locale: WebsiteLocale, services: ServiceRef[]) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  const serviceId = (slug: string) => services.find((service) => service.slug === slug)?.id

  return {
    eyebrow: null,
    title: t(
      'Websites, Software und KI für kleine Unternehmen',
      'Websites, software and AI for small businesses',
    ),
    subtitle: t(
      'Rheino ist ein Studio aus Köln für Selbstständige, Läden, Gastronomie und Handwerk. Lassen Sie Ihre Website fürs Handy bauen, fangen Sie verpasste Anrufe auf oder automatisieren Sie Arbeitsschritte. Bei unseren Paketen sehen Sie Umfang, Einstiegspreis und geschätzte Lieferzeit vor der Bestellung.',
      'Rheino is a Cologne studio for freelancers, shops, restaurants and trades. Get a website built for phones, pick up missed calls or automate repetitive work. See what each package includes, its starting price and its estimated delivery time before you order.',
    ),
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
          subtitle: t(
            'Vergleichen Sie die Grundpakete. Die Leistungsseiten erklären den Umfang, der Konfigurator zeigt den Preis und die Lieferzeit für Ihre Auswahl.',
            'Compare the base packages. The service pages explain what’s included, and the configurator shows the price and delivery estimate for your selection.',
          ),
        },
        [serviceCards(true)],
      ),
      fullWidth(
        {
          title: t(
            'Was möchten Sie in Ihrem Betrieb verbessern?',
            'What would you like to improve in your business?',
          ),
          subtitle: t(
            'Vier Beispiele für einen passenden Einstieg.',
            'Four examples of where you could start.',
          ),
          tone: 'surface',
        },
        [
          whoWeHelp([
            [
              t('Handwerksbetriebe', 'Trades'),
              t(
                'Auf der Baustelle können Sie Anrufe nicht immer annehmen.',
                'You can’t always answer the phone on a job.',
              ),
              t(
                'Ein KI-Telefonassistent nimmt nach Ihren Vorgaben das Anliegen und die Rückrufnummer auf. Ihr Team entscheidet, wen es zuerst zurückruft.',
                'An AI phone assistant follows your instructions to capture what the caller needs and their callback number. Your team decides who to call back first.',
              ),
              'support',
              serviceId('ki-telefon-und-chat-assistenten'),
            ],
            [
              t('Restaurants und Cafés', 'Restaurants and cafés'),
              t(
                'Gäste suchen Speisekarte, Öffnungszeiten und den Weg dorthin oft unterwegs.',
                'Guests often look for the menu, opening hours and directions while they’re out.',
              ),
              t(
                'Eine fürs Handy gebaute Website bringt diese Infos auf eine Seite. Ein Anruf oder eine Reservierungsanfrage ist von dort schnell erreichbar.',
                'A phone-friendly website puts that information in one place, with a clear way to call or request a table.',
              ),
              'restaurant',
              serviceId('websites'),
            ],
            invoiceUseCase(locale, serviceId(E_INVOICE_SLUG)),
            [
              t('Selbstständige und kleine Teams', 'Freelancers and small teams'),
              t(
                'Dieselbe Anfrage wird aus der E-Mail in eine Tabelle und dann in den Kalender übertragen.',
                'The same enquiry gets copied from an email to a spreadsheet and then to a calendar.',
              ),
              t(
                'Ein n8n-Ablauf überträgt die vereinbarten Daten automatisch. Wenn Sie eine eigene Oberfläche mit Zugriffsrechten brauchen, kommt eine Web-App infrage.',
                'An n8n workflow can pass the agreed details between tools. If you need a dedicated interface with user permissions, a web app may be a better fit.',
              ),
              'automation',
              serviceId('ki-automatisierung'),
            ],
          ]),
        ],
      ),
      fullWidth({ title: t('Was Sie vor dem Start wissen', 'What you’ll know before we start') }, [
        cards([
          [
            t('Festpreis und Lieferzeit', 'Fixed price and delivery estimate'),
            t(
              'Sie sehen Grundpaket, Extras und geschätzte Werktage vor der Bestellung. Bei individuellen Projekten halten wir Umfang und Preis im Angebot fest.',
              'You see the base package, extras and estimated working days before ordering. For custom projects, we put the scope and price in your quote.',
            ),
            'payment',
          ],
          [
            t('Für die Nutzung am Handy', 'Built to use on a phone'),
            t(
              'Bei Websites und Web-Apps prüfen wir die vereinbarten Abläufe am Handy und am Desktop. Menüs, Formulare und wichtige Aktionen sollen auf beiden leicht bedienbar sein.',
              'For websites and web apps, we test the agreed tasks on phones and desktops, including menus, forms and the actions your customers use most.',
            ),
            'mobile',
          ],
          [
            t('Hosting in Deutschland', 'Hosting in Germany'),
            t(
              'Für von uns gehostete Websites ist ein Betrieb in Deutschland möglich. Welche externen Dienste etwa bei Telefonie oder KI beteiligt sind, klären wir vor dem Start.',
              'We can host websites we manage in Germany. For phone or AI integrations, we agree which third-party providers are involved before we start.',
            ),
            'server',
          ],
          [
            t('Wartung nach dem Start', 'Maintenance after launch'),
            t(
              'Auf Wunsch kümmern wir uns auch nach der Übergabe um Updates und Sicherheitskorrekturen. Welche Änderungen und Extras der Wartungsplan umfasst, steht beim jeweiligen Angebot.',
              'Optional maintenance can cover updates and security fixes after handover. The relevant offer explains which changes and add-ons the plan covers.',
            ),
            'tools',
          ],
        ]),
        buttons([
          [
            t('Pakete und Wartung ansehen', 'View packages and maintenance'),
            page('pricing'),
            'secondary',
          ],
        ]),
      ]),
      fullWidth(
        {
          title: t('Vom ersten Briefing bis zur Übergabe', 'From brief to handover'),
          tone: 'surface',
        },
        [
          steps([
            [
              t('Bedarf beschreiben', 'Describe what you need'),
              t(
                'Schildern Sie eine Aufgabe: etwa wie Anfragen heute eingehen oder welche Infos Ihre Gäste suchen.',
                'Describe one task, such as how enquiries arrive today or what guests need to find.',
              ),
              'edit',
            ],
            [
              t('Umfang festlegen', 'Agree on the scope'),
              t(
                'Sie wählen ein Paket mit Extras oder erhalten ein Angebot. Wir klären, welche Inhalte, Zugänge und Freigaben wir brauchen.',
                'Choose a package with any extras or get a quote. We agree what content, access and approvals are needed.',
              ),
              'check',
            ],
            [
              t('Bauen und testen', 'Build and test'),
              t(
                'Wir setzen die vereinbarten Abläufe um. Sie prüfen das Ergebnis an typischen Aufgaben aus Ihrem Alltag.',
                'We build the agreed workflows and you try them on tasks from your day-to-day work.',
              ),
              'tools',
            ],
            [
              t('Übergeben und betreuen', 'Hand over and support'),
              t(
                'Wir erklären in verständlicher Sprache, wie Sie die Lösung benutzen und welche Betreuung Sie bei Bedarf dazubuchen können.',
                'We explain in plain language how to use what we built and what ongoing support you can add.',
              ),
              'launch',
            ],
          ]),
          buttons([
            [
              t('Mehr zur Zusammenarbeit', 'More about how we work'),
              page('how-it-works'),
              'secondary',
            ],
          ]),
        ],
      ),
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
