/**
 * AI starter package (workshop, team training, simple rules, plan), German and English.
 *
 * Language: the owner teaches in English, so the live parts are in English and every document is in
 * German and English. "Live auf Deutsch" is prepared as an extra but switched off: turn it on only
 * once a German-speaking trainer is agreed, and update the two language answers in the FAQ then.
 *
 * Prices are about 12 hours at the published hourly rate (€120) for the base package. Wording
 * rules: no legal advice, no "AI Act certified", no promised savings.
 */
import { AI_START_SLUG } from '../../src/lib/website/ai-start-highlights'
import type { Service } from '../../src/payload-types'
import type { ServiceContent } from './service-content'
import { serviceSections } from './service-sections'

export { AI_START_SLUG }

type Locale = 'de' | 'en'

const PRICES = {
  base: 149_000,
  secondSession: 29_000,
  onSite: 24_000,
  pilot: 42_000,
  refresher: 29_000,
  germanTrainer: 59_000,
}

const copy = {
  de: {
    title: 'KI-Einstieg für Ihr Team',
    summary:
      'Workshop und Team-Schulung live auf Englisch, alle Unterlagen auch auf Deutsch. Danach wissen Sie, wo KI Ihnen Arbeit abnimmt, was sie kostet und womit Sie anfangen.',
  },
  en: {
    title: 'AI starter package for your team',
    summary:
      'A live workshop and team training in English, with every document in German too. You will know where AI can take work off your hands, what it costs and where to start.',
  },
}

const seo = {
  de: {
    title: 'KI-Workshop und Schulung auf Englisch für Teams | Rheino',
    description:
      'KI-Workshop und Team-Schulung live auf Englisch, Unterlagen auf Deutsch und Englisch. Mit KI-Regeln und Plan zum Festpreis, online in ganz Deutschland.',
  },
  en: {
    title: 'AI Training in English for Teams in Germany | Rheino',
    description:
      'A live AI workshop and team training in English, with documents in German and English. Includes AI rules and a clear plan at a fixed price, anywhere in Germany.',
  },
}

const content: ServiceContent = {
  points: [
    ['**Bis zu drei passende Einsätze** für KI in Ihrem Betrieb', '**Up to three AI uses** that fit your business'],
    ['**Team-Schulung** mit Beispielen aus Ihrem Alltag', '**Team training** with examples from your daily work'],
    ['**Live auf Englisch**, Unterlagen auf Deutsch und Englisch', '**Live in English**, documents in German and English'],
    ['**Einfache Regeln**: welche Tools, welche Daten', '**Simple rules**: which tools, which data'],
    ['**Schriftlicher Plan** mit Kosten und nächsten Schritten', '**A written plan** with costs and next steps'],
  ],
  audience: {
    eyebrow: ['Für wen', 'Who it is for'],
    title: ['Für Teams, die mit KI anfangen wollen', 'For teams ready to start with AI'],
    subtitle: [
      'Sie brauchen kein Vorwissen und keine IT-Abteilung. Alltagsenglisch im Team reicht.',
      'You need no prior knowledge and no IT department. Everyday English is enough.',
    ],
    cards: [
      [['Internationale Teams', 'International teams'], ['Wenn Sie **im Alltag Englisch sprechen** oder nicht alle sicher Deutsch können.', 'When you **speak English at work** or not everyone is confident in German.'], 'language'],
      [['Büros und Dienstleister', 'Offices and services'], ['E-Mails, Protokolle und Texte, die **jeden Tag Zeit kosten**.', 'Emails, minutes and documents that **take time every day**.'], 'briefcase'],
      [['Handel und Onlineshops', 'Retail and online shops'], ['Produkttexte und **immer gleiche Kundenfragen**.', 'Product texts and **the same customer questions** again and again.'], 'shop'],
      [['Teams, die KI schon privat nutzen', 'Teams already using their own AI tools'], ['Wenn niemand genau weiß, **welche Tools und Daten erlaubt sind**.', 'When nobody is sure **which tools and data are allowed**.'], 'people'],
    ],
  },
  benefits: {
    eyebrow: ['Ihre Vorteile', 'Your advantages'],
    title: ['Erst verstehen, dann investieren', 'Understand first, then invest'],
    subtitle: ['Was Sie nach dem Paket in der Hand haben.', 'What you have in hand afterwards.'],
    cards: [
      [['Einsätze, die zu Ihnen passen', 'Uses that fit your business'], ['Wir gehen **Ihre Abläufe** durch und wählen bis zu drei Aufgaben aus, bei denen KI helfen kann.', 'We go through **how you work** and pick up to three tasks where AI can help.'], 'search', ['Bis zu 3 Einsätze', 'Up to 3 uses']],
      [['Ein Team, das mitkommt', 'A team that is on board'], ['Ihr Team übt an **eigenen Beispielen, auch auf Deutsch**, und lernt, wo KI Fehler macht.', 'Your team practises on **its own examples, in German too**, and learns where AI gets things wrong.'], 'people', ['90 Minuten', '90 minutes']],
      [['Klare Regeln', 'Clear rules'], ['Zwei Seiten in einfacher Sprache: **welche Tools, welche Daten, wer prüft**.', 'Two pages in plain language: **which tools, which data, who checks**.'], 'shield', ['Deutsch und Englisch', 'German and English']],
      [['Kosten vor der Entscheidung', 'Costs before you decide'], ['Der Plan nennt für jeden Einsatz **Aufwand, laufende Kosten und Risiken**.', 'For each use, the plan sets out **effort, running costs and risks**.'], 'payment', ['Schriftlich', 'In writing']],
      [['Ehrliche Einschätzung', 'An honest assessment'], ['Reicht ein **fertiges Tool** oder lohnt sich KI nicht, steht das genauso im Plan.', 'If an **off-the-shelf tool** is enough, or AI is not worth it, the plan says so.'], 'check', ['Auch ein Nein', 'Even if it is a no']],
      [['Frei in der Umsetzung', 'Free to choose what is next'], ['Den Plan setzen Sie **selbst, mit uns oder mit anderen** um.', 'Carry out the plan **yourself, with us or with someone else**.'], 'launch', ['Keine Folgepflicht', 'No obligation']],
    ],
  },
  steps: {
    eyebrow: ['Ablauf', 'How it works'],
    title: ['In vier Schritten zum KI-Plan', 'Your AI plan in four steps'],
    steps: [
      [['Fragebogen', 'Questionnaire'], ['Sie beschreiben kurz **Ihre Abläufe und Programme**.', 'You briefly describe **how you work and the software you use**.'], 'edit'],
      [['Workshop', 'Workshop'], ['In zwei Stunden finden wir gemeinsam, auf Englisch, die Aufgaben, **die am meisten Zeit kosten**.', 'In two hours, in English, we find the tasks **that take the most time**.'], 'search'],
      [['Schulung', 'Training'], ['Ihr Team lernt den **sicheren Umgang mit KI** und die neuen Regeln.', 'Your team learns **how to use AI safely** and gets to know the new rules.'], 'people'],
      [['Plan', 'Plan'], ['Sie bekommen den **Plan auf Deutsch und Englisch**, und wir besprechen Ihre Fragen.', 'You receive the **plan in German and English**, and we go through your questions.'], 'check'],
    ],
  },
  price: {
    eyebrow: ['Paket und Preis', 'Package and price'],
    title: ['Ihr KI-Einstieg zum Festpreis', 'Your AI start at a fixed price'],
    subtitle: [
      'Alles Nötige ist im Grundpaket. Lizenzen für KI-Tools sind nicht enthalten; was sie kosten, steht im Plan.',
      'The base package has everything you need. Licences for AI tools are not included; the plan tells you what they cost.',
    ],
  },
  faq: [
    [['In welcher Sprache finden Workshop und Schulung statt?', 'What language are the workshop and training in?'], ['Live **auf Englisch**, in einfachen Worten und ruhigem Tempo. Übungen, KI-Regeln und Plan bekommen Sie **auf Deutsch und Englisch**. Fragen können Sie auch auf Deutsch in den Chat schreiben.', 'Live **in English**, in simple words and at a relaxed pace. You receive the exercises, AI rules and plan **in German and English**. You can also type questions in German in the chat.']],
    [['Geht es auch ganz auf Deutsch?', 'Can it be done entirely in German?'], ['Auf Anfrage. Dafür brauchen wir eine deutschsprachige Trainerin oder einen deutschsprachigen Trainer. [Schreiben Sie uns](/contact) bitte **vor der Bestellung**, dann sagen wir Ihnen, ob es möglich ist und was es kostet.', 'On request. We need a German-speaking trainer for that. Please [write to us](/contact) **before you order**, and we will tell you whether it is possible and what it costs.']],
    [['Brauchen wir Vorwissen?', 'Do we need any prior knowledge?'], ['Nein. Wir erklären alles **in einfacher Sprache** und arbeiten mit Beispielen aus Ihrem Betrieb.', 'No. We explain everything **in plain language** and work with examples from your business.']],
    [
      ['Ist eine KI-Schulung Pflicht?', 'Is AI training mandatory?'],
      [
        'Die EU-KI-Verordnung verlangt in [Artikel 4](https://artificialintelligenceact.eu/ai-act-explorer/digital-omnibus/), dass Unternehmen, die KI einsetzen, **Maßnahmen zur KI-Kompetenz ihres Teams** treffen. Eine bestimmte Schulung oder ein Zertifikat schreibt sie nicht vor. Unsere Schulung kann eine solche Maßnahme sein.',
        '[Article 4](https://artificialintelligenceact.eu/ai-act-explorer/digital-omnibus/) of the EU AI Act requires businesses that use AI to **take measures to support AI literacy in their team**. It does not prescribe a particular course or certificate. Our training can be one such measure.',
      ],
    ],
    [['Ist das eine Rechtsberatung?', 'Is this legal advice?'], ['Nein. Unsere Regeln sind eine **praktische Vorlage für den Alltag**. Rechtliche Fragen, etwa zu Datenschutz oder Betriebsrat, klären Sie bitte mit Ihrer Rechts- oder Datenschutzberatung.', 'No. Our rules are a **practical template for daily work**. Please take legal questions, for example on data protection or a works council, to your legal or data protection adviser.']],
    [['Müssen wir vertrauliche Daten herausgeben?', 'Do we have to share confidential data?'], ['Nein. Für Workshop und Schulung reichen **Beschreibungen und anonymisierte Beispiele**.', 'No. **Descriptions and anonymised examples** are enough for the workshop and the training.']],
    [['Welche KI-Tools empfehlen Sie?', 'Which AI tools do you recommend?'], ['Das hängt von Ihren Aufgaben, Daten und Programmen ab. Im Plan **begründen wir jede Empfehlung** und nennen die laufenden Kosten.', 'That depends on your tasks, data and software. In the plan we **give a reason for every recommendation** and list the running costs.']],
    [['Setzen Sie den Plan auch um?', 'Do you also carry out the plan?'], ['Gern, zum Beispiel mit einer [KI-Automatisierung](/services/ki-automatisierung). Dafür bekommen Sie ein **eigenes Angebot**. Sie sind zu nichts verpflichtet.', 'Yes, for example with an [AI automation](/services/ki-automatisierung). You get a **separate quote** for that and are under no obligation.']],
  ],
}

function ordering(locale: Locale): NonNullable<Service['ordering']> {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return {
    mode: 'order',
    baseName: t('KI-Einstieg', 'AI starter package'),
    baseDescription: t(
      'Workshop, Schulung, Regeln und Plan für ein Unternehmen an einem Standort. Workshop und Schulung finden live online auf Englisch statt, alle Unterlagen gibt es auf Deutsch und Englisch.',
      'Workshop, training, rules and plan for one company at one location. The workshop and training are live online in English, and all documents come in German and English.',
    ),
    basePrice: PRICES.base,
    baseDays: 10,
    depositPercent: 30,
    baseIncludes: [
      { text: t('Workshop zu Ihren Abläufen (2 Stunden, online, auf Englisch)', 'Workshop on how you work (2 hours, online, in English)') },
      { text: t('Bis zu drei KI-Einsätze, nach Nutzen und Aufwand bewertet', 'Up to three AI uses, rated by benefit and effort') },
      { text: t('Team-Schulung für bis zu 10 Personen (90 Minuten, online, auf Englisch)', 'Team training for up to 10 people (90 minutes, online, in English)') },
      { text: t('KI-Regeln für Ihr Team (2 Seiten, Deutsch und Englisch)', 'AI rules for your team (2 pages, German and English)') },
      { text: t('Plan mit Kosten und nächsten Schritten (Deutsch und Englisch)', 'Plan with costs and next steps (German and English)') },
      { text: t('Teilnahmebestätigung für alle Geschulten', 'Confirmation of attendance for everyone trained') },
    ],
    questions: [
      {
        active: true,
        question: t('Wie viele Personen sollen geschult werden?', 'How many people should be trained?'),
        help: t('Für größere Teams schreiben Sie uns bitte.', 'For larger teams, please get in touch.'),
        answers: [
          {
            label: t('Bis zu 10 Personen', 'Up to 10 people'),
            description: t('Ein Schulungstermin, im Paket enthalten.', 'One training session, included in the package.'),
          },
          {
            label: t('11 bis 20 Personen', '11 to 20 people'),
            description: t('Zwei Termine, damit alle üben und fragen können.', 'Two sessions, so everyone can practise and ask questions.'),
            price: PRICES.secondSession,
            days: 1,
          },
        ],
      },
      {
        active: true,
        question: t('Wo sollen Workshop und Schulung stattfinden?', 'Where should the workshop and training take place?'),
        help: t('Beides vor Ort findet am selben Tag statt.', 'On site, both take place on the same day.'),
        answers: [
          {
            label: t('Online per Video', 'Online by video'),
            description: t('In ganz Deutschland, im Paket enthalten.', 'Anywhere in Germany, included in the package.'),
          },
          {
            label: t('Bei Ihnen vor Ort', 'At your business'),
            description: t('Bis etwa 50 km um Köln, Anfahrt inklusive. Weitere Orte auf Anfrage.', 'Within about 50 km of Cologne, travel included. Other places on request.'),
            price: PRICES.onSite,
          },
        ],
      },
    ],
    extras: [
      {
        active: true,
        title: t('Testlauf mit einem KI-Tool', 'Trial run with one AI tool'),
        summary: t('Ein Einsatz aus dem Plan, eingerichtet zum Ausprobieren.', 'One use from the plan, set up for you to try.'),
        description: t(
          'Wir richten ein vorhandenes oder neu gebuchtes KI-Tool für eine Aufgabe ein und geben Ihrem Team drei erprobte Vorlagen dafür. Die Lizenz buchen Sie selbst. Schnittstellen und Automatisierungen sind nicht enthalten.',
          'We set up an AI tool you have or newly subscribe to for one task, and give your team three tested prompt templates for it. You buy the licence yourself. Integrations and automations are not included.',
        ),
        includes: [
          { text: t('Einrichtung für eine Aufgabe', 'Setup for one task') },
          { text: t('Drei getestete Vorlagen', 'Three tested prompt templates') },
          { text: t('Kurze Einweisung online', 'Short online walkthrough') },
        ],
        price: PRICES.pilot,
        days: 3,
        icon: 'automation',
      },
      {
        active: true,
        title: t('Auffrischung nach drei Monaten', 'Refresher after three months'),
        summary: t('Offene Fragen, neue Tools, angepasste Regeln.', 'Open questions, new tools, updated rules.'),
        description: t(
          'Ein Online-Termin von 60 Minuten etwa drei Monate nach der Schulung. Wir klären, was funktioniert und was nicht, und passen Ihre KI-Regeln an.',
          'A 60-minute online session about three months after the training. We look at what works and what does not, and update your AI rules.',
        ),
        includes: [
          { text: t('60 Minuten online', '60 minutes online') },
          { text: t('Aktualisierte KI-Regeln', 'Updated AI rules') },
        ],
        price: PRICES.refresher,
        days: 0,
        icon: 'generic',
      },
      {
        // Off until a German-speaking trainer is agreed (see the note at the top).
        active: false,
        title: t('Workshop und Schulung live auf Deutsch', 'Live workshop and training in German'),
        summary: t('Mit deutschsprachiger Trainerin oder deutschsprachigem Trainer.', 'With a German-speaking trainer.'),
        description: t(
          'Eine deutschsprachige Trainerin oder ein deutschsprachiger Trainer leitet Workshop und Schulung. Wir bereiten alles vor und sind dabei.',
          'A German-speaking trainer leads the workshop and the training. We prepare everything and take part.',
        ),
        includes: [
          { text: t('Workshop auf Deutsch', 'Workshop in German') },
          { text: t('Schulung auf Deutsch', 'Training in German') },
        ],
        price: PRICES.germanTrainer,
        days: 5,
        icon: 'language',
      },
    ],
  }
}

/** The catalog entry, in the shape the starter content expects. */
export const aiStartSeed = {
  slug: AI_START_SLUG,
  sortOrder: 15,
  de: { ...copy.de, points: content.points.map(([de]) => de) },
  en: { ...copy.en, points: content.points.map(([, en]) => en) },
}

/** The whole service page. `selfId` adds the "Package and price" section. */
export const aiStartService = (locale: Locale, selfId?: number) => ({
  slug: AI_START_SLUG,
  sortOrder: aiStartSeed.sortOrder,
  ...copy[locale],
  keyPoints: content.points.map(([de, en]) => ({ text: locale === 'de' ? de : en })),
  ordering: ordering(locale),
  seo: seo[locale],
  sections: serviceSections(content, locale, selfId),
})
