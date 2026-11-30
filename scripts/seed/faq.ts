/**
 * The FAQ page, German and English side by side, one section per topic. Answers only repeat what
 * the rest of the site promises (prices, process, ownership, hosting); package prices are not
 * typed here because they live in each service's Ordering tab. Links use site paths without a
 * language prefix: [label](/path).
 */
import { action, buttons, faq, fullWidth, page } from './builders'

type Locale = 'de' | 'en'
type Pair = [de: string, en: string]
type Topic = { eyebrow: Pair; title: Pair; questions: [question: Pair, answer: Pair][] }

const rates: Pair = [
  'ohne Wartung **120 € pro Stunde** (60 € je angefangene halbe Stunde), mit Wartung **80 €** (40 € je angefangene halbe Stunde)',
  'without maintenance **€120 per hour** (€60 per started half hour), with maintenance **€80** (€40 per started half hour)',
]

const topics: Topic[] = [
  {
    eyebrow: ['Zusammenarbeit', 'Working together'],
    title: ['Über Rheino und die Zusammenarbeit', 'About Rheino and working with us'],
    questions: [
      [
        ['Wer ist Rheino?', 'Who is Rheino?'],
        [
          'Rheino ist ein Software- und KI-Studio aus Köln: ein Team erfahrener Leute aus verschiedenen Bereichen, die vorher mit und für große Unternehmen gearbeitet haben. Heute bauen wir **Websites, Onlineshops, KI-Assistenten, Automatisierungen und individuelle Software** für kleine Unternehmen. Mehr erfahren Sie auf [Über uns](/about).',
          'Rheino is a software and AI studio in Cologne: a team of experienced people from different fields who previously worked with and for large companies. Today we build **websites, online shops, AI assistants, automations and custom software** for small businesses. Read more on [About us](/about).',
        ],
      ],
      [
        ['Für wen arbeiten Sie?', 'Who do you work for?'],
        [
          'Ausschließlich für Unternehmen: **Selbstständige, Freiberufler, Läden, Cafés und Restaurants, Handwerksbetriebe und kleine Firmen** – also für Unternehmer im Sinne von § 14 BGB. Für Privatpersonen arbeiten wir nicht.',
          'For businesses only: **freelancers, the self-employed, shops, cafés and restaurants, trades and small companies** – i.e. traders within the meaning of §14 BGB (German Civil Code). We do not work for private individuals.',
        ],
      ],
      [
        ['Arbeiten Sie nur mit Unternehmen aus Köln?', 'Do you only work with businesses in Cologne?'],
        [
          'Nein. Wir sind in Köln zu Hause und treffen uns in der Region gern persönlich. Vieles läuft aber online – Bestellung, Abstimmung per Video und Bezahlung –, deshalb arbeiten wir **auch mit Unternehmen außerhalb von Köln**.',
          'No. Cologne is our home and we are happy to meet in person in the region. But much of the work happens online – ordering, video calls and payment – so we **also work with businesses outside Cologne**.',
        ],
      ],
      [
        ['Wie nehme ich Kontakt auf?', 'How do I get in touch?'],
        [
          'Über unsere Seite [Kontakt](/contact). Beschreiben Sie in ein paar Sätzen, was Sie vorhaben – wir melden uns mit Rückfragen oder einem Terminvorschlag. Passt eines unserer Pakete, stellen Sie es auch **direkt online zusammen** und bestellen es.',
          'Through our [contact](/contact) page. Describe in a few sentences what you have in mind – we get back to you with questions or a suggested call. If one of our packages fits, you can also **put it together and order it online** right away.',
        ],
      ],
      [
        ['Wie läuft ein Gespräch mit Ihnen ab?', 'What is a conversation with you like?'],
        [
          'Unkompliziert: per Video, am Telefon, über WhatsApp oder – in der Region Köln – persönlich. Wir klären Ihr Ziel, Ihren Alltag und Ihr Budget und sagen Ihnen **ehrlich, was sich lohnt und was nicht**.',
          'Straightforward: by video, phone, WhatsApp or – in the Cologne area – in person. We talk about your goal, your day-to-day work and your budget, and tell you **honestly what is worth doing and what isn’t**.',
        ],
      ],
      [
        ['Kann ich mit Ihnen auch auf Englisch arbeiten?', 'Can we work together in English?'],
        [
          'Ja. Wir arbeiten auf **Deutsch und Englisch** – und auf Wunsch wird auch Ihre Website oder Ihr Shop zweisprachig.',
          'Yes. We work in **German and English** – and if you like, your website or shop can be bilingual, too.',
        ],
      ],
      [
        ['Was unterscheidet Rheino von einer großen Agentur?', 'How is Rheino different from a large agency?'],
        [
          'Wir bringen Erfahrung aus großen Projekten mit, arbeiten aber wie ein kleines Studio: **feste Preise, die öffentlich auf unserer Website stehen**, kurze Wege und klare Sprache. Sie zahlen für Ihre Lösung – nicht für lange Abstimmungsrunden.',
          'We bring experience from large projects but work like a small studio: **fixed prices that are public on our website**, short paths and plain language. You pay for your solution – not for endless meetings.',
        ],
      ],
      [
        ['Soll ich ein Paket wählen oder ein Angebot anfragen?', 'Should I choose a package or ask for a quote?'],
        [
          'Wählen Sie ein Paket, wenn der beschriebene Umfang passt. Brauchen Sie besondere Schnittstellen, mehrere zusammenhängende Abläufe oder sind Sie unsicher, beschreiben Sie Ihr Vorhaben über die Seite [Kontakt](/contact). **Wir sagen Ihnen ehrlich, was passt** – auch wenn es ein kleineres Paket ist.',
          'Choose a package if the listed scope fits. If you need special integrations, several connected workflows or aren’t sure, describe your project on the [contact](/contact) page. **We tell you honestly what fits** – even if it is a smaller package.',
        ],
      ],
    ],
  },
  {
    eyebrow: ['Preise und Bezahlung', 'Prices and payment'],
    title: ['Was es kostet und wie Sie bezahlen', 'What it costs and how you pay'],
    questions: [
      [
        ['Was kostet eine Website, ein Shop oder ein KI-Assistent?', 'What does a website, shop or AI assistant cost?'],
        [
          'Jede Leistung hat ein **Grundpaket mit Festpreis**. Die aktuellen Einstiegspreise sehen Sie unter [Leistungen](/services) und bei jedem Paket. Beim Zusammenstellen sehen Sie sofort den **Gesamtpreis Ihrer Auswahl** – bevor Sie bestellen. Einen Überblick gibt die Seite [Preise](/pricing).',
          'Every service has a **base package at a fixed price**. You see the current starting prices under [services](/services) and on each package. While putting your package together you see **the total for your selection** right away – before you order. The [pricing](/pricing) page gives an overview.',
        ],
      ],
      [
        ['Sind die Preise wirklich fest?', 'Are the prices really fixed?'],
        [
          'Ja. Was Sie bestellen oder per Angebot annehmen, kostet **genau den vereinbarten Preis**. Mehr zahlen Sie nur, wenn Sie selbst mehr beauftragen – und erst nach Ihrer Zustimmung.',
          'Yes. What you order or accept in a quote costs **exactly the agreed price**. You only pay more if you ask for more yourself – and only after you approve it.',
        ],
      ],
      [
        ['Muss ich Umsatzsteuer zahlen?', 'Do I have to pay VAT?'],
        [
          'Nein. Wir sind Kleinunternehmer nach **§ 19 UStG** und berechnen keine Umsatzsteuer. Der Preis, den Sie sehen, ist Ihr Endpreis, und auf der Rechnung steht der entsprechende Hinweis.',
          'No. We are a small business under **§19 UStG** (German VAT Act) and charge no VAT. The price you see is your final price, and the invoice says so.',
        ],
      ],
      [
        ['Was bedeutet „ab“ beim Preis?', 'What does "from" mean in a price?'],
        [
          'Das ist der Festpreis des Grundpakets. Wählen Sie Extras oder Optionen dazu, sehen Sie **den neuen Gesamtpreis sofort** – bevor Sie bestellen.',
          'It is the fixed price of the base package. If you add extras or options, you see **the new total right away** – before you order.',
        ],
      ],
      [
        ['Wie und wann bezahle ich?', 'How and when do I pay?'],
        [
          'Online über die sichere Bezahlseite von **Stripe**, direkt bei der Bestellung oder nach Annahme eines Angebots. Zum Start zahlen Sie meist nur eine **Anzahlung von 20 bis 30 %**, je nach Paket; den Rest zahlen Sie nach Fertigstellung in Ihrem Kundenkonto.',
          'Online on **Stripe**’s secure payment page, when you order or after accepting a quote. To start, you usually pay only a **deposit of 20 to 30%**, depending on the package; you pay the rest in your customer account once the work is finished.',
        ],
      ],
      [
        ['Sind meine Zahlungsdaten sicher?', 'Are my payment details safe?'],
        [
          'Ja. Sie zahlen auf der Bezahlseite von Stripe, und Ihre Kartendaten gehen **direkt an Stripe** – wir sehen oder speichern sie nie.',
          'Yes. You pay on Stripe’s payment page, and your card details go **straight to Stripe** – we never see or store them.',
        ],
      ],
      [
        ['Welche laufenden Kosten kommen auf mich zu?', 'What running costs should I expect?'],
        [
          'Das hängt von der Leistung ab, etwa Hosting, eine Telefonnummer für den KI-Assistenten, die KI-Nutzung oder Gebühren eines Zahlungsanbieters. **Alle laufenden Kosten nennen wir Ihnen vorab** – bevor Sie bestellen. Wartung ist freiwillig.',
          'It depends on the service: for example hosting, a phone number for the AI assistant, AI usage or a payment provider’s fees. **We tell you all running costs up front** – before you order. Maintenance is optional.',
        ],
      ],
      [
        ['Was kosten Änderungen nach dem Start?', 'What do changes cost after launch?'],
        [
          `Änderungen und neue Funktionen kosten ${rates[0]}. Mit Wartung ist außerdem **einmal im Monat eine kleine Änderung bis 30 Minuten kostenlos**. Für größere Erweiterungen erhalten Sie ein Angebot zum Festpreis.`,
          `Changes and new features cost ${rates[1]}. With maintenance, **one small change of up to 30 minutes a month is free**. For larger extensions, you get a fixed-price quote.`,
        ],
      ],
      [
        ['Was, wenn ich etwas brauche, das in keinem Paket steht?', "What if I need something that isn't in any package?"],
        [
          'Viele Wünsche decken unsere **Extras** ab, jedes mit eigenem Festpreis. Für alles andere senden wir Ihnen ein **Angebot zum Festpreis**, bevor wir beginnen.',
          'Many requests are covered by our **extras**, each at its own fixed price. For everything else, we send you a **fixed-price quote** before we begin.',
        ],
      ],
    ],
  },
  {
    eyebrow: ['Ablauf', 'Process'],
    title: ['Ablauf, Lieferzeit und Feedback', 'Process, delivery time and feedback'],
    questions: [
      [
        ['Wie läuft ein Projekt ab?', 'How does a project work?'],
        [
          'In klaren Schritten: Sie wählen ein Paket oder erhalten ein Angebot, senden uns Ihre Inhalte, wir setzen um und zeigen Ihnen Zwischenstände. Nach Ihrem Feedback geht alles live, und auf Wunsch kümmern wir uns danach um die Wartung. Alle Schritte im Detail: [So arbeiten wir](/how-it-works).',
          'In clear steps: you choose a package or receive a quote, send us your content, we build it and show you progress. After your feedback everything goes live, and if you like, we take care of maintenance afterwards. Every step in detail: [how we work](/how-it-works).',
        ],
      ],
      [
        ['Wie lange dauert es?', 'How long does it take?'],
        [
          'Jedes Paket nennt seine **Lieferzeit in Werktagen**, Extras können einige Tage hinzufügen. Beim Zusammenstellen sehen Sie die voraussichtliche Gesamtdauer. Sie beginnt, sobald alle Inhalte bei uns sind, und hängt auch davon ab, wie schnell Ihr Feedback kommt.',
          'Every package states its **delivery time in working days**, and extras can add a few days. While putting your package together you see the estimated total. It starts once we have all content and also depends on how quickly your feedback comes.',
        ],
      ],
      [
        ['Was brauchen Sie von mir?', 'What do you need from me?'],
        [
          'Je nach Leistung zum Beispiel Logo, Fotos, Texte oder Stichpunkte, Kontaktdaten und Rechtstexte – bei einer Automatisierung ein Beispiel, wie die Aufgabe heute abläuft. Nach der Bestellung sagen wir Ihnen **genau, was wir brauchen**.',
          'Depending on the service, for example your logo, photos, texts or bullet points, contact details and legal texts – for an automation, an example of how the task works today. After you order, we tell you **exactly what we need**.',
        ],
      ],
      [
        ['Wie viele Korrekturen sind enthalten?', 'How many revisions are included?'],
        [
          'Bei Websites und Onlineshops sind **zwei Feedbackrunden vor dem Start** enthalten: In jeder Runde sammeln Sie Ihre Änderungswünsche, und wir setzen sie um. Bei individueller Software sehen Sie regelmäßig Zwischenstände und geben Feedback.',
          'Websites and online shops include **two feedback rounds before launch**: in each round you collect your change requests and we make them. For custom software you see regular previews and give feedback.',
        ],
      ],
      [
        ['Was, wenn ich mitten im Projekt etwas ändern möchte?', 'What if I want to change something mid-project?'],
        [
          'Anpassungen innerhalb des vereinbarten Umfangs gehören zu den Feedbackrunden. Geht ein Wunsch darüber hinaus, **sagen wir Ihnen vorher, was er kostet** – Sie entscheiden.',
          'Adjustments within the agreed scope are part of the feedback rounds. If a request goes beyond that, **we tell you the cost first** – you decide.',
        ],
      ],
      [
        ['Wie viel Zeit muss ich selbst einplanen?', 'How much of my own time do I need?'],
        [
          'Nicht viel: Zeit für das erste Gespräch, für das Zusammenstellen Ihrer Inhalte und für die Feedbackrunden. **Um die Technik kümmern wir uns.**',
          'Not much: time for the first conversation, for gathering your content and for the feedback rounds. **We take care of the technology.**',
        ],
      ],
    ],
  },
  {
    eyebrow: ['Websites und Onlineshops', 'Websites and online shops'],
    title: ['Fragen zu Websites und Onlineshops', 'Questions about websites and online shops'],
    questions: [
      [
        ['Kann ich Inhalte selbst ändern?', 'Can I change the content myself?'],
        [
          'Ja. Mit dem Extra **„Inhalte selbst ändern (CMS)“** bearbeiten Sie Texte, Bilder und Seiten in einem eigenen Verwaltungsbereich – ohne Programmierkenntnisse. Bei Onlineshops ist er immer dabei. Ohne CMS übernehmen wir Änderungen für Sie.',
          'Yes. With the **"Edit content yourself (CMS)"** extra you edit texts, images and pages in your own admin area – no coding needed. Online shops always include it. Without a CMS, we make changes for you.',
        ],
      ],
      [
        ['Funktioniert meine Website auf dem Handy?', 'Does my website work on phones?'],
        [
          'Ja. Viele Ihrer Besucher kommen vom Handy, deshalb gestalten wir **zuerst für kleine Bildschirme** und prüfen alles auf Smartphone, Tablet und Computer.',
          'Yes. Many of your visitors come from phones, so we design **for small screens first** and check everything on phones, tablets and computers.',
        ],
      ],
      [
        ['Kümmern Sie sich um Domain und Hosting?', 'Do you take care of the domain and hosting?'],
        [
          'Auf Wunsch ja: Wir registrieren Ihre Domain und richten das Hosting auf **Servern in Deutschland** ein, mit SSL-Verschlüsselung und Backups. Haben Sie schon Domain und Server, veröffentlichen wir Ihre Website dort.',
          'If you like, yes: we register your domain and set up hosting on **servers in Germany**, with SSL encryption and backups. If you already have a domain and server, we publish your website there.',
        ],
      ],
      [
        ['Können Sie meine bestehende Website überarbeiten oder umziehen?', 'Can you redesign or move my existing website?'],
        [
          'Oft ja. Wir prüfen zuerst, was Ihr bisheriges System erlaubt, und sagen Ihnen **ehrlich, ob sich eine Überarbeitung oder ein Neuaufbau lohnt**. Bei einem Umzug leiten wir alte Adressen weiter, damit Ihre Google-Platzierungen erhalten bleiben.',
          'Often, yes. We first check what your current system allows and tell you **honestly whether a redesign or a rebuild makes more sense**. When moving, we redirect old addresses so your Google rankings stay.',
        ],
      ],
      [
        ['Schreiben Sie auch die Texte?', 'Do you write the texts, too?'],
        [
          'Ihre eigenen Texte bringen wir in eine klare Struktur und glätten sie sprachlich. Bei Websites können Sie außerdem **„Texte für mich schreiben“** wählen: Nach einem kurzen Gespräch schreiben wir die Texte für Sie. Für Onlineshops gibt es Produkttexte als Extra.',
          'We put your own texts into a clear structure and polish them. For websites you can also choose **"Write the texts for me"**: after a short call, we write them for you. For online shops, product copy is available as an extra.',
        ],
      ],
      [
        ['Was ist, wenn ich keine guten Fotos habe?', "What if I don't have good photos?"],
        [
          'Am besten wirken echte Fotos von Ihnen, Ihrem Team und Ihrer Arbeit. Haben Sie noch keine, **besprechen wir gemeinsam, was passt** – zum Beispiel lizenzfreie Bilder für den Anfang.',
          'Real photos of you, your team and your work work best. If you don’t have any yet, **we discuss together what fits** – for example licence-free images to start with.',
        ],
      ],
      [
        ['Kann meine Website zweisprachig sein?', 'Can my website be bilingual?'],
        [
          'Ja, zum Beispiel Deutsch und Englisch – mit eigenen Adressen für jede Sprache, damit Google die passende Version zeigt. Für Onlineshops gibt es dafür ein Extra, für Websites erstellen wir Ihnen ein Angebot.',
          'Yes, for example German and English – with separate addresses for each language so Google shows the right version. Online shops have an extra for this; for websites we send you a quote.',
        ],
      ],
      [
        ['Kann ich auf meiner Website Zahlungen annehmen?', 'Can I take payments on my website?'],
        [
          'Ja. Mit dem Extra **„Online bezahlen (Stripe)“** verkaufen Sie zum Beispiel Gutscheine oder nehmen Anzahlungen an; das Geld geht direkt auf Ihr Stripe-Konto. Für ein ganzes Sortiment gibt es unsere [Onlineshops](/services/online-shop).',
          'Yes. With the **"Online payments (Stripe)"** extra you can sell gift vouchers or take deposits, for example; the money goes straight to your Stripe account. For a whole product range, see our [online shops](/services/online-shop).',
        ],
      ],
      [
        ['Warum ein eigener Onlineshop statt eines Mietshops?', 'Why your own online shop instead of a hosted shop?'],
        [
          'Ein eigener Shop von uns kostet **keine Plattformgebühr und keine Provision**, läuft schnell auf Servern in Deutschland und trägt Ihre Marke. Erweiterungen bekommen Sie zum Festpreis statt als weiteres Abo. Mehr dazu: [Onlineshops](/services/online-shop).',
          'A shop of your own from us has **no platform fee and no commission**, runs fast on servers in Germany and carries your brand. You get extensions at a fixed price instead of another subscription. More: [online shops](/services/online-shop).',
        ],
      ],
      [
        ['Ist meine Website barrierefrei?', 'Is my website accessible?'],
        [
          'Wir bauen **barrierearm von Anfang an**: klare Kontraste, verständliche Struktur und Bedienung per Tastatur. Für Onlineshops, für die das Barrierefreiheitsstärkungsgesetz (BFSG) gilt, prüfen wir auf Wunsch nach WCAG 2.1 AA.',
          'We build **with accessibility in mind from the start**: clear contrast, an understandable structure and keyboard navigation. For online shops covered by the German Accessibility Act (BFSG), we can review against WCAG 2.1 AA.',
        ],
      ],
    ],
  },
  {
    eyebrow: ['KI und Automatisierung', 'AI and automation'],
    title: ['Fragen zu KI-Assistenten und Automatisierung', 'Questions about AI assistants and automation'],
    questions: [
      [
        ['Was kann ein KI-Telefon- oder Chat-Assistent?', 'What can an AI phone or chat assistant do?'],
        [
          'Er nimmt Anrufe und Chat-Anfragen **rund um die Uhr** an, beantwortet häufige Fragen aus Ihren eigenen Informationen und nimmt Termine, Reservierungen oder Rückrufwünsche auf. Schwierige Fragen leitet er an Sie weiter. Mehr dazu: [KI-Telefon- und Chat-Assistenten](/services/ki-telefon-und-chat-assistenten).',
          'It answers calls and chat messages **around the clock**, handles common questions from your own information and takes appointments, bookings or callback requests. It forwards tricky questions to you. More: [AI phone and chat assistants](/services/ki-telefon-und-chat-assistenten).',
        ],
      ],
      [
        ['Gibt sich der Assistent als Mensch aus?', 'Does the assistant pretend to be human?'],
        [
          'Nein. Er antwortet freundlich und natürlich, aber **Ihre Kundschaft weiß, dass sie mit einer KI spricht**.',
          'No. It answers in a friendly, natural way, but **your customers know they are talking to an AI**.',
        ],
      ],
      [
        ['Kann KI Fehler machen?', 'Can AI make mistakes?'],
        [
          'Ja, KI ist nicht unfehlbar. Deshalb antwortet sie bei uns **nur auf Basis Ihrer Informationen**, wichtige Entscheidungen bleiben bei Ihnen, und bei Unsicherheit übergibt sie an Ihr Team. So behalten Sie die Kontrolle.',
          'Yes, AI is not infallible. That is why ours answers **only from your information**, important decisions stay with you, and when in doubt it hands over to your team. You stay in control.',
        ],
      ],
      [
        ['Was passiert mit den Daten meiner Kundschaft?', "What happens to my customers' data?"],
        [
          'Wir wählen Dienste, die zur DSGVO passen, und speichern **nur, was für Ihre Anfragen nötig ist**. Welche Anbieter für Telefonie oder KI beteiligt sind und wo Daten verarbeitet werden, klären wir vor dem Start mit Ihnen.',
          'We choose services that fit the GDPR and store **only what your enquiries need**. Before we start, we agree with you which phone or AI providers are involved and where data is processed.',
        ],
      ],
      [
        ['Welche Aufgaben lassen sich automatisieren?', 'Which tasks can be automated?'],
        [
          'Alles, was regelmäßig gleich abläuft: **Anfragen sortieren, Belege sammeln, Bestätigungen und Erinnerungen versenden** oder Daten zwischen Ihren Programmen übertragen. Wir prüfen vorab, ob sich Ihre Tools verbinden lassen. Mehr dazu: [KI-Automatisierung mit n8n](/services/ki-automatisierung).',
          'Anything that repeats the same way: **sorting enquiries, collecting receipts, sending confirmations and reminders** or moving data between your apps. We check up front whether your tools can be connected. More: [AI automation with n8n](/services/ki-automatisierung).',
        ],
      ],
      [
        ['Was ist n8n?', 'What is n8n?'],
        [
          'Ein Werkzeug für Automatisierungen, das Ihre Programme miteinander verbindet. Sein Quellcode ist offen einsehbar, und es kann **auf Servern in Deutschland** laufen statt in einer fremden Cloud.',
          "A tool for automations that connects your apps. Its source code is openly available, and it can run **on servers in Germany** instead of someone else's cloud.",
        ],
      ],
      [
        ['Brauche ich technisches Wissen?', 'Do I need technical knowledge?'],
        [
          'Nein. Wir bauen und erklären die Lösung. Sie bekommen eine **kurze Anleitung** und wissen, an wen Sie sich wenden.',
          'No. We build and explain the solution. You get **short instructions** and know whom to ask.',
        ],
      ],
    ],
  },
  {
    eyebrow: ['SEO und Sichtbarkeit', 'SEO and visibility'],
    title: ['Gefunden werden bei Google und in KI-Suchen', 'Getting found on Google and in AI search'],
    questions: [
      [
        ['Garantieren Sie Platz 1 bei Google?', 'Do you guarantee first place on Google?'],
        [
          'Nein – das kann niemand seriös versprechen. Wir sorgen dafür, dass **Google Ihre Website gut versteht**, sie schnell lädt und Ihr Unternehmensprofil vollständig ist.',
          'No – nobody can honestly promise that. We make sure **Google understands your website**, it loads fast and your business profile is complete.',
        ],
      ],
      [
        ['Ist SEO bei einer neuen Website schon dabei?', 'Is SEO included in a new website?'],
        [
          'Die Grundlagen ja: klare Struktur, Seitentitel, Beschreibungen und schnelle Ladezeiten. Wer gezielt sichtbarer werden möchte, etwa vor Ort oder in KI-Suchen, nutzt unser Angebot [SEO und KI-Suche](/services/seo-und-ki-suche).',
          'The basics, yes: a clear structure, page titles, descriptions and fast loading. If you want to become more visible on purpose, for example locally or in AI search, see our [SEO and AI search](/services/seo-und-ki-suche) service.',
        ],
      ],
      [
        ['Was ist KI-Suche?', 'What is AI search?'],
        [
          'Immer mehr Menschen fragen **ChatGPT, Perplexity oder die Google-KI**, statt klassisch zu suchen. Klare Inhalte und strukturierte Daten helfen, dort genannt zu werden.',
          "More and more people ask **ChatGPT, Perplexity or Google's AI** instead of searching the classic way. Clear content and structured data help you get mentioned there.",
        ],
      ],
      [
        ['Kümmern Sie sich um mein Google-Unternehmensprofil?', 'Do you take care of my Google Business Profile?'],
        [
          'Ja, im Rahmen von SEO und KI-Suche: Wir machen Ihr Profil **vollständig und aktuell** – mit Karte, Öffnungszeiten und Fotos.',
          'Yes, as part of SEO and AI search: we make your profile **complete and up to date** – with map, opening hours and photos.',
        ],
      ],
      [
        ['Wann sehe ich Ergebnisse?', 'When will I see results?'],
        [
          'Technische Verbesserungen wirken oft **nach einigen Wochen**. Sichtbarkeit wächst Schritt für Schritt.',
          'Technical improvements often show **after a few weeks**. Visibility grows step by step.',
        ],
      ],
    ],
  },
  {
    eyebrow: ['Wartung, Hosting und Sicherheit', 'Maintenance, hosting and security'],
    title: ['Nach dem Start', 'After launch'],
    questions: [
      [
        ['Brauche ich einen Wartungsvertrag?', 'Do I need a maintenance plan?'],
        [
          'Nein, Wartung ist **freiwillig**. Ohne Vertrag erledigen wir Änderungen auf Anfrage für **120 € pro Stunde**, abgerechnet je angefangene halbe Stunde (60 €).',
          'No, maintenance is **optional**. Without a plan we make changes on request for **€120 per hour**, billed per started half hour (€60).',
        ],
      ],
      [
        ['Was kostet die Wartung und was ist enthalten?', 'What does maintenance cost and what is included?'],
        [
          'Jede Leistung hat ihren eigenen Monatspreis, **ab 50 € im Monat**; den genauen Preis sehen Sie beim jeweiligen Paket. Enthalten sind Updates und Sicherheitskorrekturen, **eine kleine Änderung bis 30 Minuten pro Monat** und 80 € statt 120 € pro Stunde für alles Weitere. Für Websites und Onlineshops gibt es zusätzlich **Wartung Plus**: alle Extras abgedeckt und mehrere freie Stunden im Monat.',
          'Each service has its own monthly price, **from €50 a month**; you see the exact price on each package. It includes updates and security fixes, **one small change of up to 30 minutes a month** and €80 instead of €120 per hour for anything else. Websites and online shops also offer **Maintenance Plus**: every extra covered and several free hours a month.',
        ],
      ],
      [
        ['Kann ich Wartung später dazubuchen?', 'Can I add maintenance later?'],
        [
          'Ja, jederzeit. Sie wählen den Plan direkt bei der Bestellung oder vereinbaren ihn später mit uns.',
          'Yes, any time. You choose the plan when you order or agree on it with us later.',
        ],
      ],
      [
        ['Wo werden meine Website und meine Daten gehostet?', 'Where are my website and data hosted?'],
        [
          'Websites und Shops, die wir für Sie betreiben, laufen auf **Servern bei Hetzner in Deutschland**. Bei Telefonie, KI oder angebundenen Programmen können weitere Anbieter Daten verarbeiten – welche, klären wir vor dem Start mit Ihnen.',
          'Websites and shops we run for you are hosted on **Hetzner servers in Germany**. Phone, AI or connected apps may involve other providers that process data – we agree which ones before we start.',
        ],
      ],
      [
        ['Wie sicher ist meine Website?', 'How secure is my website?'],
        [
          'Wir setzen auf **SSL-Verschlüsselung, Backups und regelmäßige Updates** und bauen nur ein, was Ihre Website wirklich braucht – weniger Bausteine bedeuten weniger Angriffsfläche. Mit Wartung halten wir die Technik dauerhaft aktuell.',
          'We rely on **SSL encryption, backups and regular updates** and only add what your website really needs – fewer moving parts mean less to attack. With maintenance, we keep the technology up to date.',
        ],
      ],
      [
        ['Was passiert, wenn meine Website nicht erreichbar ist?', 'What happens if my website goes down?'],
        [
          'Mit Wartung **achten wir auf die Erreichbarkeit** und kümmern uns, wenn etwas hakt. Ohne Wartung helfen wir Ihnen gern auf Anfrage zum Stundensatz.',
          'With maintenance, **we keep an eye on uptime** and step in if something goes wrong. Without maintenance, we are happy to help on request at our hourly rate.',
        ],
      ],
    ],
  },
  {
    eyebrow: ['Daten, Rechte und Recht', 'Data, ownership and legal'],
    title: ['Was Ihnen gehört und wofür wer verantwortlich ist', 'What you own and who is responsible for what'],
    questions: [
      [
        ['Wem gehören Website, Inhalte und Domain?', 'Who owns the website, content and domain?'],
        [
          'Ihre Inhalte, Ihre Daten und Ihre Domain **gehören Ihnen**. Den Code und die Vorlage Ihrer Website stellen wir Ihnen per Lizenz zur Nutzung bereit.',
          'Your content, your data and your domain **belong to you**. We license the code and template of your website to you for use.',
        ],
      ],
      [
        ['Kann ich später zu einem anderen Anbieter wechseln?', 'Can I switch to another provider later?'],
        [
          'Ja. Ihre Inhalte, Daten und Ihre Domain nehmen Sie mit; Produkte und Bestellungen aus einem Onlineshop können Sie **jederzeit exportieren**. Möchten Sie auch den Code übernehmen, nennen wir Ihnen vorab den Preis dafür.',
          'Yes. You take your content, data and domain with you; products and orders from an online shop can be **exported at any time**. If you also want to take over the code, we tell you the price up front.',
        ],
      ],
      [
        ['Ist meine Website datenschutzfreundlich?', 'Is my website privacy-friendly?'],
        [
          'Wir bauen **datensparsam**: ohne unnötige Tracker und mit Hosting in Deutschland. Onlineshops erhalten eine Statistik mit Umami, die keine Cookies setzt. Wo wir in Ihrem Auftrag personenbezogene Daten verarbeiten, etwa beim Hosting, schließen wir einen **Vertrag zur Auftragsverarbeitung** mit Ihnen.',
          'We build **with data protection in mind**: no unnecessary trackers and hosting in Germany. Online shops get Umami statistics, which set no cookies. Where we process personal data on your behalf, for example for hosting, we sign a **data processing agreement** with you.',
        ],
      ],
      [
        ['Brauche ich ein Cookie-Banner?', 'Do I need a cookie banner?'],
        [
          'Nur, wenn Ihre Website Dienste nutzt, die Cookies setzen oder Daten auf dem Gerät speichern, zum Beispiel Werbe-Pixel oder eingebettete Videos. Weil wir **ohne unnötige Tracker** bauen, ist oft keines nötig. Das besprechen wir vor dem Start.',
          'Only if your website uses services that set cookies or store data on the device, such as ad pixels or embedded videos. Because we build **without unnecessary trackers**, often none is needed. We discuss this before launch.',
        ],
      ],
      [
        ['Wer kümmert sich um Impressum, Datenschutzerklärung und AGB?', 'Who handles the legal notice, privacy policy and terms?'],
        [
          'Für die Rechtstexte sind Sie als Betreiber verantwortlich. Sie erhalten sie zum Beispiel von einer Kanzlei oder einem Rechtstexte-Service; **wir binden sie ein**. Eine Rechtsberatung können wir nicht leisten.',
          'As the operator, you are responsible for the legal texts. You get them from a law firm or a legal-text service, for example; **we add them to your site**. We cannot give legal advice.',
        ],
      ],
      [
        ['Was ist vertraglich geregelt?', 'What is agreed in writing?'],
        [
          'Grundlage sind unsere [AGB](/terms). Bei einem Paket gilt, was im Paket steht; bei individuellen Projekten stehen **Umfang, Preis und Zeitplan im Angebot**.',
          'Our [terms](/terms) are the basis. For a package, what the package lists applies; for custom projects, **scope, price and timeline are in the quote**.',
        ],
      ],
    ],
  },
]

/**
 * FAQ entries for another page, picked by their German question in the given order, so both pages
 * give the same answer. Throws on a question that is not in the FAQ.
 */
export function faqEntries(locale: Locale, germanQuestions: string[]): [string, string][] {
  const all = topics.flatMap((topic) => topic.questions)
  return germanQuestions.map((wanted) => {
    const entry = all.find(([[question]]) => question === wanted)
    if (!entry) throw new Error(`The FAQ has no question "${wanted}".`)
    const [question, answer] = entry
    return locale === 'de' ? [question[0], answer[0]] : [question[1], answer[1]]
  })
}

export function faqData(locale: Locale) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  const tr = ([de, en]: Pair) => t(de, en)
  return {
    eyebrow: 'FAQ',
    title: t('Häufige Fragen', 'Frequently asked questions'),
    subtitle: t(
      'Ehrliche Antworten zu Preisen, Ablauf, Technik, Daten und Recht. Ihre Frage ist nicht dabei? Schreiben Sie uns – wir antworten persönlich.',
      'Honest answers about prices, process, technology, data and legal matters. Your question isn’t here? Write to us – we answer personally.',
    ),
    actions: [
      action(t('Frage stellen', 'Ask a question'), page('contact')),
      action(t('Preise ansehen', 'View pricing'), page('pricing'), 'secondary'),
    ],
    seo: {
      title: t(
        'Häufige Fragen: Websites, Shops, KI & Preise | Rheino Köln',
        'FAQ: websites, online shops, AI and pricing | Rheino Cologne',
      ),
      description: t(
        'Ehrliche Antworten von Rheino aus Köln zu Preisen, Ablauf, Wartung, Hosting in Deutschland und Datenschutz – für Websites, Onlineshops und KI. Jetzt nachlesen.',
        'Honest answers from Rheino in Cologne on prices, process, maintenance, hosting in Germany and data protection for websites, online shops and AI. Read them now.',
      ),
    },
    sections: [
      ...topics.map((topic, index) =>
        fullWidth(
          {
            eyebrow: tr(topic.eyebrow),
            title: tr(topic.title),
            tone: index % 2 === 1 ? 'surface' : 'plain',
          },
          [faq(topic.questions.map(([question, answer]) => [tr(question), tr(answer)]))],
        ),
      ),
      fullWidth(
        {
          title: t('Ihre Frage war nicht dabei?', "Didn't find your question?"),
          subtitle: t(
            'Schreiben Sie uns ein paar Sätze. Wir antworten persönlich und ehrlich – auch wenn die Antwort „Das brauchen Sie nicht“ lautet.',
            'Send us a few sentences. We answer personally and honestly – even if the answer is "you don’t need this".',
          ),
          tone: 'strong',
        },
        [
          buttons([
            [t('Kontakt aufnehmen', 'Get in touch'), page('contact')],
            [t('So arbeiten wir', 'How we work'), page('how-it-works'), 'secondary'],
          ]),
        ],
      ),
    ],
  }
}

/** The first published FAQ page, so the upgrade script only replaces untouched pages. */
export function originalFaq(locale: Locale) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return {
    eyebrow: 'FAQ',
    title: t('Häufige Fragen', 'Frequently asked questions'),
    sections: [
      fullWidth({}, [
        faq([
          [
            t('Für wen arbeiten Sie?', 'Who do you work for?'),
            t(
              'Ausschließlich für Unternehmen: Selbstständige, kleine Firmen, Läden und Restaurants.',
              'For businesses only: freelancers, small companies, shops and restaurants.',
            ),
          ],
          [
            t('Wie lange dauert ein Projekt?', 'How long does a project take?'),
            t('Das hängt vom Umfang ab. Die Lieferzeit steht bei jedem Paket.', 'It depends on the scope. Each package states its delivery time.'),
          ],
          [
            t('Kann ich Inhalte selbst ändern?', 'Can I change the content myself?'),
            t('Ja. Websites erhalten ein einfaches Redaktionssystem.', 'Yes. Websites come with a simple content editor.'),
          ],
          [
            t('Wie bezahle ich?', 'How do I pay?'),
            t('Online bei der Bestellung oder nach Annahme eines Angebots.', 'Online when you order, or after accepting a quote.'),
          ],
        ]),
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
