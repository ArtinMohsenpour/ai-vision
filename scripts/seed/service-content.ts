/**
 * Starter content for the service pages, German and English side by side. Key words are wrapped in
 * **double asterisks** and render bold. Prices, delivery times and deposits are never typed here:
 * they come live from each service's Ordering tab (heading facts, "Package and price").
 * The hourly rates (€120, €80 with maintenance) are the company's published rates.
 */
import type { SiteIconName } from '../../src/fields/icons'

type Pair = [de: string, en: string]
type Heading = { eyebrow: Pair; title: Pair; subtitle?: Pair }

export type ServiceContent = {
  points: Pair[]
  audience: Heading & { cards: [Pair, Pair, SiteIconName][] }
  benefits: Heading & { cards: [Pair, Pair, SiteIconName, Pair][] }
  steps: Heading & { steps: [Pair, Pair, SiteIconName][] }
  price: Heading
  faq: [Pair, Pair][]
}

const rates: Pair = ['**120 € pro Stunde**, mit Wartung **80 €**', '**€120 per hour**, or **€80** with maintenance']

const fixedPrice: Heading = {
  eyebrow: ['Paket und Preis', 'Package and price'],
  title: ['Ein klarer Festpreis – Extras nach Bedarf', 'One clear fixed price – extras as needed'],
  subtitle: [
    'Starten Sie mit dem Grundpaket und ergänzen Sie nur, was Sie wirklich brauchen. Alle Preise sind Festpreise.',
    'Start with the base package and add only what you really need. All prices are fixed prices.',
  ],
}

export const serviceContent: Record<string, ServiceContent> = {
  'ki-telefon-und-chat-assistenten': {
    points: [
      ['**Rund um die Uhr** erreichbar – auch nach Feierabend', 'Reachable **24/7**, even after closing time'],
      ['Antworten **aus Ihren eigenen Informationen**', 'Answers **from your own information**'],
      ['**Termine und Rückrufe** automatisch aufgenommen', '**Bookings and callbacks** taken automatically'],
      ['**Übergabe an Ihr Team**, wenn es nötig ist', '**Hands over to your team** when needed'],
    ],
    audience: {
      eyebrow: ['Für wen', 'Who it is for'],
      title: ['Für Betriebe mit vielen Anfragen', 'For businesses with lots of questions'],
      subtitle: [
        'Wenn das Telefon klingelt, während Sie arbeiten, antwortet der Assistent für Sie.',
        'When the phone rings while you work, the assistant answers for you.',
      ],
      cards: [
        [['Restaurants und Cafés', 'Restaurants and cafés'], ['Öffnungszeiten, Allergene, Reservierungen – **auch mitten im Service**.', 'Opening hours, allergens, bookings – **even in the middle of service**.'], 'restaurant'],
        [['Praxen und Studios', 'Practices and studios'], ['Termine vereinbaren und verschieben, **ohne dass jemand ans Telefon muss**.', 'Book and move appointments **without anyone picking up the phone**.'], 'calendar'],
        [['Läden', 'Shops'], ['Fragen zu Sortiment, Verfügbarkeit und Abholung – **rund um die Uhr** beantwortet.', 'Questions about products, stock and pick-up – answered **around the clock**.'], 'shop'],
        [['Handwerk und Dienstleister', 'Trades and services'], ['Anfragen aufnehmen, während Sie **beim Kunden oder auf der Baustelle** sind.', 'Take enquiries while you are **with a customer or on site**.'], 'tools'],
      ],
    },
    benefits: {
      eyebrow: ['Ihre Vorteile', 'Your advantages'],
      title: ['Weniger Telefon, mehr Zeit', 'Fewer calls, more time'],
      subtitle: ['Was ein KI-Assistent für Ihr Unternehmen übernimmt.', 'What an AI assistant takes off your plate.'],
      cards: [
        [['Keine verpassten Anrufe', 'No more missed calls'], ['Der Assistent ist **24/7 erreichbar** – abends, am Wochenende und im Urlaub.', 'The assistant is **available 24/7** – evenings, weekends and holidays included.'], 'clock', ['24/7', '24/7']],
        [['Antworten, die zu Ihnen passen', 'Answers that fit your business'], ['Er ist darauf eingestellt, **nur aus Ihren Informationen** zu antworten – Öffnungszeiten, Preise, FAQ.', 'It is set up to answer **only from your information** – opening hours, prices, FAQ.'], 'chatbot', ['Ihre Inhalte', 'Your content']],
        [['Termine ohne Hin und Her', 'Bookings without back and forth'], ['Termine, Reservierungen und **Rückrufwünsche** landen direkt bei Ihnen.', 'Appointments, bookings and **callback requests** go straight to you.'], 'calendar', ['Direkt bei Ihnen', 'Straight to you']],
        [['Ihr Team behält die Kontrolle', 'Your team stays in control'], ['Bei schwierigen Fragen **übergibt der Assistent an Sie** – per E-Mail oder Rückruf.', 'For tricky questions, **the assistant hands over to you** by email or callback.'], 'people', ['Übergabe ans Team', 'Handover to your team']],
        [['Mehrsprachig', 'Multilingual'], ['Antwortet auf **Deutsch und Englisch** – weitere Sprachen auf Wunsch.', 'Answers in **German and English** – more languages on request.'], 'language', ['2+ Sprachen', '2+ languages']],
        [['Festpreis statt Personalkosten', 'A fixed price, not a salary'], ['**Einmal einrichten zum Festpreis** – ohne Umsatzsteuer obendrauf (§ 19 UStG).', '**Set up once at a fixed price** – with no VAT on top (§19 UStG).'], 'payment', ['Festpreis', 'Fixed price']],
      ],
    },
    steps: {
      eyebrow: ['Ablauf', 'How it works'],
      title: ['In vier Schritten zu Ihrem Assistenten', 'Your assistant in four steps'],
      steps: [
        [['Gespräch', 'Conversation'], ['Wir klären, **welche Fragen** der Assistent beantworten soll.', 'We agree on **which questions** the assistant should answer.'], 'chatbot'],
        [['Wissen sammeln', 'Gather knowledge'], ['Sie geben uns **Ihre Infos und FAQ**, wir bereiten sie auf.', 'You give us **your information and FAQ**; we prepare it.'], 'cms'],
        [['Einrichten und testen', 'Set up and test'], ['Wir richten den Assistenten ein und **testen ihn gemeinsam mit Ihnen**.', 'We set up the assistant and **test it with you**.'], 'code'],
        [['Live gehen', 'Go live'], ['Der Assistent geht live. Änderungen danach: ' + rates[0] + '.', 'The assistant goes live. Later changes: ' + rates[1] + '.'], 'launch'],
      ],
    },
    price: fixedPrice,
    faq: [
      [['Gibt sich der Assistent als Mensch aus?', 'Does the assistant pretend to be human?'], ['Nein. Er antwortet freundlich und natürlich, aber **Ihre Kundschaft weiß, dass sie mit einem Assistenten spricht**.', 'No. It answers in a friendly, natural way, but **your customers know they are talking to an assistant**.']],
      [['Was passiert, wenn er eine Frage nicht beantworten kann?', "What if it can't answer a question?"], ['Dann nimmt er das Anliegen auf und **leitet es per E-Mail an Sie weiter** – damit keine Anfrage verloren geht.', 'It takes down the request and **forwards it to you by email**, so no enquiry gets lost.']],
      [['Woher kennt der Assistent die Antworten?', 'Where do the answers come from?'], ['Aus den Informationen, die Sie uns geben: Website, Öffnungszeiten, Preise, FAQ. **Sie können die Inhalte jederzeit ändern lassen.**', 'From the information you give us: website, opening hours, prices, FAQ. **You can have the content updated at any time.**']],
      [['Was ist mit dem Datenschutz?', 'What about data protection?'], ['Wir wählen Dienste, die zur DSGVO passen, und speichern **nur, was für Ihre Anfragen nötig ist**. Die Details stehen in Ihrem Angebot.', 'We choose services that fit the GDPR and store **only what your enquiries need**. The details are in your offer.']],
      [['Was kostet der Assistent?', 'What does the assistant cost?'], ['Die Einrichtung hat einen **Festpreis** (siehe oben). Änderungen danach kosten ' + rates[0] + '. **Laufende Kosten** für eine Telefonnummer oder die KI-Nutzung nennen wir Ihnen vorab.', 'Setup has a **fixed price** (see above). Later changes cost ' + rates[1] + '. We tell you any **running costs** for a phone number or AI usage up front.']],
    ],
  },

  'ki-automatisierung': {
    points: [
      ['**Weniger Routinearbeit** für Sie und Ihr Team', '**Less routine work** for you and your team'],
      ['Verbindet **die Tools, die Sie schon nutzen**', 'Connects **the tools you already use**'],
      ['Mit n8n – **auf Wunsch auf Servern in Deutschland**', 'Built with n8n – **on servers in Germany if you like**'],
      ['**Dokumentiert und nachvollziehbar** statt Blackbox', '**Documented and traceable**, not a black box'],
    ],
    audience: {
      eyebrow: ['Typische Aufgaben', 'Typical tasks'],
      title: ['Für alle, die ihre Zeit zurückwollen', 'For anyone who wants their time back'],
      subtitle: ['Diese Aufgaben erledigt ein Ablauf für Sie.', 'A workflow handles these tasks for you.'],
      cards: [
        [['Anfragen sortieren', 'Sorting enquiries'], ['E-Mails und Formulare werden **automatisch zugeordnet** und beantwortet.', 'Emails and forms are **sorted and answered automatically**.'], 'mail'],
        [['Belege ohne Suchen', 'Receipts without the search'], ['Belege einsammeln, benennen und **an die Buchhaltung weitergeben**.', 'Collect and name receipts and **pass them to your bookkeeping**.'], 'payment'],
        [['Termine und Erinnerungen', 'Appointments and reminders'], ['Bestätigungen und Erinnerungen gehen **von selbst raus**.', 'Confirmations and reminders go out **on their own**.'], 'calendar'],
        [['Schluss mit Abtippen', 'No more retyping'], ['Daten wandern **automatisch zwischen Ihren Tools** – ohne Kopieren und Einfügen.', 'Data moves **between your tools automatically** – no copy and paste.'], 'analytics'],
      ],
    },
    benefits: {
      eyebrow: ['Ihre Vorteile', 'Your advantages'],
      title: ['Ihre Abläufe laufen von selbst', 'Your routine runs itself'],
      subtitle: ['Was eine Automatisierung Ihnen bringt.', 'What an automation gives you.'],
      cards: [
        [['Jede Woche Zeit sparen', 'Save time every week'], ['Wiederkehrende Handgriffe erledigt der Ablauf – **Sie kümmern sich um Ihre Kundschaft**.', 'The workflow does the repetitive steps – **you take care of your customers**.'], 'clock', ['Weniger Routine', 'Less routine']],
        [['400+ Apps, ein Ablauf', '400+ apps, one workflow'], ['n8n verbindet **über 400 Dienste** wie E-Mail, Kalender, Tabellen und Buchhaltung.', 'n8n connects **over 400 services** such as email, calendars, spreadsheets and bookkeeping.'], 'automation', ['Mit n8n', 'Built with n8n']],
        [['Daten in Deutschland', 'Data in Germany'], ['Auf Wunsch läuft n8n **auf Servern in Deutschland** statt in einer fremden Cloud.', "If you like, n8n runs **on servers in Germany** instead of someone else's cloud."], 'server', ['DSGVO-freundlich', 'GDPR-friendly']],
        [['KI, wo sie hilft', 'AI where it helps'], ['KI **fasst Texte zusammen, sortiert Anfragen** und schlägt Antworten vor – Sie behalten die Kontrolle.', 'AI **summarises texts, sorts enquiries** and drafts replies – you stay in control.'], 'sparkles', ['Optional', 'Optional']],
        [['Fehler fallen sofort auf', 'Errors get noticed'], ['Wenn etwas hakt, **bekommen Sie sofort eine E-Mail**.', 'If something goes wrong, **you get an email right away**.'], 'shield', ['E-Mail-Hinweis', 'Email alert']],
        [['Festpreis pro Ablauf', 'A fixed price per workflow'], ['Sie wissen **vor dem Start**, was es kostet – **ohne Umsatzsteuer obendrauf**.', 'You know the cost **before we start** – **with no VAT on top**.'], 'payment', ['Festpreis', 'Fixed price']],
      ],
    },
    steps: {
      eyebrow: ['Ablauf', 'How it works'],
      title: ['Von der Idee zum laufenden Ablauf', 'From idea to running workflow'],
      steps: [
        [['Aufgabe finden', 'Find the task'], ['Wir schauen gemeinsam, **welche Aufgabe Sie am meisten Zeit kostet**.', 'Together we find **the task that costs you the most time**.'], 'search'],
        [['Planen', 'Plan'], ['Sie erhalten einen klaren Plan und den **Festpreis** – vor dem Start.', 'You get a clear plan and the **fixed price** – before we start.'], 'edit'],
        [['Bauen und testen', 'Build and test'], ['Wir bauen den Ablauf und **testen ihn mit echten Beispielen**.', 'We build the workflow and **test it with real examples**.'], 'code'],
        [['Übergabe', 'Handover'], ['Sie bekommen eine **kurze Anleitung**. Änderungen später: ' + rates[0] + '.', 'You get **short instructions**. Later changes: ' + rates[1] + '.'], 'launch'],
      ],
    },
    price: fixedPrice,
    faq: [
      [['Was ist n8n?', 'What is n8n?'], ['Ein Werkzeug für Automatisierungen, das Ihre Programme miteinander verbindet. Sein **Quellcode ist offen einsehbar** und es kann **auf eigenen Servern** laufen.', 'A tool for automations that connects your apps. Its **source code is openly available** and it can **run on your own servers**.']],
      [['Welche Tools lassen sich verbinden?', 'Which tools can be connected?'], ['Fast alle mit einer Schnittstelle: E-Mail, Kalender, Tabellen, CRM, Buchhaltung und mehr. **Wir prüfen Ihre Tools vorab.**', 'Almost anything with an API: email, calendars, spreadsheets, CRM, bookkeeping and more. **We check your tools up front.**']],
      [['Brauche ich technisches Wissen?', 'Do I need technical knowledge?'], ['Nein. Wir bauen und erklären den Ablauf. Sie bekommen eine **kurze Anleitung** und wissen, an wen Sie sich wenden.', 'No. We build and explain the workflow. You get **short instructions** and know whom to ask.']],
      [['Was passiert, wenn sich eines meiner Tools ändert?', 'What if one of my tools changes?'], ['Dann passen wir den Ablauf an: ' + rates[0] + '. Größere Umbauten erhalten Sie als **Festpreis-Angebot**.', 'Then we adjust the workflow: ' + rates[1] + '. Larger changes come as a **fixed-price quote**.']],
      [['Fallen laufende Kosten an?', 'Are there running costs?'], ['Je nach Lösung für Hosting oder genutzte Dienste. **Wir nennen sie Ihnen vorab**, bevor Sie bestellen.', 'Depending on the setup, for hosting or the services used. **We tell you up front**, before you order.']],
    ],
  },

  'seo-und-ki-suche': {
    points: [
      ['**Gefunden werden** bei Google und in Karten-Apps', '**Get found** on Google and in map apps'],
      ['Sichtbar in **KI-Suchen wie ChatGPT**', 'Visible in **AI search such as ChatGPT**'],
      ['**Technischer Check** Ihrer Website', '**Technical check** of your website'],
      ['**Klarer Bericht** mit den nächsten Schritten', '**A clear report** with next steps'],
    ],
    audience: {
      eyebrow: ['Für wen', 'Who it is for'],
      title: ['Für Unternehmen, die vor Ort gefunden werden wollen', 'For businesses that want to be found locally'],
      subtitle: ['Wer in Ihrer Nähe sucht, soll Sie finden.', 'People searching near you should find you.'],
      cards: [
        [['Gastronomie', 'Restaurants and cafés'], ['Wer „Restaurant in der Nähe“ sucht, soll **Sie finden** – mit Karte und Öffnungszeiten.', 'People searching "restaurant near me" should **find you** – with map and opening hours.'], 'restaurant'],
        [['Läden', 'Shops'], ['**Öffnungszeiten, Weg und Sortiment** – direkt in der Suche.', '**Opening hours, directions and products** – right in search.'], 'shop'],
        [['Handwerk', 'Trades'], ['Sichtbar für Suchen **in Ihrem Einsatzgebiet**.', 'Visible for searches **in your service area**.'], 'tools'],
        [['Selbstständige', 'Freelancers'], ['Mit Inhalten, die **die echten Fragen Ihrer Kundschaft** beantworten.', "With content that answers **your customers' real questions**."], 'briefcase'],
      ],
    },
    benefits: {
      eyebrow: ['Ihre Vorteile', 'Your advantages'],
      title: ['Sichtbar, wo Ihre Kundschaft sucht', 'Visible where your customers search'],
      subtitle: ['Klassische Suche, Karten und KI-Assistenten – an einem Ort erledigt.', 'Classic search, maps and AI assistants – handled in one place.'],
      cards: [
        [['Wissen, was bremst', 'Know what holds you back'], ['Wir finden, **was Google bremst** – Ladezeit, Struktur, fehlende Angaben.', 'We find **what holds Google back** – speed, structure, missing details.'], 'search', ['Technischer Check', 'Technical check']],
        [['Ein Profil, das überzeugt', 'A profile that convinces'], ['Ihr **Google-Unternehmensprofil** wird vollständig und aktuell – mit Karte, Zeiten und Fotos.', 'Your **Google Business Profile** becomes complete and up to date – with map, hours and photos.'], 'location', ['Google-Profil', 'Google profile']],
        [['Verstanden von KI-Assistenten', 'Understood by AI assistants'], ['Klare Inhalte und **strukturierte Daten**, die auch **ChatGPT & Co.** verstehen.', 'Clear content and **structured data** that **ChatGPT and co.** understand.'], 'sparkles', ['KI-Suche', 'AI search']],
        [['Seiten mit klarer Botschaft', 'Pages with a clear message'], ['Seitentitel und Texte, die **die Fragen Ihrer Kundschaft** beantworten.', "Page titles and texts that answer **your customers' questions**."], 'edit', ['Titel und Texte', 'Titles and texts']],
        [['Klarer Bericht', 'A clear report'], ['Sie sehen, **was wir verbessert haben** und was als Nächstes sinnvoll ist.', 'You see **what we improved** and what makes sense next.'], 'analytics', ['Ohne Fachchinesisch', 'No jargon']],
        [['Ehrlich statt Versprechen', 'Honest, not hype'], ['Niemand kann Platz 1 garantieren. Wir versprechen **saubere Arbeit nach den Regeln** der Suchmaschinen.', "No one can guarantee first place. We promise **clean work by search engines' rules**."], 'shield', ['Keine leeren Versprechen', 'No empty promises']],
      ],
    },
    steps: {
      eyebrow: ['Ablauf', 'How it works'],
      title: ['In vier Schritten sichtbarer', 'More visible in four steps'],
      steps: [
        [['Analyse', 'Analysis'], ['Wir prüfen Ihre Website, **Ihr Google-Profil** und Ihre Mitbewerber vor Ort.', 'We check your website, **your Google profile** and local competitors.'], 'search'],
        [['Optimierung', 'Optimisation'], ['Wir verbessern **Titel, Beschreibungen, Struktur** und Ihr Unternehmensprofil.', 'We improve **titles, descriptions, structure** and your business profile.'], 'edit'],
        [['KI-Suche', 'AI search'], ['Wir ergänzen **strukturierte Daten**, die Suchmaschinen und KI-Assistenten lesen.', 'We add **structured data** that search engines and AI assistants read.'], 'sparkles'],
        [['Bericht', 'Report'], ['Sie erhalten einen **Bericht mit den nächsten Schritten** – zum Festpreis.', 'You get a **report with next steps** – at a fixed price.'], 'analytics'],
      ],
    },
    price: fixedPrice,
    faq: [
      [['Garantieren Sie Platz 1 bei Google?', 'Do you guarantee first place on Google?'], ['Nein – das kann niemand seriös versprechen. Wir sorgen dafür, dass **Google Ihre Website gut versteht** und Ihr Profil vollständig ist.', 'No – nobody can honestly promise that. We make sure **Google understands your website** and your profile is complete.']],
      [['Was ist KI-Suche?', 'What is AI search?'], ['Immer mehr Menschen fragen **ChatGPT, Perplexity oder die Google-KI**, statt klassisch zu suchen. Klare Inhalte und strukturierte Daten helfen, **dort genannt zu werden**.', "More and more people ask **ChatGPT, Perplexity or Google's AI** instead of searching. Clear content and structured data help you **get mentioned there**."]],
      [['Wann sehe ich Ergebnisse?', 'When will I see results?'], ['Technische Verbesserungen wirken oft **nach einigen Wochen**. Sichtbarkeit wächst Schritt für Schritt.', 'Technical improvements often show **after a few weeks**. Visibility grows step by step.']],
      [['Funktioniert das mit meiner bestehenden Website?', 'Does it work with my existing website?'], ['Meist ja. **Wir prüfen vorab**, was Ihr System erlaubt, und sagen es Ihnen ehrlich.', 'Usually, yes. **We check up front** what your system allows and tell you honestly.']],
      [['Was kostet die Betreuung danach?', 'What does support cost afterwards?'], ['Einzelne Leistungen erhalten Sie zum **Festpreis**. Änderungen nach Aufwand kosten ' + rates[0] + '.', 'Individual services come at a **fixed price**. Changes billed by time cost ' + rates[1] + '.']],
    ],
  },

  'software-und-apps': {
    points: [
      ['**Genau auf Ihre Abläufe** zugeschnitten', 'Built **around how you work**'],
      ['**Klarer Umfang und Festpreis** vor dem Start', '**Clear scope and fixed price** before we start'],
      ['**In Etappen geliefert** – Sie sehen früh Ergebnisse', '**Delivered in stages** – you see results early'],
      ['**Wartung nach dem Start** für 80 € statt 120 € pro Stunde', '**Maintenance after launch** at €80 instead of €120 per hour'],
    ],
    audience: {
      eyebrow: ['Typische Projekte', 'Typical projects'],
      title: ['Wenn Standardsoftware nicht passt', "When off-the-shelf software doesn't fit"],
      subtitle: ['Software, die sich nach Ihnen richtet – nicht umgekehrt.', 'Software that adapts to you – not the other way round.'],
      cards: [
        [['Excel ersetzen', 'Replace spreadsheets'], ['Ersetzen Sie **Excel-Listen und Zettel** durch eine App für Ihr Team.', 'Replace **spreadsheets and paper** with an app for your team.'], 'cms'],
        [['Kundenportale', 'Customer portals'], ['Ihre Kundschaft sieht **Aufträge, Termine und Dokumente** online.', 'Your customers see **orders, appointments and documents** online.'], 'people'],
        [['Systeme verbinden', 'Connect your systems'], ['Wir verbinden Ihre Programme, damit **Daten nur einmal erfasst** werden.', 'We connect your programs so **data is entered only once**.'], 'automation'],
        [['Teams unterwegs', 'Teams on the go'], ['Aufträge, Fotos und Zeiten **direkt vom Einsatzort** erfassen.', 'Record jobs, photos and hours **right from the job site**.'], 'mobile'],
      ],
    },
    benefits: {
      eyebrow: ['Ihre Vorteile', 'Your advantages'],
      title: ['Software, die zu Ihnen passt', 'Software that fits you'],
      subtitle: ['Planbar im Preis, verständlich im Ablauf.', 'Predictable in price, clear in process.'],
      cards: [
        [['Keine Überraschungen', 'No surprises'], ['Vor dem Start legen wir **schriftlich fest**, was die Software kann.', 'Before we start, we **put in writing** what the software does.'], 'edit', ['Schriftlich vereinbart', 'Agreed in writing']],
        [['Planbare Kosten', 'Predictable costs'], ['Sie erhalten ein **Angebot zum Festpreis** – ohne Umsatzsteuer obendrauf (§ 19 UStG).', 'You get a **fixed-price quote** – with no VAT on top (§19 UStG).'], 'payment', ['Festpreis-Angebot', 'Fixed-price quote']],
        [['Früh mitreden', 'Have your say early'], ['Wir liefern **in Etappen**, damit Sie früh ausprobieren und mitreden können.', 'We deliver **in stages**, so you can try it early and have your say.'], 'launch', ['Regelmäßige Vorschau', 'Regular previews']],
        [['Überall nutzbar', 'Works everywhere'], ['Im Browser **auf Smartphone, Tablet und Computer** – ohne Installation.', 'In the browser **on phone, tablet and computer** – nothing to install.'], 'mobile', ['Im Browser', 'In the browser']],
        [['Daten in Deutschland', 'Data in Germany'], ['Hosting **auf Servern in Deutschland**, datensparsam umgesetzt.', 'Hosted **on servers in Germany**, built with privacy in mind.'], 'server', ['DSGVO-freundlich', 'GDPR-friendly']],
        [['Günstiger mit Wartung', 'Cheaper with maintenance'], ['Mit Wartung kosten Änderungen **80 € statt 120 € pro Stunde**.', 'With maintenance, changes cost **€80 instead of €120 per hour**.'], 'support', ['Ein Drittel günstiger', 'A third cheaper']],
      ],
    },
    steps: {
      eyebrow: ['Ablauf', 'How it works'],
      title: ['Vom ersten Gespräch zur fertigen App', 'From first conversation to finished app'],
      steps: [
        [['Gespräch', 'Conversation'], ['Wir verstehen **Ihre Abläufe** und was die Software lösen soll.', 'We learn **how you work** and what the software should solve.'], 'chatbot'],
        [['Konzept und Angebot', 'Concept and quote'], ['Sie erhalten **Umfang, Zeitplan und Festpreis** schriftlich.', 'You get **scope, timeline and fixed price** in writing.'], 'edit'],
        [['Entwicklung in Etappen', 'Built in stages'], ['Sie sehen **regelmäßig Zwischenstände** und geben Feedback.', 'You see **regular previews** and give feedback.'], 'code'],
        [['Start und Betreuung', 'Launch and care'], ['Gemeinsamer Test, Übergabe und **Einweisung Ihres Teams**.', 'Joint testing, handover and **training for your team**.'], 'launch'],
      ],
    },
    price: fixedPrice,
    faq: [
      [['Was kostet eine individuelle Software?', 'What does custom software cost?'], ['Das hängt vom Umfang ab. Sie erhalten **vor dem Start einen Festpreis** – oder starten mit einem Paket, wenn es passt.', 'It depends on the scope. You get a **fixed price before we start** – or start with a package if one fits.']],
      [['Wie lange dauert die Entwicklung?', 'How long does development take?'], ['Der Zeitplan steht **im Angebot**. Weil wir in Etappen liefern, sehen Sie **früh erste Ergebnisse**.', 'The timeline is **in the quote**. Because we deliver in stages, you see **first results early**.']],
      [['Web-App oder App aus dem App-Store?', 'Web app or app store app?'], ['Meist reicht eine **Web-App**: Sie läuft überall, ohne Installation, und ist günstiger. Brauchen Sie eine App-Store-App, **sagen wir es Ihnen ehrlich**.', 'A **web app** is usually enough: it runs everywhere, needs no install and costs less. If you need an app store app, **we will tell you honestly**.']],
      [['Können Sie bestehende Software anbinden?', 'Can you connect existing software?'], ['Ja, wenn sie eine **Schnittstelle** hat. Wir prüfen das vorab.', 'Yes, if it has an **API**. We check this up front.']],
      [['Was passiert nach dem Start?', 'What happens after launch?'], ['Änderungen kosten ' + rates[0] + '. Größere Erweiterungen erhalten Sie als **Festpreis-Angebot**.', 'Changes cost ' + rates[1] + '. Larger extensions come as a **fixed-price quote**.']],
    ],
  },
}
