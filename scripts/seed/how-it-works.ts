/**
 * The "How we work" page, German and English side by side. It follows the patterns of large
 * companies' process pages: choose your path first, then numbered steps that say what the customer
 * does, what we do and what they get, plus what to prepare, what is included and what happens when
 * plans change. Every promise repeats what the rest of the site already states (FAQ, pricing).
 */
import {
  action,
  buttons,
  cards,
  comparison,
  detailedSteps,
  facts,
  faq,
  fullWidth,
  page,
  steps,
  text,
  twoColumns,
} from './builders'
import { faqEntries } from './faq'

type Locale = 'de' | 'en'

export function howItWorksData(locale: Locale) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return {
    eyebrow: t('Ablauf', 'Process'),
    title: t('So arbeiten wir', 'How we work'),
    subtitle: t(
      'Vom ersten Gespräch bis nach dem Start wissen Sie bei jedem Schritt, was passiert, was Sie tun und was Sie bekommen. Zum Festpreis, ohne Überraschungen.',
      'From the first conversation to after launch, you know at every step what happens, what you do and what you get. At a fixed price, with no surprises.',
    ),
    actions: [
      action(t('Paket wählen', 'Choose a package'), page('pricing')),
      action(t('Projekt beschreiben', 'Describe your project'), page('contact'), 'secondary'),
    ],
    seo: {
      title: t(
        'So arbeiten wir: Ablauf, Preise & Lieferzeit | Rheino Köln',
        'How we work: process, prices & delivery | Rheino Cologne',
      ),
      description: t(
        'So läuft Ihr Projekt mit Rheino aus Köln: Festpreis vorab, 20–30 % Anzahlung, Feedbackrunden inklusive, Start und Wartung. Jeder Schritt klar erklärt.',
        'How your project with Rheino in Cologne works: a fixed price up front, a 20–30% deposit, feedback rounds included, launch and maintenance. Every step explained.',
      ),
    },
    sections: [
      fullWidth({}, [
        facts([
          [t('Festpreis', 'Fixed price'), t('Steht fest, bevor wir anfangen – auch für jedes Extra', 'Agreed before we start, for every extra too')],
          [t('20–30 %', '20–30%'), t('Anzahlung zum Start, den Rest zahlen Sie nach Fertigstellung', 'Deposit to start; you pay the rest once the work is done')],
          [t('2 Runden', '2 rounds'), t('Feedback vor dem Start inklusive, bei Websites und Shops', 'Of feedback before launch, included for websites and shops')],
          [t('3 Werktage', '3 days'), t('Etwa so lange dauert eine Starter-Website; jedes Paket nennt seine Lieferzeit', 'Roughly what a starter website takes; every package states its delivery time')],
        ]),
      ]),
      fullWidth(
        {
          eyebrow: t('Zwei Wege', 'Two ways'),
          title: t('Paket online bestellen oder Angebot erhalten', 'Order a package online or get a quote'),
          subtitle: t(
            'Passt eines unserer Pakete, bestellen Sie es direkt online. Brauchen Sie etwas Besonderes, erhalten Sie ein Angebot zum Festpreis. Danach läuft alles gleich ab.',
            'If one of our packages fits, order it online right away. If you need something special, you get a fixed-price quote. From then on, everything runs the same way.',
          ),
        },
        [
          comparison(
            [t('Paket online', 'Package online'), t('Individuelles Angebot', 'Custom quote')],
            [
              [t('Passt, wenn …', 'Best if …'), [t('der Umfang eines Pakets zu Ihnen passt', "a package's scope fits your needs"), t('Sie Schnittstellen oder mehrere Abläufe brauchen', 'you need integrations or several workflows')]],
              [t('So starten Sie', 'How you start'), [t('Paket, Extras und Wartung online wählen', 'Choose package, extras and maintenance online'), t('Vorhaben beschreiben, wir melden uns', 'Describe your project, we get back to you')]],
              [t('Gespräch vorab', 'Call beforehand'), [t('Gern, aber nicht nötig', 'Welcome, but not required'), t('Ja – per Video oder vor Ort', 'Yes – by video or in person')]],
              [t('Preis', 'Price'), [t('Festpreis, sofort beim Zusammenstellen', 'Fixed price, shown as you choose'), t('Festpreis im Angebot, bevor wir starten', 'Fixed price in the quote, before we start')]],
              [t('Lieferzeit', 'Delivery time'), [t('Steht bei jedem Paket', 'Stated on every package'), t('Steht mit dem Zeitplan im Angebot', 'In the quote, with the timeline')]],
              [t('Bezahlung', 'Payment'), [t('Anzahlung über Stripe, Rest nach Fertigstellung', 'Deposit via Stripe, the rest when it is done'), t('Anzahlung über Stripe, Rest nach Fertigstellung', 'Deposit via Stripe, the rest when it is done')]],
            ],
          ),
          buttons([
            [t('Pakete und Preise', 'Packages and pricing'), page('pricing')],
            [t('Projekt beschreiben', 'Describe your project'), page('contact'), 'secondary'],
          ]),
        ],
      ),
      fullWidth(
        {
          eyebrow: t('Schritt für Schritt', 'Step by step'),
          title: t('Sieben Schritte von der Idee bis zur Betreuung', 'Seven steps from idea to ongoing care'),
          subtitle: t(
            'Bei jedem Schritt sehen Sie, was Sie tun, was wir tun und was Sie danach in der Hand haben. Ihr eigener Aufwand bleibt klein: Um die Technik kümmern wir uns.',
            'At every step you see what you do, what we do and what you have afterwards. Your own effort stays small: we take care of the technology.',
          ),
        },
        [
          detailedSteps([
            {
              title: t('Kennenlernen', 'Getting to know you'),
              text: t(
                'Sie erzählen uns, was Sie vorhaben – über unsere Kontaktseite, per WhatsApp, im Videogespräch oder in der Region Köln persönlich. Passt ein Paket, können Sie diesen Schritt überspringen.',
                'Tell us what you have in mind – via our contact page, on WhatsApp, in a video call or in person around Cologne. If a package fits, you can skip this step.',
              ),
              icon: 'chatbot',
              note: t('Unverbindlich', 'No obligation'),
              yourPart: t('Ein paar Sätze zu **Ziel, Alltag und Budget**.', 'A few sentences about **your goal, your day-to-day work and your budget**.'),
              ourPart: t(
                'Zuhören, nachfragen und **ehrlich sagen, was sich lohnt** – auch wenn es ein kleineres Paket ist.',
                'Listen, ask questions and **tell you honestly what is worth it** – even if that is a smaller package.',
              ),
              result: t(
                'Eine **klare Empfehlung**: welches Paket passt oder ob ein Angebot sinnvoller ist.',
                'A **clear recommendation**: which package fits, or whether a quote makes more sense.',
              ),
            },
            {
              title: t('Festpreis vereinbaren', 'Agree on a fixed price'),
              text: t(
                'Sie stellen Ihr Paket online zusammen oder erhalten von uns ein Angebot mit Umfang, Preis und Zeitplan. Alle laufenden Kosten, etwa für Hosting oder KI-Nutzung, nennen wir vorab.',
                'You put your package together online or get a quote from us with scope, price and timeline. We name all running costs, such as hosting or AI usage, up front.',
              ),
              icon: 'tag',
              note: t('Festpreis', 'Fixed price'),
              yourPart: t(
                'Paket, Extras und Wartung wählen und **ein paar Fragen beantworten** – oder unser Angebot prüfen.',
                'Choose the package, extras and maintenance and **answer a few questions** – or review our quote.',
              ),
              ourPart: t(
                'Umfang, Preis und Lieferzeit **verbindlich festlegen** – im Paket oder im Angebot.',
                'Set scope, price and delivery time **in writing** – in the package or the quote.',
              ),
              result: t('**Gesamtpreis und Lieferzeit**, bevor Sie etwas bezahlen.', '**The total price and delivery time** before you pay anything.'),
            },
            {
              title: t('Anzahlung und Inhalte', 'Deposit and content'),
              text: t(
                'Sie bestellen und zahlen eine Anzahlung, sicher über Stripe. Danach sagen wir Ihnen genau, was wir brauchen, zum Beispiel Logo, Fotos und Texte.',
                'You order and pay a deposit, securely via Stripe. Then we tell you exactly what we need, such as your logo, photos and texts.',
              ),
              icon: 'payment',
              note: t('20–30 % zum Start', '20–30% to start'),
              yourPart: t(
                '**Anzahlung zahlen** und Ihre Inhalte schicken. Was Sie vorbereiten können, steht weiter unten.',
                '**Pay the deposit** and send your content. What you can prepare is listed further down.',
              ),
              ourPart: t('Ihr Projekt einplanen und Ihnen **genau sagen, was noch fehlt**.', 'Schedule your project and **tell you exactly what is still missing**.'),
              result: t('**Ihren Auftrag im Kundenkonto**, mit Status und Zahlungen.', '**Your order in your customer account**, with status and payments.'),
            },
            {
              title: t('Umsetzung', 'Building it'),
              text: t(
                'Wir gestalten und entwickeln – zuerst für kleine Bildschirme. Die Lieferzeit läuft, sobald alle Inhalte bei uns sind.',
                'We design and build – for small screens first. The delivery time starts once we have all your content.',
              ),
              icon: 'code',
              note: t('Mit Zwischenständen', 'With previews'),
              yourPart: t('Nur **kurz erreichbar** sein, falls wir eine Frage haben.', 'Just be **briefly reachable** in case we have a question.'),
              ourPart: t(
                'Design, Technik, Ihre Texte in Form bringen und die **Grundlagen für Google** – alles aus einer Hand.',
                'Design, technology, polishing your texts and **the basics for Google** – all from one team.',
              ),
              result: t('**Regelmäßige Zwischenstände** statt einer Überraschung am Ende.', '**Regular previews** instead of a surprise at the end.'),
            },
            {
              title: t('Feedback und Feinschliff', 'Feedback and polish'),
              text: t(
                'Sie sehen alles, bevor es live geht, und sagen uns, was anders sein soll. Bei Websites und Onlineshops sind zwei Feedbackrunden enthalten, bei individueller Software zeigen wir regelmäßig Zwischenstände.',
                'You see everything before it goes live and tell us what should change. Websites and online shops include two feedback rounds; for custom software we show previews regularly.',
              ),
              icon: 'edit',
              note: t('2 Runden inklusive', '2 rounds included'),
              yourPart: t(
                'Änderungswünsche **sammeln** und uns **pro Runde gebündelt** schicken.',
                '**Collect** your change requests and send them **together, once per round**.',
              ),
              ourPart: t(
                'Ihr Feedback umsetzen und alles auf **Smartphone, Tablet und Computer** prüfen.',
                'Apply your feedback and check everything on **phones, tablets and computers**.',
              ),
              result: t(
                'Ein Ergebnis, das **Sie freigegeben** haben. Mehrkosten gibt es nur mit Ihrer Zustimmung.',
                'A result **you have approved**. Extra costs only ever with your consent.',
              ),
            },
            {
              title: t('Start', 'Launch'),
              text: t(
                'Nach Ihrer Freigabe geht alles live. Auf Wunsch registrieren wir Ihre Domain und hosten auf Servern in Deutschland, mit SSL-Verschlüsselung und Backups.',
                'Once you approve, everything goes live. If you like, we register your domain and host on servers in Germany, with SSL encryption and backups.',
              ),
              icon: 'launch',
              note: t('Server in Deutschland', 'Servers in Germany'),
              yourPart: t('Freigeben und den **Restbetrag im Kundenkonto** zahlen.', 'Approve it and pay **the remaining amount in your account**.'),
              ourPart: t(
                'Veröffentlichen, Domain und SSL einrichten und **alte Adressen weiterleiten**, wenn Sie umziehen.',
                'Publish, set up the domain and SSL and **redirect old addresses** if you are moving.',
              ),
              result: t(
                'Ihre Lösung ist online. **Inhalte, Daten und Domain gehören Ihnen.**',
                'Your solution is live. **Your content, data and domain belong to you.**',
              ),
            },
            {
              title: t('Betreuung', 'Ongoing care'),
              text: t(
                'Auf Wunsch halten wir alles sicher und aktuell. Wartung ist freiwillig: Sie wählen sie bei der Bestellung oder vereinbaren sie jederzeit später.',
                'If you like, we keep everything secure and up to date. Maintenance is optional: choose it when you order or add it any time later.',
              ),
              icon: 'support',
              note: t('Freiwillig', 'Optional'),
              yourPart: t('Uns Bescheid geben, wenn Sie **etwas ändern oder erweitern** möchten.', 'Let us know when you want to **change or extend something**.'),
              ourPart: t(
                '**Updates und Sicherheitskorrekturen**, ein Blick auf die Erreichbarkeit und eine kleine Änderung bis 30 Minuten pro Monat.',
                '**Updates and security fixes**, an eye on uptime and one small change of up to 30 minutes a month.',
              ),
              result: t(
                'Wartung **ab 50 € im Monat** – und Änderungen für **80 € statt 120 €** pro Stunde.',
                'Maintenance **from €50 a month** – and changes for **€80 instead of €120** per hour.',
              ),
            },
          ]),
        ],
      ),
      fullWidth(
        {
          eyebrow: t('Ihr Gegenwert', 'Your value'),
          title: t('Was Sie für Ihr Geld bekommen', 'What you get for your money'),
          subtitle: t(
            'Bei Websites und Onlineshops gehört das zum Standard, nicht zu den Extras. Den genauen Umfang jedes Pakets sehen Sie vor der Bestellung.',
            'For websites and online shops this is standard, not an extra. You see the exact scope of every package before you order.',
          ),
          tone: 'surface',
        },
        [
          cards([
            [t('Fürs Handy gemacht', 'Made for phones'), t('Wir gestalten **zuerst für kleine Bildschirme** und prüfen alles auf Smartphone, Tablet und Computer.', 'We design **for small screens first** and check everything on phones, tablets and computers.'), 'mobile'],
            [t('Gut gefunden werden', 'Easy to find'), t('Klare Struktur, Seitentitel, Beschreibungen und **schnelle Ladezeiten** gehören immer dazu.', 'A clear structure, page titles, descriptions and **fast loading** are always part of it.'), 'search'],
            [t('Barrierearm', 'Accessible'), t('**Klare Kontraste**, eine verständliche Struktur und Bedienung per Tastatur – von Anfang an.', '**Clear contrast**, an understandable structure and keyboard navigation – from the start.'), 'accessibility'],
            [t('Texte in Form gebracht', 'Polished texts'), t('Ihre eigenen Texte bringen wir in eine **klare Struktur** und glätten sie sprachlich.', 'We put your own texts into **a clear structure** and polish the language.'), 'edit'],
            [t('Sicher gebaut', 'Built securely'), t('**SSL-Verschlüsselung, Backups und Updates** – und nur die Bausteine, die Ihre Website wirklich braucht.', '**SSL encryption, backups and updates** – and only the parts your website really needs.'), 'shield'],
            [t('Datensparsam', 'Privacy-friendly'), t('**Ohne unnötige Tracker** – deshalb ist oft kein Cookie-Banner nötig.', '**No unnecessary trackers** – so often no cookie banner is needed.'), 'lock'],
            [t('Es gehört Ihnen', 'It belongs to you'), t('Ihre **Inhalte, Daten und Domain** gehören Ihnen. Sie können jederzeit wechseln.', 'Your **content, data and domain** belong to you. You can switch at any time.'), 'check'],
            [t('Kurze Wege', 'Short paths'), t('Sie sprechen mit dem Team, das baut – **live auf Englisch, schriftlich auch auf Deutsch**, in Köln auch persönlich.', 'You talk to the team that builds it – **live in English, in writing in German too**, and in person in Cologne.'), 'people'],
          ]),
        ],
      ),
      twoColumns(
        {
          eyebrow: t('Transparenz', 'Transparency'),
          title: t('Sie sehen jederzeit, wo Ihr Projekt steht', 'You always see where your project stands'),
          alignment: 'center',
        },
        [
          text(
            t(
              `In Ihrem **Kundenkonto** sehen Sie den Stand Ihres Auftrags, Ihre Zahlungen und den offenen Betrag – ohne nachzufragen.

- Der Status Ihres Auftrags, von „Eingegangen“ bis „Abgeschlossen“
- Alle Zahlungen und der offene Restbetrag
- Eine E-Mail, sobald der Rest fällig ist, und ein Button zum Bezahlen

Sie zahlen auf der sicheren Bezahlseite von **Stripe**. Ihre Kartendaten gehen direkt an Stripe – wir sehen oder speichern sie nie.`,
              `In your **customer account** you see the status of your order, your payments and the amount still due – without having to ask.

- The status of your order, from “Received” to “Completed”
- All payments and the remaining amount
- An email as soon as the rest is due, with a button to pay

You pay on **Stripe**'s secure payment page. Your card details go straight to Stripe – we never see or store them.`,
            ),
          ),
        ],
        [
          steps([
            [t('Eingegangen', 'Received'), t('Ihre Bestellung und Ihre Anzahlung sind bei uns.', 'Your order and your deposit have arrived.'), 'mail'],
            [t('In Arbeit', 'In progress'), t('Wir setzen um und zeigen Ihnen Zwischenstände.', 'We build it and show you previews.'), 'code'],
            [t('Geliefert', 'Delivered'), t('Ihre Lösung ist fertig. Ist eine Anzahlung offen, zahlen Sie jetzt den Rest.', 'Your solution is ready. If you paid a deposit, you now pay the rest.'), 'launch'],
            [t('Abgeschlossen', 'Completed'), t('Alles erledigt. Auf Wunsch geht es mit der Wartung weiter.', 'All done. If you like, maintenance takes over from here.'), 'check'],
          ]),
        ],
      ),
      twoColumns(
        {
          eyebrow: t('Vorbereitung', 'Preparation'),
          title: t('Was Sie vorbereiten können', 'What you can prepare'),
          subtitle: t(
            'Keine Sorge, wenn etwas fehlt: Nach der Bestellung sagen wir Ihnen genau, was wir brauchen.',
            "Don't worry if something is missing: after you order, we tell you exactly what we need.",
          ),
          tone: 'surface',
        },
        [
          text(
            t(
              `### Für Websites und Onlineshops

- Ihr Logo, falls vorhanden
- Fotos von Ihnen, Ihrem Team und Ihrer Arbeit
- Texte oder Stichpunkte – den Feinschliff übernehmen wir
- Kontaktdaten und Öffnungszeiten
- Impressum und Datenschutzerklärung, zum Beispiel von einem Rechtstexte-Service
- Bei Onlineshops: Ihre Produkte mit Bildern und Preisen

Keine guten Fotos? Dann finden wir gemeinsam eine Lösung, zum Beispiel lizenzfreie Bilder für den Anfang.`,
              `### For websites and online shops

- Your logo, if you have one
- Photos of you, your team and your work
- Texts or bullet points – we do the polishing
- Contact details and opening hours
- Legal notice and privacy policy, for example from a legal-text service
- For online shops: your products with pictures and prices

No good photos? Then we find a solution together, for example licence-free images to start with.`,
            ),
          ),
        ],
        [
          text(
            t(
              `### Für KI-Assistenten und Automatisierungen

- Ihre häufigsten Fragen und die passenden Antworten
- Öffnungszeiten, Leistungen und Preise, die der Assistent nennen darf
- Ein Beispiel, wie die Aufgabe heute abläuft
- Welche Programme Sie heute nutzen
- Wer übernimmt, wenn der Assistent nicht weiterweiß

Technisches Wissen brauchen Sie nicht. Wir bauen und erklären die Lösung, und Sie bekommen eine kurze Anleitung.`,
              `### For AI assistants and automations

- Your most common questions and the right answers
- Opening hours, services and prices the assistant may mention
- An example of how the task works today
- Which apps you use today
- Who takes over when the assistant can't help

You don't need technical knowledge. We build and explain the solution, and you get short instructions.`,
            ),
          ),
        ],
      ),
      fullWidth(
        {
          eyebrow: t('Fair geregelt', 'Fair rules'),
          title: t('Und wenn etwas anders kommt?', 'And if things change?'),
          subtitle: t(
            'Klare Regeln für die Fälle, die in Projekten vorkommen – damit Sie nie überrascht werden.',
            'Clear rules for the things that happen in projects – so you are never caught off guard.',
          ),
        },
        [
          cards([
            [t('Ein neuer Wunsch', 'A new request'), t('Geht ein Wunsch über den vereinbarten Umfang hinaus, **sagen wir Ihnen vorher, was er kostet**. Sie entscheiden.', 'If a request goes beyond the agreed scope, **we tell you the cost first**. You decide.'), 'tag'],
            [t('Inhalte kommen später', 'Content arrives later'), t('Die Lieferzeit beginnt, sobald **alle Inhalte bei uns** sind. Der Preis bleibt fest.', 'The delivery time starts once **we have all your content**. The price stays fixed.'), 'clock'],
            [t('Sie möchten wachsen', 'You want to grow'), t('Ergänzen Sie **Extras zum Festpreis**, wann immer Sie sie brauchen – ohne Neuanfang.', 'Add **extras at fixed prices** whenever you need them, without starting over.'), 'launch'],
            [t('Etwas hakt nach dem Start', 'Something breaks after launch'), t('Mit Wartung **achten wir auf die Erreichbarkeit** und kümmern uns. Ohne Wartung helfen wir auf Anfrage zum Stundensatz.', 'With maintenance, **we keep an eye on uptime** and step in. Without it, we help on request at our hourly rate.'), 'shield'],
          ]),
        ],
      ),
      fullWidth({ eyebrow: 'FAQ', title: t('Häufige Fragen zum Ablauf', 'Questions about the process') }, [
        faq(
          faqEntries(locale, [
            'Wie lange dauert es?',
            'Wie viel Zeit muss ich selbst einplanen?',
            'Wie viele Korrekturen sind enthalten?',
            'Was, wenn ich mitten im Projekt etwas ändern möchte?',
            'Wie und wann bezahle ich?',
            'Soll ich ein Paket wählen oder ein Angebot anfragen?',
            'Kann ich Wartung später dazubuchen?',
            'Arbeiten Sie nur mit Unternehmen aus Köln?',
          ]),
        ),
        buttons([[t('Alle Fragen ansehen', 'See all questions'), page('faq'), 'secondary']]),
      ]),
      fullWidth(
        {
          title: t('Bereit für Schritt 1?', 'Ready for step 1?'),
          subtitle: t(
            'Stellen Sie Ihr Paket online zusammen oder beschreiben Sie uns Ihr Vorhaben. Wir melden uns mit einer ehrlichen Einschätzung.',
            "Put your package together online or describe your project to us. We'll get back to you with an honest assessment.",
          ),
          tone: 'strong',
        },
        [
          buttons([
            [t('Paket wählen', 'Choose a package'), page('pricing')],
            [t('Projekt beschreiben', 'Describe your project'), page('contact'), 'secondary'],
          ]),
        ],
      ),
    ],
  }
}

/** The first published "How we work" page, so the upgrade script only replaces untouched pages. */
export function originalHowItWorks(locale: Locale) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return {
    eyebrow: t('Ablauf', 'Process'),
    title: t('So arbeiten wir', 'How we work'),
    subtitle: t('Vom ersten Gespräch bis nach dem Start – in klaren Schritten.', 'From the first conversation to after launch, in clear steps.'),
    sections: [
      fullWidth({}, [
        cards(
          [
            [t('Anfrage', 'Enquiry'), t('Sie beschreiben kurz Ihr Vorhaben.', 'You briefly describe your project.')],
            [t('Gespräch', 'Conversation'), t('Wir klären Ziele, Umfang und Zeitplan.', 'We clarify goals, scope and timeline.')],
            [t('Paket oder Angebot', 'Package or quote'), t('Sie bestellen ein Paket oder erhalten ein Angebot.', 'You order a package or receive a quote.')],
            [t('Umsetzung', 'Delivery'), t('Wir setzen um und zeigen Zwischenstände.', 'We build it and share regular previews.')],
            [t('Start', 'Launch'), t('Gemeinsamer Test, dann geht es live.', 'We test together, then go live.')],
            [t('Betreuung', 'Support'), t('Auf Wunsch kümmern wir uns um Wartung und Updates.', 'If you like, we take care of maintenance and updates.')],
          ],
          { numbered: true },
        ),
      ]),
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
