import type { ServiceContent } from './service-content'
import { catalogExtras } from './service-extras'

import { E_INVOICE_SLUG } from '../../src/lib/website/e-invoice-highlights'
import type { Service } from '../../src/payload-types'

export { E_INVOICE_SLUG, eInvoiceHighlights } from '../../src/lib/website/e-invoice-highlights'

export const eInvoiceSeed = {
  slug: E_INVOICE_SLUG,
  sortOrder: 40,
  de: {
    title: 'E-Rechnung KI',
    summary:
      'XRechnung und ZUGFeRD lesen, prüfen und erstellen. Wir entwickeln Ihre E-Rechnungssoftware als Teil Ihrer Website, für Ihr Kundenportal oder als eigenständige Web-App.',
    points: [],
  },
  en: {
    title: 'AI e-invoicing',
    summary:
      'Read, validate and create XRechnung and ZUGFeRD invoices. We build your e-invoicing software into your website or customer portal, or deliver it as a standalone web app.',
    points: [],
  },
} as const

export const eInvoiceSeo = {
  de: {
    title: 'E-Rechnung KI – XRechnung und ZUGFeRD | Rheino',
    description:
      'Individuelle E-Rechnungssoftware von Rheino: XRechnung und ZUGFeRD lesen, prüfen und erstellen. Als Website-Integration oder eigenständige Web-App.',
  },
  en: {
    title: 'AI e-invoicing for XRechnung and ZUGFeRD | Rheino',
    description:
      'Custom software to read, validate and create XRechnung and ZUGFeRD invoices. Integrate it into your website or run it as a standalone web app.',
  },
}

export function eInvoiceOrdering(locale: 'de' | 'en'): NonNullable<Service['ordering']> {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)

  return {
    mode: 'order',
    baseName: t('E-Rechnungssoftware', 'E-invoicing app'),
    baseDescription: t(
      'Ihre eigene Web-App für ein Unternehmen, in einer Sprache. Wir richten sie in der vereinbarten Umgebung ein und übergeben sie nach einem Test mit Ihren Beispieldateien. Laufende Hosting- und KI-Nutzungskosten werden separat vereinbart.',
      'Your own web app for one company, in one language. We set it up in the agreed environment and hand it over after testing with your sample files. Ongoing hosting and AI usage costs are agreed separately.',
    ),
    basePrice: 149_000,
    baseDays: 10,
    depositPercent: 30,
    baseIncludes: [
      {
        text: t(
          'XRechnung und ZUGFeRD lesen und prüfen',
          'Read and validate XRechnung and ZUGFeRD',
        ),
      },
      {
        text: t(
          'Rechnungen erfassen und als XML oder ZUGFeRD-PDF exportieren',
          'Create invoices and export them as XML or ZUGFeRD PDF',
        ),
      },
      {
        text: t(
          'Daten aus PDFs und Scans mit KI für die Prüfung vorbereiten',
          'Use AI to extract data from PDFs and scans for review',
        ),
      },
      {
        text: t(
          'Einrichtung, Test mit Beispieldateien und Einweisung',
          'Setup, testing with sample files, and a walkthrough',
        ),
      },
    ],
    questions: [
      {
        active: true,
        question: t(
          'Wo soll Ihre Rechnungssoftware laufen?',
          'Where should your e-invoicing app run?',
        ),
        help: t('Wählen Sie eine Variante für Ihr Projekt.', 'Choose one option for your project.'),
        answers: [
          {
            label: t('Eigenständige Web-App', 'Standalone web app'),
            description: t(
              'Unter einer eigenen URL, wie im Grundpaket enthalten.',
              'Available at its own URL, as included in the base package.',
            ),
          },
          {
            label: t('In meine bestehende Website einbinden', 'Integrate into my existing website'),
            description: t(
              'Einbindung in eine bestehende Website oder ein Kundenportal mit kompatibler Technik und vorhandenem Zugang.',
              'Integration into one existing website or customer portal with compatible technology and available access.',
            ),
            price: 49_000,
            days: 3,
          },
          {
            label: t('Neue Website mit CMS erstellen', 'Build a new website with a CMS'),
            description: t(
              'Neue Website mit bis zu fünf Seiten, Anbindung der Rechnungs-App und CMS zum selbstständigen Bearbeiten von Texten und Bildern.',
              'A new website with up to five pages, an integrated invoice app, and a CMS so you can edit text and images yourself.',
            ),
            price: 89_000,
            days: 5,
          },
        ],
      },
    ],
    extras: [
      {
        active: true,
        title: t('Teamfreigaben', 'Team approvals'),
        summary: t(
          'Rechnungsentwürfe zur Freigabe an eine zweite Person geben.',
          'Send invoice drafts to a second person for approval.',
        ),
        description: t(
          'Wir richten getrennte Rollen für die Erfassung und Freigabe ein. Ihr Team sieht den aktuellen Status, bevor es eine Rechnung exportiert.',
          'We set up separate roles for preparing and approving invoices. Your team can see the approval status before exporting an invoice.',
        ),
        includes: [
          {
            text: t(
              'Getrennte Rollen für Erfassung und Freigabe',
              'Separate roles for preparation and approval',
            ),
          },
          { text: t('Freigabestatus je Rechnung', 'Approval status for each invoice') },
        ],
        icon: 'portal',
        price: 39_000,
        days: 3,
      },
      {
        active: true,
        title: t('Zweite Sprache für die Rechnungs-App', 'Second language for the invoice app'),
        summary: t(
          'Deutsch und Englisch für die Oberfläche der Rechnungs-App.',
          'German and English for the invoice app interface.',
        ),
        description: t(
          'Wir ergänzen die zweite Sprache für die Bedienoberfläche, Formularhinweise und Meldungen der Rechnungs-App.',
          'We add the second language to the invoice app interface, including form hints and messages.',
        ),
        icon: 'language',
        price: 24_000,
        days: 2,
      },
      catalogExtras(E_INVOICE_SLUG, locale).theme,
    ],
  }
}

export const eInvoiceContent: ServiceContent = {
  points: [],
  audience: {
    eyebrow: ['Für wen', 'Who it’s for'],
    title: [
      'E-Rechnungen im eigenen Betrieb und für Ihre Kunden',
      'E-invoicing for your team and your customers',
    ],
    cards: [
      [
        ['Buchhaltung und Einkauf', 'Finance and purchasing teams'],
        [
          'Ihr Team öffnet eingehende XML-Dateien und ZUGFeRD-PDFs in einer lesbaren Ansicht, sieht die Prüfergebnisse und hat Zugriff auf das Original.',
          'Your team opens incoming XML files and ZUGFeRD PDFs in a readable view, sees validation results and can access the original.',
        ],
        'briefcase',
      ],
      [
        ['Unternehmen mit eigener Fakturierung', 'Businesses that issue their own invoices'],
        [
          'Erstellen Sie neue E-Rechnungen aus gespeicherten Kunden- und Leistungsdaten oder übernehmen Sie Daten aus vorhandenen Rechnungen als Entwurf.',
          'Create new e-invoices using saved customers and items, or start a draft from an existing invoice.',
        ],
        'edit',
      ],
      [
        ['Anbieter von Kundenportalen', 'Customer portal providers'],
        [
          'Ergänzen Sie Ihr Portal um einen Rechnungs-Upload, eine XML-Ansicht oder einen Export. Für interne Teams können wir die Funktionen auch als eigene Web-App umsetzen.',
          'Add invoice upload, XML viewing or export to your portal. We can also build a standalone web app for internal teams.',
        ],
        'website',
      ],
    ],
  },
  benefits: {
    eyebrow: ['Funktionen', 'Features'],
    title: [
      'Was Sie mit Ihrer E-Rechnungssoftware erledigen können',
      'What your e-invoicing software can do',
    ],
    subtitle: [
      'In unserer Web-App Taxful haben wir diese Abläufe bereits umgesetzt. Für Ihr Unternehmen wählen wir die passenden Funktionen und Schnittstellen.',
      'We’ve built these workflows in Taxful, our e-invoicing web app. We’ll scope the features and integrations your business needs.',
    ],
    cards: [
      [
        ['Strukturierte Rechnungen lesen', 'Read structured invoices'],
        [
          'Die Anwendung liest XRechnung-XML und das eingebettete XML unterstützter ZUGFeRD-PDFs direkt aus. Rechnungsnummer, Positionen, Beträge und Zahlungsdaten erscheinen in einer lesbaren Ansicht.',
          'The app reads XRechnung XML and the embedded XML in supported ZUGFeRD PDFs directly. It shows the invoice number, line items, amounts and payment details in a readable view.',
        ],
        'search',
        ['Eingang', 'Incoming invoices'],
      ],
      [
        ['Dateien nach Formatregeln prüfen', 'Validate files against format rules'],
        [
          'KoSIT prüft XRechnung. Für ZUGFeRD prüfen wir mit Mustangproject die XML-Daten und den PDF/A-Container. Ein Prüfbericht zeigt Fehler, die Ihr Team klären kann.',
          'KoSIT validates XRechnung files. For ZUGFeRD, Mustangproject checks the XML and PDF/A container. A report shows the issues your team can investigate.',
        ],
        'shield',
        ['Validierung', 'Validation'],
      ],
      [
        ['Rechnungsdaten mit KI übernehmen', 'Extract invoice data with AI'],
        [
          'Die KI übernimmt Daten aus PDFs, Scans, Fotos und unterstützten Word-Dateien in einen Entwurf. Ihr Team gleicht die Angaben mit der Vorlage ab und ergänzt fehlende Felder.',
          'AI extracts data from PDFs, scans, photos and supported Word files into a draft. Your team checks it against the source and fills in missing fields.',
        ],
        'sparkles',
        ['Datenerfassung', 'Data capture'],
      ],
      [
        ['E-Rechnungen ausgeben', 'Create e-invoices'],
        [
          'Freigegebene Rechnungen lassen sich als XRechnung im UBL-XML-Format oder als ZUGFeRD-PDF mit eingebetteten Rechnungsdaten ausgeben. Der Export setzt eine erfolgreiche technische Prüfung voraus.',
          'Export approved invoices as XRechnung in UBL XML or as a ZUGFeRD PDF with embedded invoice data. Exports must pass technical validation before release.',
        ],
        'code',
        ['Ausgang', 'Outgoing invoices'],
      ],
      [
        ['Freigaben im Team abbilden', 'Set up team approvals'],
        [
          'Mit Rollen und Freigaben legen Sie fest, wer Entwürfe bearbeitet, Angaben prüft und Rechnungen freigibt. Bei Eingangsrechnungen bleiben Originaldatei und Prüfbericht verfügbar.',
          'Roles and approvals control who can edit drafts, verify details and approve invoices. For incoming invoices, the original file and validation report remain available.',
        ],
        'people',
        ['Zusammenarbeit', 'Team workflow'],
      ],
      [
        ['In vorhandene Systeme einbinden', 'Integrate with existing systems'],
        [
          'Wir klären, wie Daten aus Website, Portal oder Buchhaltung übernommen und weitergegeben werden können. Wo geeignete Schnittstellen fehlen, kann ein Dateiimport oder -export den Ablauf verbinden.',
          'We map how data can move between your website, portal or accounting tools. File imports and exports can connect the workflow where suitable APIs are unavailable.',
        ],
        'automation',
        ['Integration', 'Integration'],
      ],
    ],
  },
  steps: {
    eyebrow: ['Ablauf', 'Process'],
    title: ['Von Ihren Beispieldateien bis zur Einführung', 'From your sample files to rollout'],
    steps: [
      [
        ['Ablauf und Formate klären', 'Map your workflow and formats'],
        [
          'Wir gehen typische Rechnungen, Formate, beteiligte Rollen und vorhandene Systeme mit Ihnen durch.',
          'We review typical invoices, file formats, team roles and the systems you already use.',
        ],
        'search',
      ],
      [
        ['Oberfläche und Schnittstellen festlegen', 'Agree on the interface and integrations'],
        [
          'Wir halten fest, welche Funktionen Sie brauchen und ob sie in Ihre Website, ins Portal oder in eine eigenständige App gehören.',
          'Together we define the features you need and decide whether they belong in your website, portal or a standalone app.',
        ],
        'design',
      ],
      [
        ['Mit Beispieldateien testen und übergeben', 'Test with sample files and hand over'],
        [
          'Wir testen Eingabe, Freigabe und Export mit repräsentativen Dateien. Ihr Team bekommt eine Einführung und eine Dokumentation für den Betrieb.',
          'We test import, approval and export with representative files. Your team receives a walkthrough and operating documentation.',
        ],
        'check',
      ],
    ],
  },
  price: {
    eyebrow: ['Paket und Preis', 'Package and price'],
    title: ['Ihre E-Rechnungssoftware zum Festpreis', 'Your e-invoicing app at a fixed price'],
    subtitle: [
      'Starten Sie mit der eigenständigen App. Im Konfigurator können Sie die Einbindung in Ihre bestehende Website oder eine neue Website mit CMS wählen und Extras ergänzen. Für individuelle Schnittstellen erstellen wir ein Angebot.',
      'Start with the standalone app. In the configurator, choose integration into your existing site or a new website with a CMS, then add any extras. Request a quote for custom integrations.',
    ],
  },
  faq: [
    [
      ['Welche Formate unterstützt die Anwendung?', 'Which formats can the app handle?'],
      [
        'Taxful liest XRechnung in UBL und CII sowie unterstützte ZUGFeRD-PDFs. Es exportiert XRechnung als UBL-XML und ZUGFeRD als PDF mit eingebettetem CII-XML. Benötigte Profile klären wir vor der Umsetzung.',
        'Taxful reads XRechnung in UBL and CII and supported ZUGFeRD PDFs. It exports XRechnung as UBL XML and ZUGFeRD as a PDF with embedded CII XML. We confirm required profiles before building your solution.',
      ],
    ],
    [
      [
        'Kann ich vorhandene PDFs in E-Rechnungen umwandeln?',
        'Can I convert existing PDFs into e-invoices?',
      ],
      [
        'Aus einer PDF oder einem Scan erstellen wir einen prüfbaren Entwurf. Ihr Team kontrolliert und ergänzt die Daten. Nach Freigabe und erfolgreicher technischer Validierung kann die E-Rechnung exportiert werden.',
        'A PDF or scan can become a draft your team can check and complete. Once approved and technically validated, the e-invoice is available to export.',
      ],
    ],
    [
      ['Wofür kommt KI zum Einsatz?', 'Where is AI used?'],
      [
        'Die KI unterstützt bei unstrukturierten Vorlagen wie PDFs und Scans. Strukturierte XML-Rechnungen liest die Anwendung direkt aus. Die technische Prüfung übernimmt der jeweilige Validator.',
        'AI helps extract information from unstructured sources such as PDFs and scans. The app reads structured XML directly, and the format-specific validator performs the technical checks.',
      ],
    ],
    [
      [
        'Können wir die Funktionen in unsere Website einbauen?',
        'Can we add these features to our website?',
      ],
      [
        'Ja. Wir können zum Beispiel einen Upload und eine Rechnungsansicht in Ihr bestehendes Portal einbauen oder eine eigenständige Web-App bereitstellen. Welche Daten sich mit Ihrer Buchhaltung austauschen lassen, hängt von deren Schnittstellen ab.',
        'Yes. For example, we can add upload and invoice viewing to your existing portal or deliver a standalone web app. Data exchange with your accounting software depends on its available interfaces.',
      ],
    ],
    [
      ['Welche Rechnungsarten können wir abbilden?', 'Which invoice types can we support?'],
      [
        'Je nach Exportprofil kommen neben Standardrechnungen auch Korrektur-, Teil- und Schlussrechnungen infrage. Welche Dokumentarten und Pflichtfelder Sie brauchen, besprechen wir anhand Ihrer Beispiele.',
        'Alongside standard invoices, supported export profiles can cover corrections, partial invoices and final invoices. We confirm the document types and required fields with your examples.',
      ],
    ],
  ],
}
