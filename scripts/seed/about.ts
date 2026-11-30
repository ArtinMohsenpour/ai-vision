/**
 * The About page, German and English side by side. Everything here is what the team told us about
 * itself; no names, numbers, client names or years are invented. Add real facts (team, photos,
 * former employers) in the admin once they may be published.
 */
import { action, buttons, cards, fullWidth, page, text, twoColumns } from './builders'

type Locale = 'de' | 'en'

export function aboutData(locale: Locale) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return {
    eyebrow: t('Über uns', 'About us'),
    title: t('Ein Kölner Team mit einem gemeinsamen Traum', 'A Cologne team with a shared dream'),
    subtitle: t(
      'Rheino ist ein Team erfahrener Leute aus Köln und Umgebung. Wir haben uns zusammengetan, um Selbstständigen, Läden, Gastronomie und kleinen Unternehmen aus unserer Region beim Wachsen zu helfen – mit guter Software, Websites und KI. Ehrlich, verständlich und zu festen Preisen.',
      'Rheino is a team of experienced people from Cologne and the surrounding area. We came together to help freelancers, shops, restaurants and small businesses in our region grow – with good software, websites and AI. Honest, clear and at fixed prices.',
    ),
    actions: [
      action(t('Leistungen ansehen', 'View services'), page('services-overview')),
      action(t('Kontakt', 'Contact'), page('contact'), 'secondary'),
    ],
    seo: {
      title: t(
        'Über uns – ein Kölner Team für Software, Websites & KI | Rheino',
        'About us – a Cologne team for software, websites & AI | Rheino',
      ),
      description: t(
        'Rheino ist ein Team erfahrener Leute aus Köln. Wir helfen kleinen Unternehmen mit Software, Websites und KI – ehrlich, verständlich und zu festen Preisen.',
        'Rheino is a team of experienced people from Cologne. We help small businesses with software, websites and AI – honest, clear and at fixed prices.',
      ),
    },
    sections: [
      fullWidth({}, [
        {
          type: 'facts',
          facts: [
            { value: t('Köln', 'Cologne'), label: t('Unser Zuhause – gern treffen wir uns persönlich', 'Our home – happy to meet you in person') },
            { value: t('Festpreise', 'Fixed prices'), label: t('Für jedes Paket, bevor wir anfangen', 'For every package, before we start') },
            { value: t('0 €', '€0'), label: t('Versteckte Kosten – alle Preise stehen online', 'Hidden costs – every price is online') },
            { value: t('Deutschland', 'Germany'), label: t('Serverstandort der Websites und Shops, die wir betreiben', 'Server location of the websites and shops we run') },
          ],
        },
      ]),
      twoColumns(
        {
          eyebrow: t('Unsere Geschichte', 'Our story'),
          title: t('Wie Rheino entstanden ist', 'How Rheino began'),
          subtitle: t(
            'Ein paar Leute, viel Erfahrung und ein gemeinsamer Plan.',
            'A few people, a lot of experience and a shared plan.',
          ),
        },
        [
          text(
            t(
              `Rheino ist aus einem Traum entstanden: Wir wollten mit dem, was wir am besten können, **den Menschen und Unternehmen in unserer Region helfen**. Also haben sich talentierte Leute aus Köln und Umgebung zusammengetan und ein eigenes Studio gegründet.

Wir kommen aus **unterschiedlichen Bereichen** – von der Softwareentwicklung über Websites und Gestaltung bis zu KI und Suchmaschinen. Bevor wir zu Rheino kamen, haben wir **mit und für große Unternehmen** gearbeitet. Dort haben wir gelernt, wie man Software baut, die zuverlässig läuft, sicher ist und Menschen wirklich weiterhilft.

Dieses Wissen bringen wir jetzt zu den Unternehmen, die sonst selten davon profitieren: **zu Selbstständigen, Läden, Gastronomie und Handwerk** – ohne Konzernpreise und ohne lange Abstimmungsrunden.`,
              `Rheino grew out of a dream: we wanted to use what we do best to **help the people and businesses in our region**. So a group of talented people from Cologne and the surrounding area came together and started their own studio.

We come from **different fields** – from software development and websites to design, AI and search. Before joining Rheino, we worked **with and for large companies**. That is where we learned how to build software that runs reliably, stays secure and genuinely helps people.

Now we bring that know-how to the businesses that rarely get it: **freelancers, shops, restaurants and trades** – without big-company prices and without endless meetings.`,
            ),
          ),
        ],
        [
          text(
            t(
              `### Was wir mitbringen

- Erfahrung aus Projekten mit großen Unternehmen
- Wissen aus verschiedenen Bereichen in einem Team
- Moderne Technik, sauber und sicher umgesetzt
- Ein Gespür dafür, was kleine Unternehmen wirklich brauchen

### Was wir weglassen

- Konzernpreise und lange Abstimmungsrunden
- Fachchinesisch und Kleingedrucktes
- Lösungen, die größer sind als Ihr Bedarf`,
              `### What we bring

- Experience from projects with large companies
- Know-how from different fields in one team
- Modern technology, built cleanly and securely
- A feel for what small businesses really need

### What we leave out

- Big-company prices and endless meetings
- Jargon and small print
- Solutions bigger than you need`,
            ),
          ),
        ],
      ),
      fullWidth(
        {
          eyebrow: t('Unser Antrieb', 'What drives us'),
          title: t('Gute Technik für die Unternehmen um die Ecke', 'Good technology for the businesses around the corner'),
          subtitle: t(
            'Große Firmen haben eigene IT-Abteilungen. Der Laden, das Café oder der Handwerksbetrieb um die Ecke meist nicht. Genau für sie sind wir da.',
            "Large companies have their own IT departments. The shop, café or trade business around the corner usually doesn't. That is who we are here for.",
          ),
          tone: 'surface',
          headingPosition: 'beside',
        },
        [
          cards([
            [
              t('In der Region verwurzelt', 'Rooted in the region'),
              t(
                'Wir sind in Köln zu Hause und kennen die Unternehmen unserer Region. Wenn es passt, **treffen wir uns gern persönlich**.',
                'Cologne is our home and we know the businesses in our region. If it suits you, **we are happy to meet in person**.',
              ),
              'location',
              t('Köln und Umgebung', 'Cologne and the region'),
            ],
            [
              t('Wachstum, das man spürt', 'Growth you can feel'),
              t(
                'Wir messen unsere Arbeit daran, ob Sie **mehr Anfragen, mehr Verkäufe oder mehr Zeit** haben – nicht an schönen Präsentationen.',
                'We measure our work by whether you get **more enquiries, more sales or more time** – not by pretty presentations.',
              ),
              'launch',
              t('Ergebnisse zählen', 'Results count'),
            ],
            [
              t('Groß gedacht, passend gebaut', 'Big-company know-how, the right size'),
              t(
                'Wir nutzen das Wissen aus großen Projekten und bauen damit Lösungen, die **genau so groß sind, wie Ihr Unternehmen sie braucht**.',
                'We use what we learned on large projects to build solutions that are **exactly as big as your business needs**.',
              ),
              'sparkles',
              t('Klein starten, später wachsen', 'Start small, grow later'),
            ],
          ]),
        ],
      ),
      fullWidth(
        {
          eyebrow: t('Unsere Werte', 'Our values'),
          title: t('Wofür wir stehen', 'What we stand for'),
          subtitle: t('Vier Versprechen, an denen Sie uns messen können.', 'Four promises you can hold us to.'),
        },
        [
          cards([
            [
              t('Ehrlich', 'Honest'),
              t(
                'Wir sagen Ihnen auch, wenn sich etwas nicht lohnt oder ein kleineres Paket reicht. **Lieber ein ehrliches Nein** als ein Projekt, das Ihnen nichts bringt.',
                "We tell you when something isn't worth it or when a smaller package will do. **Better an honest no** than a project that doesn't help you.",
              ),
              'shield',
              t('Auch wenn es Nein heißt', 'Even when the answer is no'),
            ],
            [
              t('Verständlich', 'Clear'),
              t(
                'Wir erklären in **klarer Sprache**, was wir tun und warum. Fachbegriffe übersetzen wir – und Sie dürfen jederzeit nachfragen.',
                'We explain in **plain language** what we do and why. We translate the jargon – and you can always ask.',
              ),
              'chatbot',
              t('Ohne Fachchinesisch', 'No jargon'),
            ],
            [
              t('Verlässlich', 'Reliable'),
              t(
                '**Feste Preise, klare Absprachen** und eine Lieferzeit, die wir vorher nennen. Was wir zusagen, halten wir – und wenn etwas hakt, erfahren Sie es zuerst von uns.',
                '**Fixed prices, clear agreements** and a delivery time we state up front. We keep our word – and if something goes wrong, you hear it from us first.',
              ),
              'clock',
              t('Klar vereinbart', 'Clearly agreed'),
            ],
            [
              t('Nichts versteckt', 'Nothing hidden'),
              t(
                '**Alle Preise stehen öffentlich** auf unserer Website: Pakete, Extras, Wartung und Stundensätze. Keine Provision, keine versteckten Gebühren, kein Kleingedrucktes.',
                '**All our prices are public** on our website: packages, extras, maintenance and hourly rates. No commission, no hidden fees, no small print.',
              ),
              'tag',
              t('Preise öffentlich', 'Public prices'),
            ],
          ]),
        ],
      ),
      twoColumns(
        {
          eyebrow: t('Nichts versteckt', 'Nothing hidden'),
          title: t('So sieht Transparenz bei uns aus', 'What transparency means for us'),
          subtitle: t(
            'Keine leeren Worte: Das können Sie bei jedem Projekt von uns erwarten.',
            'Not just words: this is what you can expect from us on every project.',
          ),
          tone: 'surface',
        },
        [
          text(
            t(
              `### Bevor wir anfangen

- Sie sehen Preis und Lieferzeit, **bevor Sie bestellen**
- Bei individuellen Projekten erhalten Sie **Umfang und Festpreis schriftlich**
- Wir nennen Ihnen vorab alle **laufenden Kosten**, auch die von anderen Anbietern
- Zusätzliche Kosten entstehen **nur mit Ihrer Zustimmung**`,
              `### Before we start

- You see the price and delivery time **before you order**
- For custom projects, you get **the scope and a fixed price in writing**
- We tell you all **running costs** up front, including those of other providers
- Extra costs only arise **with your approval**`,
            ),
          ),
        ],
        [
          text(
            t(
              `### Während und nach dem Projekt

- Sie sehen **Zwischenstände** und geben Feedback, bevor etwas live geht
- Ihre Inhalte, Ihre Daten und Ihre Domain **gehören Ihnen**
- Wir setzen **keine unnötigen Tracker** ein
- Wartung ist **freiwillig** – Sie entscheiden, ob Sie sie brauchen`,
              `### During and after the project

- You see **progress** and give feedback before anything goes live
- Your content, your data and your domain **belong to you**
- We use **no unnecessary trackers**
- Maintenance is **optional** – you decide whether you need it`,
            ),
          ),
        ],
      ),
      fullWidth(
        {
          eyebrow: t('Für wen', 'Who we work with'),
          title: t('Mit wem wir arbeiten', 'Who we work with'),
          subtitle: t(
            'Wir arbeiten ausschließlich für Unternehmen – vom Ein-Personen-Betrieb bis zum kleinen Team.',
            'We work for businesses only – from one-person businesses to small teams.',
          ),
        },
        [
          cards([
            [
              t('Selbstständige und Freiberufler', 'Freelancers and the self-employed'),
              t('Ein professioneller Auftritt und weniger Büroarbeit am Abend.', 'A professional presence and less admin in the evening.'),
              'briefcase',
            ],
            [
              t('Läden und Onlineshops', 'Shops and online stores'),
              t('Gefunden werden vor Ort und online verkaufen – rund um die Uhr.', 'Get found locally and sell online – around the clock.'),
              'shop',
            ],
            [
              t('Cafés und Restaurants', 'Cafés and restaurants'),
              t('Speisekarte, Reservierungen und Gutscheine – ohne ständiges Telefonklingeln.', 'Menus, bookings and gift cards – without the phone ringing all day.'),
              'restaurant',
            ],
            [
              t('Handwerk und Dienstleister', 'Trades and service businesses'),
              t('Anfragen, Termine und Aufträge an einem Ort statt auf Zetteln.', 'Enquiries, appointments and jobs in one place instead of on paper.'),
              'tools',
            ],
          ]),
          buttons([[t('Alle Leistungen ansehen', 'View all services'), page('services-overview'), 'secondary']]),
        ],
      ),
      fullWidth(
        {
          title: t('Lernen wir uns kennen', "Let's get to know each other"),
          subtitle: t(
            'Erzählen Sie uns von Ihrem Unternehmen und Ihrem Vorhaben. Wir melden uns mit einer ehrlichen Einschätzung – auch wenn sie „Das brauchen Sie nicht“ lautet.',
            'Tell us about your business and what you have in mind. We will get back to you with an honest assessment – even if it is "you don’t need this".',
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

/** The first published About page, so the upgrade script only replaces untouched pages. */
export function originalAbout(locale: Locale) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return {
    eyebrow: t('Über uns', 'About us'),
    title: t('Ein kleines Studio für Software und KI', 'A small studio for software and AI'),
    subtitle: t(
      'Wir sind in Köln zu Hause und arbeiten für Selbstständige und kleine Unternehmen.',
      'We are based in Cologne and work with freelancers and small businesses.',
    ),
    sections: [
      twoColumns(
        { title: t('Wofür wir stehen', 'What we stand for') },
        [
          text(
            t(
              'Gute Software muss nicht kompliziert oder teuer sein. Wir bauen Lösungen, die genau so groß sind, wie Ihr Unternehmen sie braucht – und erklären verständlich, was wir tun.',
              "Good software doesn't have to be complicated or expensive. We build solutions that are exactly as big as your business needs, and we explain what we do in plain words.",
            ),
          ),
        ],
        [
          cards([
            [t('Ehrlich', 'Honest'), t('Wir sagen auch, wenn sich etwas nicht lohnt.', "We tell you when something isn't worth it.")],
            [t('Verständlich', 'Clear'), t('Keine Fachbegriffe ohne Erklärung.', 'No jargon without an explanation.')],
            [t('Verlässlich', 'Reliable'), t('Feste Preise und klare Absprachen.', 'Fixed prices and clear agreements.')],
          ]),
        ],
      ),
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
