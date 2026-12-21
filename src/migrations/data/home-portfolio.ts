import { portfolioProjects, type PortfolioProject } from './portfolio-projects'

/*
 * Today's home portfolio, in its order on the page. `pnpm content:seed` writes this list to a new
 * database, and migration 20261221_180000 adds any of these projects an existing list is missing.
 * Claims stay provable (memory: provable marketing claims).
 */

const [himmelStudio, medToday, patientsToday] = portfolioProjects

/** Rheino's own n8n enquiry assistant; the same copy as migration 20261219_143000. */
export const enquiryAssistant: PortfolioProject = {
  title: 'KI-Anfrage-Assistent',
  filename: 'rheino-portfolio-enquiry-assistant.webp',
  stack: 'n8n, Google Gemini, Next.js, Payload CMS, PostgreSQL',
  de: {
    category: 'Automatisierung mit n8n und KI',
    status: 'Bei uns im Einsatz',
    role: 'Eigenes Projekt: Konzept, Entwicklung und Betrieb',
    description:
      'Wenn jemand unser Kontaktformular oder eine Angebotsanfrage abschickt, übernimmt ein n8n-Workflow den ersten Schritt: Er ordnet die Anfrage einer Leistung zu, erkennt Dringendes und schreibt einen Antwortentwurf in der Sprache der Anfrage. Nach wenigen Sekunden liegt der Entwurf im Admin-Bereich, nur für uns sichtbar. Wir prüfen ihn, passen ihn an und senden selbst – automatisch verschickt wird nichts. Wir nutzen den Assistenten in unseren eigenen Kontaktformularen; dasselbe Muster bauen wir für Unternehmen, die viele Anfragen per Formular oder E-Mail bekommen. Der Screenshot zeigt eine Beispielanfrage.',
    features: [
      'Antwortentwurf auf Deutsch oder Englisch, nur im Admin sichtbar',
      'Einordnung nach Leistung und Dringlichkeit',
      'Name, E-Mail und Firma gehen nicht an die KI',
      'Anfragen kommen auch an, wenn n8n oder die KI ausfällt',
      'Hinweis per E-Mail mit Link zur Anfrage',
      'Tageslimit gegen unerwartete KI-Kosten',
    ],
    alt: 'Admin-Ansicht der Kontaktanfrage einer Bäckerei mit dem KI-Antwortentwurf aus n8n',
  },
  en: {
    title: 'AI enquiry assistant',
    category: 'Automation with n8n and AI',
    status: 'In use at Rheino',
    role: 'Our own project: concept, development and operation',
    description:
      'When someone sends our contact form or a quote request, an n8n workflow takes the first step: it matches the enquiry to a service, spots urgent ones and writes a reply draft in the enquiry’s language. A few seconds later the draft is in the admin, visible only to us. We check it, adjust it and send the reply ourselves – nothing goes out automatically. We use the assistant in our own contact forms, and we build the same pattern for businesses that receive many enquiries by form or email. The screenshot shows a sample enquiry.',
    features: [
      'Reply draft in German or English, visible only in the admin',
      'Sorted by service and urgency',
      'Name, email and company never go to the AI',
      'Enquiries still arrive if n8n or the AI fails',
      'Email notice with a link to the enquiry',
      'Daily limit against unexpected AI costs',
    ],
    alt: 'Admin view of a bakery’s contact enquiry with the AI reply draft from n8n',
  },
}

/**
 * Taxful, our own e-invoicing platform (../taxful, docs/document-converter.md there). The public
 * test version runs on Vercel with Stripe in test mode, hence "test version". Formats, checks and
 * roles below are what Taxful implements today; it does not submit anything to ELSTER.
 */
export const taxful: PortfolioProject = {
  title: 'Taxful',
  filename: 'rheino-portfolio-taxful.webp',
  stack: 'Next.js, Payload CMS, PostgreSQL, Google Gemini, Stripe',
  url: 'https://taxful.vercel.app',
  de: {
    category: 'Plattform für E-Rechnungen',
    status: 'Testversion online',
    role: 'Eigenes Projekt: Konzept, Design und Entwicklung',
    description:
      'Taxful macht aus Rechnungen E-Rechnungen. Unternehmen laden Rechnungen als PDF, Word-Datei oder Bild hoch oder importieren sie als Datei aus ihrer Buchhaltungssoftware. Die KI liest die Angaben aus; fehlende oder unsichere Werte bleiben markiert, bis ein Mensch sie prüft. Nach der Freigabe entsteht eine XRechnung oder ZUGFeRD-Datei, die vor dem Export automatisch validiert wird. Eingangsrechnungen von Geschäftspartnern landen mit Prüfbericht im Rechnungseingang.',
    features: [
      'XRechnung 3.0.2 und ZUGFeRD (EN 16931), vor dem Export validiert',
      'KI liest Rechnungen aus PDF, Word und Bildern',
      'Fehlende Angaben bleiben sichtbar, nichts wird erfunden',
      'Firmenkonten mit Rollen für Prüfung und Freigabe',
      'Virenprüfung und privater Speicher für jedes Dokument',
      'Abos mit Stripe, Deutsch und Englisch',
    ],
    alt: 'Startseite von Taxful mit dem Titel „Ihre Rechnungen. Ein klarer Ablauf.“ und Logos von Buchhaltungsprogrammen',
  },
  en: {
    category: 'E-invoicing platform',
    status: 'Test version online',
    role: 'Our own project: concept, design and development',
    description:
      'Taxful turns invoices into e-invoices. Businesses upload invoices as PDF, Word files or images, or import them as files from their accounting software. AI reads the details; missing or uncertain values stay marked until a person checks them. After approval, Taxful creates an XRechnung or ZUGFeRD file that is validated automatically before export. Incoming invoices from business partners land in the invoice inbox with a validation report.',
    features: [
      'XRechnung 3.0.2 and ZUGFeRD (EN 16931), validated before export',
      'AI reads invoices from PDF, Word and images',
      'Missing details stay visible, nothing is made up',
      'Company accounts with roles for review and approval',
      'Virus scan and private storage for every document',
      'Subscriptions with Stripe, German and English',
    ],
    alt: 'Taxful home page with the headline “Ihre Rechnungen. Ein klarer Ablauf.” and accounting software logos',
  },
}

export const homePortfolio: PortfolioProject[] = [himmelStudio, medToday, enquiryAssistant, patientsToday, taxful]
