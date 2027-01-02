/**
 * Products: software that is built once and is the same for every customer. German and English.
 *
 * Wording rules for the glasses try-on (they follow what it really does today): it shows how a frame
 * looks, never whether the size is right; no promised sales; "AI" is not a selling point; frames
 * that do not look good enough get no button; the page for shops without a website is not built yet.
 * Klarvik is our invented example shop and is always called that.
 */
import { buttons, cards, faq, fullWidth, page, processFlow, text, twoColumns } from './builders'

type Locale = 'de' | 'en'
const pick = (locale: Locale) => (de: string, en: string) => (locale === 'de' ? de : en)

export const TRY_ON_SLUG = 'brillen-anprobe'
export const TAXFUL_SLUG = 'taxful'

/** The phone screenshot: the real try-on in Klarvik's shop window, with a person made with AI. */
export const tryOnImage = {
  filename: 'rheino-product-glasses-try-on.webp',
  de: 'Die Anprobe auf dem Handy: Eine lächelnde Frau trägt eine blaue Brille, darunter stehen weitere Brillen zur Auswahl.',
  en: 'The try-on on a phone: a smiling woman wears blue glasses, with more frames to choose from below.',
}

/** No amounts here: they stand in the packages above the questions, always up to date. */
export const TRY_ON_PRICE_ANSWER = {
  de: 'Die Preise stehen oben bei den Paketen. Sie richten sich danach, **wie viele Brillen** Sie zeigen. Eine Einrichtungsgebühr gibt es nicht. Der erste Monat ist **kostenlos** und beginnt erst, wenn der Knopf bei Ihnen läuft. Danach können Sie **jeden Monat kündigen**.',
  en: 'You find the prices with the packages above. They depend on **how many frames** you show. There is no setup fee. The first month is **free** and only starts once the button works on your website. After that you can **cancel every month**.',
}

/** The packages of the try-on: net cents per month. */
const TRY_ON_PACKAGES = [
  { frames: ['30', '30'], price: 995, de: 'Für den Anfang mit Ihren beliebtesten Modellen.', en: 'To start with your most popular models.' },
  { frames: ['150', '150'], price: 2495, de: 'Für eine gute Auswahl aus Ihrem Laden.', en: 'For a good selection from your shop.' },
  { frames: ['500', '500'], price: 4995, de: 'Für das Sortiment eines Ladens.', en: 'For the range of one shop.' },
  { frames: ['1.000', '1,000'], price: 9900, de: 'Für große Läden und mehrere Filialen.', en: 'For large shops and several branches.' },
]

export function tryOnOrdering(locale: Locale) {
  const t = pick(locale)
  return {
    mode: 'order',
    trialMonths: 1,
    needsSetup: true,
    packages: TRY_ON_PACKAGES.map(({ frames, price, de, en }) => ({
      name: t(`Bis ${frames[0]} Brillen`, `Up to ${frames[1]} frames`),
      billing: 'monthly',
      price,
      description: t(de, en),
      includes: [
        { text: t('3D-Brillen aus Ihren Fotos', '3D frames made from your photos') },
        { text: t('Knopf „Live anprobieren“ für Ihre Website', '“Try on live” button for your website') },
      ],
      highlighted: false,
      active: true,
    })),
    contactNote: t('Mehr als 1.000 Brillen? Schreiben Sie uns.', 'More than 1,000 frames? Write to us.'),
    nextSteps: t(
      'Schicken Sie uns nach der Bestellung per E-Mail: je Brille ein Foto von vorn, die Maße aus dem Bügel und die Adresse Ihrer Website. Wir bauen die 3D-Brillen, sehen uns jede einzelne an und melden uns, sobald Ihr Knopf bereit ist.',
      'After ordering, please email us one photo from the front for each frame, the sizes printed inside the arm, and the address of your website. We build the 3D frames, look at every single one, and tell you when your button is ready.',
    ),
  }
}

function tryOnSections(locale: Locale) {
  const t = pick(locale)
  return [
    fullWidth(
      {
        eyebrow: t('So funktioniert es', 'How it works'),
        title: t('In vier Schritten zum Knopf auf Ihrer Website', 'Four steps to the button on your website'),
      },
      [
        processFlow([
          {
            title: t('Fotos schicken', 'Send photos'),
            text: t('Ein **Foto von vorn** und die Maße, die innen im Bügel stehen.', 'One **photo from the front** and the sizes printed inside the arm.'),
            icon: 'mail',
          },
          {
            title: t('3D-Brillen bauen', 'Build 3D frames'),
            text: t('Wir machen aus jedem Foto **eine 3D-Brille**.', 'We turn each photo into **a 3D frame**.'),
            icon: 'tools',
          },
          {
            title: t('Prüfen', 'Check'),
            text: t('**Ein Mensch sieht sich jede Brille an**, bevor Ihre Kunden sie sehen.', '**A person looks at every frame** before your customers do.'),
            icon: 'check',
          },
          {
            title: t('Code einfügen', 'Add the code'),
            text: t('**Zwei kurze Zeilen**, und der Knopf „Live anprobieren“ erscheint.', '**Two short lines**, and the “Try on live” button appears.'),
            icon: 'code',
          },
        ]),
      ],
    ),
    fullWidth(
      {
        eyebrow: t('Ihre Vorteile', 'Your advantages'),
        title: t('Ihre Brillen, Ihre Kunden', 'Your frames, your customers'),
        subtitle: t('Die Anprobe gehört zu Ihrer Website und führt zu Ihnen.', 'The try-on belongs to your website and leads to you.'),
        tone: 'surface',
        headingPosition: 'beside',
      },
      [
        cards(
          [
            [t('Ihr eigenes Sortiment', 'Your own range'), t('Zu sehen sind **nur Ihre Brillen**, keine fremden Modelle.', 'People see **only your frames**, nobody else’s.'), 'shop'],
            [t('Keine App nötig', 'No app needed'), t('Es läuft **direkt im Browser**, auf Handy und Computer.', 'It runs **right in the browser**, on phones and computers.'), 'mobile'],
            [t('Der Weg zum Termin', 'The way to an appointment'), t('Aus der Anprobe geht es mit der gewählten Brille **zu Ihrer Terminseite**.', 'From the try-on, people go **to your booking page** with the frame they chose.'), 'calendar'],
            [t('Das Kamerabild bleibt privat', 'The camera picture stays private'), t('Es **verlässt das Gerät nicht** und wird nicht gespeichert.', 'It **never leaves the device** and is not stored.'), 'lock'],
            [t('Ihre Website läuft weiter', 'Your website keeps running'), t('Ist unser Server einmal nicht erreichbar, **fehlt nur der Knopf**.', 'If our server cannot be reached, **only the button is missing**.'), 'shield'],
            [t('Deutsch und Englisch', 'German and English'), t('Die Sprache **folgt Ihrer Website**.', 'The language **follows your website**.'), 'language'],
          ],
          { style: 'open' },
        ),
      ],
    ),
    fullWidth(
      {
        eyebrow: t('Mit oder ohne Website', 'With or without a website'),
        title: t('Für beide Arten von Läden gedacht', 'Made for both kinds of shop'),
      },
      [
        cards(
          [
            [t('Sie haben eine Website', 'You have a website'), t('Auf jeder Produktseite steht der Knopf **„Live anprobieren“**. Ein Klick öffnet die Anprobe mit genau dieser Brille.', 'Every product page gets the **“Try on live”** button. One click opens the try-on with that very frame.'), 'website'],
            [t('Sie haben keine Website', 'You have no website'), t('Geplant ist eine **eigene Seite mit Ihren Brillen** und einem QR-Code für Schaufenster und Flyer.', 'We are planning **a page of your own with your frames**, and a QR code for your shop window and flyers.'), 'location', t('In Vorbereitung', 'In preparation')],
          ],
          { style: 'open' },
        ),
      ],
    ),
    twoColumns(
      {
        eyebrow: t('Ehrlich gesagt', 'To be honest'),
        title: t('Was die Anprobe kann und was nicht', 'What the try-on can and cannot do'),
        tone: 'accent',
      },
      [
        text(
          t(
            `### Das kann sie

- Zeigen, wie **Form und Farbe** im eigenen Gesicht wirken
- Mit einem Tipp **zur nächsten Brille** wechseln
- Neugierig machen, **bevor** jemand in den Laden kommt`,
            `### What it can do

- Show how **shape and colour** look on your own face
- Switch **to the next frame** with one tap
- Make people curious **before** they visit your shop`,
          ),
        ),
      ],
      [
        text(
          t(
            `### Das kann sie nicht

- Sagen, ob **die Größe passt**: Das messen weiterhin Sie im Laden
- Haare zeigen, die **über die Bügel** fallen
- Jede Fassung zeigen: Durchsichtiges Material gelingt nicht immer. Was nicht gut aussieht, bekommt keinen Knopf`,
            `### What it cannot do

- Tell whether **the size is right**: you still measure that in your shop
- Show hair that falls **over the arms**
- Show every frame: clear material does not always work. Frames that do not look good get no button`,
          ),
        ),
      ],
    ),
    fullWidth({ eyebrow: 'FAQ', title: t('Häufige Fragen', 'Frequently asked questions') }, [
      faq([
        [
          t('Läuft der Knopf auf meiner Website?', 'Does the button work on my website?'),
          t(
            'Er ist für jede Website gebaut, auf der Sie **eigenen Code einfügen** dürfen. Im Einsatz ist er bisher auf unserer Demo, deshalb probieren wir ihn vor dem Start auf Ihrer Website aus. Sperrt Ihr Baukasten fremden Code, geht es auch mit einem einfachen Link.',
            'It is built for any website that lets you **add your own code**. So far it runs on our demo, so we try it on your website before you start. If your website builder blocks outside code, a simple link works too.',
          ),
        ],
        [
          t('Welche Fotos brauchen Sie?', 'What photos do you need?'),
          t(
            'Ein Foto je Brille, **gerade von vorn**, hell und auf weißem Grund. Dazu Glasbreite, Steg und Bügellänge, die meist innen im Bügel stehen. Wichtig ist, dass Sie die Fotos **verwenden dürfen**, zum Beispiel mit Erlaubnis der Marke.',
            'One photo per frame, **straight from the front**, bright and on a white background. Plus lens width, bridge and arm length, which are usually printed inside the arm. You need to have **the right to use** the photos, for example with the brand’s permission.',
          ),
        ],
        [
          t('Was passiert mit dem Kamerabild?', 'What happens to the camera picture?'),
          t(
            'Es bleibt **auf dem Gerät** Ihrer Kunden. Wir übertragen und speichern es nicht und setzen keine Cookies. Wie bei jedem Server ist beim Laden die IP-Adresse sichtbar. Das gehört in Ihre Datenschutzerklärung.',
            'It stays **on your customer’s device**. We do not send or store it, and we set no cookies. As with any server, the IP address is visible when the page loads. Your privacy policy has to mention that.',
          ),
        ],
        [
          t('Zeigt die Anprobe die richtige Größe?', 'Does the try-on show the right size?'),
          t(
            'Nein. Die Brille wird **passend zum Gesicht gezeichnet**. So sieht man, ob sie gefällt. Ob sie passt, klären Sie mit Ihren Kunden im Laden.',
            'No. The frame is **drawn to suit the face**, so people see whether they like it. Whether it fits is something you find out together in your shop.',
          ),
        ],
        [
          t('Was kostet es?', 'What does it cost?'),
          t(
            TRY_ON_PRICE_ANSWER.de,
            TRY_ON_PRICE_ANSWER.en,
          ),
        ],
        [
          t('Ist Klarvik ein echter Laden?', 'Is Klarvik a real shop?'),
          t(
            'Nein. Klarvik ist ein **erfundener Optiker**, den wir als Beispiel gebaut haben. Die Anprobe dort ist echt: Öffnen Sie die Kamera und probieren Sie es aus.',
            'No. Klarvik is an **invented optician** that we built as an example. The try-on there is real: open the camera and give it a go.',
          ),
        ],
      ]),
    ]),
  ]
}

const tryOn = (locale: Locale, image?: number) => {
  const t = pick(locale)
  return {
    slug: TRY_ON_SLUG,
    state: 'available',
    sortOrder: 10,
    title: t('Brillen-Anprobe', 'Glasses try-on'),
    audience: t('Für Optiker', 'For opticians'),
    headline: t('Ihre Kunden probieren Ihre Brillen zu Hause an.', 'Your customers try on your glasses at home.'),
    summary: t(
      'Live mit der Handykamera, direkt auf Ihrer Website. Gefällt eine Brille, geht es mit einem Tipp zum Termin in Ihrem Laden.',
      'Live with their phone camera, right on your website. When they like a pair, one tap takes them to an appointment in your shop.',
    ),
    demoUrl: t('https://klarvik-optik.vercel.app/brillen/atlantic', 'https://klarvik-optik.vercel.app/en/glasses/atlantic'),
    demoNote: t('Die Demo läuft bei Klarvik, unserem erfundenen Beispielladen.', 'The demo runs at Klarvik, our invented example shop.'),
    ...(image ? { image } : {}),
    imageNote: t('Echtes Bildschirmfoto. Die Person ist mit KI erstellt.', 'Real screenshot. The person was made with AI.'),
    sections: tryOnSections(locale),
    ordering: tryOnOrdering(locale),
    seo: {
      title: t('Brillen online anprobieren: für Optiker | Rheino', 'Virtual Glasses Try-On for Opticians | Rheino'),
      description: t(
        'Ein Knopf auf Ihrer Website, und Ihre Kunden probieren Ihre Brillen live mit der Kamera an. Das Kamerabild bleibt auf dem Gerät.',
        'One button on your website, and your customers try on your glasses live with their camera. The camera picture stays on their device.',
      ),
    },
  }
}

const taxful = (locale: Locale) => {
  const t = pick(locale)
  return {
    slug: TAXFUL_SLUG,
    state: 'preparing',
    sortOrder: 20,
    title: 'Taxful',
    audience: t('Für Unternehmen', 'For businesses'),
    summary: t(
      'Macht aus Rechnungen als PDF, Word-Datei oder Bild eine XRechnung oder ZUGFeRD-Datei. Unsichere Angaben bleiben markiert, bis ein Mensch sie geprüft hat.',
      'Turns invoices in PDF, Word or image form into an XRechnung or ZUGFeRD file. Uncertain details stay marked until a person has checked them.',
    ),
  }
}

/** All starter products of one language. `image` is the media id of `tryOnImage`. */
export const productSeeds = (locale: Locale, image?: number) => [tryOn(locale, image), taxful(locale)]

/** The products overview page. The products themselves are listed between heading and sections. */
export function productsOverviewData(locale: Locale) {
  const t = pick(locale)
  return {
    eyebrow: t('Produkte', 'Products'),
    title: t('Fertige Software statt Einzelanfertigung', 'Ready-made software instead of a custom build'),
    subtitle: t(
      'Unsere Leistungen entstehen für einen einzelnen Kunden. Unsere Produkte bauen wir einmal für viele: Sie sehen vorher, was Sie bekommen.',
      'We make our services for one customer at a time. Our products we build once for many, so you see what you get before you decide.',
    ),
    sections: [
      fullWidth(
        {
          title: t('Nichts Passendes dabei?', 'Nothing that fits?'),
          subtitle: t('Dann bauen wir es für Sie. Sehen Sie sich unsere Leistungen an oder schreiben Sie uns.', 'Then we build it for you. Take a look at our services or write to us.'),
          tone: 'surface',
        },
        [
          buttons([
            [t('Leistungen ansehen', 'View services'), page('services-overview')],
            [t('Kontakt aufnehmen', 'Get in touch'), page('contact'), 'secondary'],
          ]),
        ],
      ),
    ],
    seo: {
      description: t(
        'Fertige Software von Rheino: die Brillen-Anprobe für Optiker und weitere Produkte für kleine Unternehmen.',
        'Ready-made software from Rheino: the glasses try-on for opticians and more products for small businesses.',
      ),
    },
  }
}
