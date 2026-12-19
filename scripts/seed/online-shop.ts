/**
 * The "Online shops" service page, German and English side by side: page sections, package,
 * questions, extras and SEO texts. It replaced "Web3 on request" (see scripts/seed-online-shop.ts).
 *
 * Prices are temporary starting values, kept in PRICES so they are easy to change. After
 * publishing they live in the admin (Service pages → Online shops → Ordering), so later changes
 * belong there. Running prose avoids repeating these prices; the live package shows them.
 */
import { openLayouts } from '../../src/lib/website/open-layouts'
import {
  buttons,
  cards,
  comparison,
  faq,
  fullWidth,
  offer,
  page,
  service,
  text,
  twoColumns,
  whoWeHelp,
} from './builders'
import { catalogExtras } from './service-extras'

type Locale = 'de' | 'en'
type Pair = [de: string, en: string]

export const ONLINE_SHOP_SLUG = 'online-shop'

/** Net prices in cents; working days. */
const PRICES = {
  base: 149_000,
  baseDays: 10,
  depositPercent: 30,
  maintenance: 9_000,
  maintenancePlus: 29_000,
  maintenancePlusHours: 3,
  customDesign: 120_000,
  productEntry: 29_000,
  productImport: 59_000,
  hostingMonth: 2_900,
  hostingYear: 29_000,
}

export const onlineShopSeed = {
  slug: ONLINE_SHOP_SLUG,
  // Right after Websites (30), so the shop sits next to it in cards, menus and the home map.
  sortOrder: 35,
  de: {
    title: 'Onlineshops',
    summary:
      'Ihr eigener Onlineshop zum Festpreis: fürs Handy gebaut, schnell und bei Google gut auffindbar – mit sicherer Kasse, Umami-Statistik ohne Cookies und ohne monatliche Plattformgebühr.',
    points: ['Eigener Shop ohne Plattformgebühr', 'Sichere Kasse über Stripe', 'SEO und Statistik ohne Cookies'],
  },
  en: {
    title: 'Online shops',
    summary:
      'Your own online shop at a fixed price: built for phones, fast and easy for Google to find – with a secure checkout, cookie-free Umami statistics and no monthly platform fee.',
    points: ['Your own shop, no platform fee', 'Secure Stripe checkout', 'SEO and cookie-free statistics'],
  },
} as const

const keyPoints: Pair[] = [
  ['**Eigener Shop** ohne Plattformgebühr und **ohne Provision** an uns', '**Your own shop** with no platform fee and **no commission** for us'],
  ['Bezahlen mit **PayPal, Klarna, Karte, Apple Pay und Google Pay**', 'Payment by **PayPal, Klarna, card, Apple Pay and Google Pay**'],
  ['**SEO für Produkte** und Google Shopping von Anfang an', '**Product SEO** and Google Shopping from day one'],
  ['**Umami-Dashboard** ohne Cookies inklusive', '**Cookie-free Umami dashboard** included'],
]

const seo: Record<Locale, { title: string; description: string }> = {
  de: {
    title: 'Onlineshop erstellen lassen in Köln – zum Festpreis | Rheino',
    description:
      'Onlineshop zum Festpreis für kleine Unternehmen: mobil, schnell, mit PayPal & Klarna, SEO für Google Shopping und Statistik ohne Cookies. Keine Provision.',
  },
  en: {
    title: 'Online Shop Development in Cologne – Fixed Price | Rheino',
    description:
      'Your own online shop at a fixed price: fast, mobile, with PayPal, Klarna and cards, SEO for Google Shopping and cookie-free stats. No platform fee, no commission.',
  },
}

type Answer = { label: Pair; description: Pair; price?: number; days?: number; recurring?: number; interval?: 'month' | 'year' }
type Question = { question: Pair; help: Pair; answers: Answer[]; isHosting?: boolean }

const questions: Question[] = [
  {
    question: ['Design', 'Design'],
    help: ['Wie soll Ihr Shop aussehen?', 'How should your shop look?'],
    answers: [
      {
        label: ['Einfaches Design', 'Simple design'],
        description: [
          'Unser bewährtes Shop-Design mit Ihrem Logo, Ihren Farben und Ihren Fotos.',
          'Our proven shop design with your logo, colours and photos.',
        ],
      },
      {
        label: ['Individuelles Design', 'Custom design'],
        description: [
          'Für Ihre Marke gestaltet: Startseite, Kategorie- und Produktseite stimmen wir vor dem Bau mit Ihnen ab.',
          'Designed for your brand: we agree the home, category and product pages with you before we build.',
        ],
        price: PRICES.customDesign,
        days: 7,
      },
    ],
  },
  {
    question: ['Produkte anlegen', 'Adding products'],
    help: ['Wer bringt Ihre Produkte in den Shop?', 'Who puts your products into the shop?'],
    answers: [
      {
        label: ['Das mache ich selbst', "I'll do it myself"],
        description: [
          'Sie legen Ihre Produkte im Verwaltungsbereich an. Wir zeigen Ihnen in der Einweisung, wie es geht.',
          'You add your products in the admin area. We show you how in the walkthrough.',
        ],
      },
      {
        label: ['Bis zu 50 Produkte für mich anlegen', 'Add up to 50 products for me'],
        description: [
          'Sie schicken uns eine Tabelle mit Texten, Preisen und Fotos. Wir legen alles mit Varianten und Kategorien an.',
          'You send us a spreadsheet with texts, prices and photos. We add everything with variants and categories.',
        ],
        price: PRICES.productEntry,
        days: 2,
      },
      {
        label: ['Import aus Tabelle oder bisherigem Shop', 'Import from a spreadsheet or old shop'],
        description: [
          'Bis zu 1.000 Produkte, z. B. aus Shopify, WooCommerce oder Excel. Alte Adressen leiten wir weiter, damit Google-Platzierungen bleiben.',
          'Up to 1,000 products, e.g. from Shopify, WooCommerce or Excel. We redirect old addresses so your Google rankings stay.',
        ],
        price: PRICES.productImport,
        days: 3,
      },
    ],
  },
  {
    question: ['Domain und Hosting', 'Domain and hosting'],
    isHosting: true,
    help: [
      'Die Einrichtung ist kostenlos, die Domain im ersten Jahr auch.',
      'Set-up is free, and so is the domain in the first year.',
    ],
    answers: [
      {
        label: ['Darum kümmere ich mich selbst', "I'll take care of it"],
        description: [
          'Sie stellen einen Server mit Node.js und PostgreSQL bereit. Wir veröffentlichen den Shop dort.',
          'You provide a server with Node.js and PostgreSQL. We publish the shop there.',
        ],
      },
      {
        label: ['Für mich einrichten, Hosting monatlich zahlen', 'Set it up for me, pay hosting monthly'],
        description: [
          'Server in Deutschland, SSL, tägliche Backups und Überwachung. Ab dem zweiten Jahr ist die Domain im Preis enthalten.',
          'A server in Germany, SSL, daily backups and monitoring. From year two the domain is included in the price.',
        ],
        recurring: PRICES.hostingMonth,
        interval: 'month',
      },
      {
        label: ['Für mich einrichten, Hosting jährlich zahlen', 'Set it up for me, pay hosting yearly'],
        description: ['Wie monatlich, aber zwei Monate günstiger.', 'Same as monthly, two months cheaper.'],
        recurring: PRICES.hostingYear,
        interval: 'year',
      },
    ],
  },
]

type ExtraIcon = 'cms' | 'portal' | 'chatbot' | 'payment' | 'seo' | 'language' | 'design' | 'analytics' | 'automation' | 'generic'
type Extra = {
  title: Pair
  summary: Pair
  description: Pair
  includes: Pair[]
  icon: ExtraIcon
  price: number
  days: number
  maintenance?: number
}

const extras: Extra[] = [
  {
    title: ['Zweite Sprache', 'Second language'],
    summary: [
      'Ihr Shop auf Deutsch und Englisch – mit eigenen Adressen für Google in jeder Sprache.',
      'Your shop in German and English – with its own addresses for Google in each language.',
    ],
    description: [
      'Wir richten Ihren Shop zweisprachig ein: Navigation, Kasse, E-Mails und Pflichtseiten in beiden Sprachen. Jede Sprache bekommt eigene Adressen und hreflang-Angaben, damit Google die passende Version zeigt. Ihre Produkttexte übersetzen Sie selbst, oder wir erstellen Ihnen ein Angebot.',
      'We set up your shop in two languages: navigation, checkout, emails and required pages in both. Each language gets its own addresses and hreflang tags, so Google shows the right version. You translate your product texts yourself, or we send you a quote.',
    ],
    includes: [
      ['Shop, Kasse und E-Mails in beiden Sprachen', 'Shop, checkout and emails in both languages'],
      ['Eigene Adressen und hreflang für Google', 'Separate addresses and hreflang for Google'],
      ['Sprachumschalter auf jeder Seite', 'Language switcher on every page'],
    ],
    icon: 'language',
    price: 69_000,
    days: 4,
    maintenance: 1_000,
  },
  {
    title: ['Versand per Klick (DHL oder Sendcloud)', 'One-click shipping (DHL or Sendcloud)'],
    summary: [
      'Versandetiketten direkt aus der Bestellung – die Sendungsnummer geht automatisch an Ihre Kundschaft.',
      'Shipping labels straight from the order – the tracking number goes to your customer automatically.',
    ],
    description: [
      'Wir binden Ihr Geschäftskonto bei DHL oder Sendcloud an. Aus jeder Bestellung erstellen Sie mit einem Klick das Versandetikett, und die Sendungsnummer landet automatisch in der Versandmail. Auf Wunsch gibt es Retourenetiketten für Rücksendungen dazu.',
      'We connect your DHL or Sendcloud business account. You create the shipping label for any order with one click, and the tracking number goes into the shipping email automatically. Return labels are available on request.',
    ],
    includes: [
      ['Versandetiketten per Klick', 'Shipping labels in one click'],
      ['Sendungsnummer automatisch in der Versandmail', 'Tracking number added to the shipping email'],
      ['Retourenetiketten auf Wunsch', 'Return labels on request'],
    ],
    icon: 'generic',
    price: 49_000,
    days: 3,
    maintenance: 1_000,
  },
  {
    title: ['Abholung im Laden und lokale Lieferung', 'Store pickup and local delivery'],
    summary: [
      'Kundschaft aus der Nähe holt im Laden ab oder bekommt die Ware gebracht – Liefergebiet nach Postleitzahl.',
      'Nearby customers pick up in store or get a local delivery – delivery area by postcode.',
    ],
    description: [
      'Ideal für Läden, Cafés und Hofläden: An der Kasse wählt Ihre Kundschaft „Abholung im Laden“ oder die Lieferung in Ihrem Liefergebiet. Gebiet und Liefergebühr legen Sie nach Postleitzahl fest, Ihre Hinweise zur Abholung stehen in der Bestellbestätigung.',
      'Ideal for shops, cafés and farm shops: at checkout, customers choose "pick up in store" or delivery within your area. You set the area and fee by postcode, and your pickup notes appear in the order confirmation.',
    ],
    includes: [
      ['Abholung im Laden ohne Versandkosten', 'Store pickup with no shipping cost'],
      ['Lieferung in Ihrem Gebiet nach Postleitzahl', 'Delivery within your area by postcode'],
      ['Hinweise zur Abholung in der Bestellmail', 'Pickup notes in the order email'],
    ],
    icon: 'generic',
    price: 29_000,
    days: 2,
  },
  {
    title: ['Rabattcodes und Sale-Preise', 'Discount codes and sale prices'],
    summary: [
      'Rabattcodes für Newsletter, Instagram oder Stammkunden – mit Laufzeit und Mindestbestellwert.',
      'Discount codes for your newsletter, Instagram or regulars – with dates and a minimum order value.',
    ],
    description: [
      'Sie legen Rabattcodes selbst an: in Prozent oder als fester Betrag, mit Laufzeit, Mindestbestellwert oder begrenzter Anzahl. Für Streichpreise merkt sich Ihr Shop den niedrigsten Preis der letzten 30 Tage und zeigt ihn an, wie es die Preisangabenverordnung verlangt.',
      'You create discount codes yourself: as a percentage or a fixed amount, with dates, a minimum order value or a usage limit. For sale prices, your shop keeps the lowest price of the last 30 days and shows it, as German price law requires.',
    ],
    includes: [
      ['Rabattcodes selbst anlegen', 'Create discount codes yourself'],
      ['Laufzeit, Mindestbestellwert und Limit', 'Dates, minimum order value and limits'],
      ['Streichpreise mit 30-Tage-Tiefstpreis', 'Sale prices with the 30-day lowest price'],
    ],
    icon: 'payment',
    price: 19_000,
    days: 1,
  },
  {
    title: ['Geschenkgutscheine', 'Gift cards'],
    summary: [
      'Gutscheine mit Guthaben verkaufen, die Ihre Kundschaft im Shop einlöst – ideal als Geschenk.',
      'Sell gift cards with a balance that customers redeem in your shop – the perfect present.',
    ],
    description: [
      'Ihre Kundschaft kauft Gutscheine über einen frei wählbaren Betrag und erhält sie als PDF per E-Mail. Das Guthaben wird an der Kasse eingelöst, ein Restguthaben bleibt erhalten. Im Verwaltungsbereich sehen Sie jederzeit, welche Gutscheine noch offen sind.',
      'Customers buy gift cards for any amount and receive them as a PDF by email. The balance is redeemed at checkout and any remainder is kept. In the admin area you always see which gift cards are still open.',
    ],
    includes: [
      ['Gutscheine mit Wunschbetrag als PDF', 'Gift cards for any amount, as a PDF'],
      ['Einlösen mit Restguthaben', 'Redeem with remaining balance kept'],
      ['Übersicht aller offenen Gutscheine', 'Overview of all open gift cards'],
    ],
    icon: 'payment',
    price: 59_000,
    days: 4,
    maintenance: 1_000,
  },
  {
    title: ['Google Shopping (Merchant Center)', 'Google Shopping (Merchant Center)'],
    summary: [
      'Ihre Produkte kostenlos im Shopping-Tab und in der Google-Suche – mit Preis und Verfügbarkeit.',
      'Your products in the Shopping tab and Google Search for free – with price and availability.',
    ],
    description: [
      'Wir richten Ihr Google Merchant Center ein, verbinden einen Produkt-Feed, der sich automatisch aktualisiert, und hinterlegen Versand- und Rückgabeangaben. So können Ihre Produkte kostenlos in der Google-Suche und im Shopping-Tab erscheinen. Bezahlte Anzeigen sind möglich, aber nicht nötig.',
      'We set up your Google Merchant Center, connect a product feed that updates itself and add your shipping and return details. Your products can then appear in Google Search and the Shopping tab for free. Paid ads are possible but not required.',
    ],
    includes: [
      ['Merchant Center eingerichtet und bestätigt', 'Merchant Center set up and verified'],
      ['Produkt-Feed mit automatischer Aktualisierung', 'Product feed that updates automatically'],
      ['Versand- und Rückgabeangaben für Deutschland', 'Shipping and return details for Germany'],
    ],
    icon: 'seo',
    price: 29_000,
    days: 2,
  },
  {
    title: ['Produkttexte für Google (bis 20 Produkte)', 'Product copy for Google (up to 20 products)'],
    summary: [
      'Texte, die Kundschaft überzeugen und bei Google und in KI-Suchen gefunden werden.',
      'Copy that convinces customers and gets found on Google and in AI search.',
    ],
    description: [
      'Nach einem kurzen Gespräch schreiben wir eigene Texte für bis zu 20 Produkte und Ihre Kategorien: mit den Begriffen, nach denen Ihre Kundschaft sucht, klaren Vorteilen und Antworten auf typische Fragen. Dazu kommen Seitentitel, Beschreibungen und Bildtexte.',
      'After a short call, we write original copy for up to 20 products and your categories: with the terms your customers search for, clear benefits and answers to common questions. Page titles, descriptions and image texts are included.',
    ],
    includes: [
      ['Texte für bis zu 20 Produkte und Ihre Kategorien', 'Copy for up to 20 products and your categories'],
      ['Suchbegriffe recherchiert', 'Search terms researched'],
      ['Seitentitel, Beschreibungen und Bildtexte', 'Page titles, descriptions and image texts'],
    ],
    icon: 'seo',
    price: 49_000,
    days: 4,
  },
  {
    title: ['Produktbewertungen', 'Product reviews'],
    summary: [
      'Bewertungen von echten Käuferinnen und Käufern mit Sternen – auf der Produktseite und für Google.',
      'Reviews with stars from real buyers – on the product page and for Google.',
    ],
    description: [
      'Wer bei Ihnen gekauft hat, kann das Produkt mit Bestellnummer bewerten. Die Sterne erscheinen auf der Produktseite und gehen als strukturierte Daten an Google. Ein Hinweis erklärt, wie Bewertungen geprüft werden – das verlangt das Wettbewerbsrecht.',
      'Anyone who bought from you can review the product with their order number. The stars appear on the product page and go to Google as structured data. A note explains how reviews are checked, as German competition law requires.',
    ],
    includes: [
      ['Bewertungen nur von echten Käufern', 'Reviews from verified buyers only'],
      ['Sterne auf Produktseiten und für Google', 'Stars on product pages and for Google'],
      ['Hinweis zur Echtheitsprüfung', 'Notice on how reviews are checked'],
    ],
    icon: 'generic',
    price: 39_000,
    days: 3,
  },
  {
    title: ['Kundenkonto für Stammkunden', 'Customer accounts for regulars'],
    summary: [
      'Bestellungen ansehen, Adressen speichern und mit einem Klick nachbestellen – Gastbestellung bleibt möglich.',
      'View orders, save addresses and reorder in one click – guest checkout stays available.',
    ],
    description: [
      'Ihre Kundschaft kann ein Konto anlegen, sieht dort alle Bestellungen mit Status, speichert Adressen und bestellt mit einem Klick nach. Wer lieber ohne Konto kauft, bestellt weiterhin als Gast – ein Pflicht-Konto kostet nachweislich Käufe.',
      'Customers can create an account to see all orders and their status, save addresses and reorder in one click. Anyone who prefers to shop without an account still checks out as a guest – forced accounts are a known reason for lost sales.',
    ],
    includes: [
      ['Bestellübersicht mit Status', 'Order history with status'],
      ['Gespeicherte Adressen', 'Saved addresses'],
      ['Nachbestellen mit einem Klick', 'Reorder in one click'],
    ],
    icon: 'portal',
    price: 49_000,
    days: 3,
  },
  {
    title: ['Geschäftskunden (B2B)', 'Business customers (B2B)'],
    summary: [
      'Eigene Preise für Händler und Gastronomie, Kauf auf Rechnung und Mindestmengen.',
      'Separate prices for retailers and restaurants, pay by invoice and minimum quantities.',
    ],
    description: [
      'Geschäftskunden melden sich an und sehen ihre eigenen Preise und Staffelpreise. Auf Wunsch kaufen sie auf Rechnung über Stripe; Mindestbestellmengen und Nettopreise sind möglich. Neue Händlerkonten schalten Sie selbst frei.',
      'Business customers sign in and see their own prices and volume discounts. If you like, they pay by invoice via Stripe; minimum order quantities and net prices are possible. You approve new trade accounts yourself.',
    ],
    includes: [
      ['Händlerkonten, die Sie freischalten', 'Trade accounts you approve'],
      ['Eigene Preise und Staffelpreise', 'Own prices and volume discounts'],
      ['Kauf auf Rechnung über Stripe', 'Pay by invoice via Stripe'],
      ['Mindestbestellmengen', 'Minimum order quantities'],
    ],
    icon: 'portal',
    price: 89_000,
    days: 5,
    maintenance: 2_000,
  },
  {
    title: ['Rechnungen und Buchhaltung', 'Invoices and bookkeeping'],
    summary: [
      'Rechnungen automatisch erstellen und an Lexware Office oder sevDesk übergeben.',
      'Create invoices automatically and pass them to Lexware Office or sevDesk.',
    ],
    description: [
      'Zu jeder bezahlten Bestellung entsteht automatisch eine Rechnung, die Ihre Kundschaft per E-Mail erhält. Bestellungen und Zahlungen gehen an Lexware Office oder sevDesk. So liegt Ihre Buchhaltung an einem Ort, und Ihr Steuerbüro erhält die Daten wie gewohnt per DATEV-Export.',
      'Every paid order creates an invoice automatically, which your customer receives by email. Orders and payments go to Lexware Office or sevDesk, so your bookkeeping is in one place and your tax adviser gets the data through the usual DATEV export.',
    ],
    includes: [
      ['Rechnung als PDF zu jeder Bestellung', 'PDF invoice for every order'],
      ['Übergabe an Lexware Office oder sevDesk', 'Sent to Lexware Office or sevDesk'],
      ['DATEV-Export für Ihr Steuerbüro', 'DATEV export for your tax adviser'],
    ],
    icon: 'automation',
    price: 59_000,
    days: 3,
    maintenance: 1_000,
  },
  {
    title: ['Newsletter und Warenkorb-Erinnerung', 'Newsletter and cart reminders'],
    summary: [
      'Newsletter mit Double-Opt-in, Willkommensmail und Erinnerung an volle Warenkörbe – nur mit Einwilligung.',
      'Newsletter with double opt-in, a welcome email and reminders for full carts – only with consent.',
    ],
    description: [
      'Wir verbinden Ihren Shop mit einem Newsletter-Dienst wie Brevo. Die Anmeldung läuft per Double-Opt-in, neue Abonnenten erhalten eine Willkommensmail. Wer an der Kasse zustimmt, bekommt eine Erinnerung, wenn der Warenkorb liegen bleibt. Ohne Einwilligung verschickt Ihr Shop keine Werbung.',
      'We connect your shop to a newsletter service such as Brevo. Sign-up uses double opt-in, and new subscribers get a welcome email. Customers who agree at checkout get a reminder if they leave a full cart. Without consent, your shop sends no marketing emails.',
    ],
    includes: [
      ['Anmeldung mit Double-Opt-in', 'Sign-up with double opt-in'],
      ['Willkommensmail, auf Wunsch mit Rabattcode', 'Welcome email, with a discount code if you like'],
      ['Warenkorb-Erinnerung nur mit Einwilligung', 'Cart reminders only with consent'],
    ],
    icon: 'automation',
    price: 49_000,
    days: 3,
  },
  {
    title: ['Abos und regelmäßige Lieferungen', 'Subscriptions and repeat deliveries'],
    summary: [
      'Kaffee, Futter oder Pflegeprodukte im Abo – die Zahlung läuft automatisch.',
      'Coffee, pet food or care products on subscription – payment runs automatically.',
    ],
    description: [
      'Mit Stripe Billing verkaufen Sie Produkte im Abo, zum Beispiel monatlich oder alle zwei Wochen. Die Zahlung läuft automatisch, und Ihre Kundschaft verwaltet ihr Abo selbst. Einen Kündigungsbutton, wie ihn das Gesetz für Online-Abos verlangt, bauen wir mit ein.',
      'With Stripe Billing you sell products on subscription, for example monthly or every two weeks. Payment runs automatically, and customers manage their subscription themselves. We include the cancellation button German law requires for online subscriptions.',
    ],
    includes: [
      ['Abos mit festem Rhythmus', 'Subscriptions on a fixed schedule'],
      ['Automatische Zahlung über Stripe', 'Automatic payment via Stripe'],
      ['Kündigungsbutton nach § 312k BGB', 'Cancellation button (§312k BGB)'],
    ],
    icon: 'payment',
    price: 79_000,
    days: 5,
    maintenance: 2_000,
  },
  {
    title: ['Umsatz-Auswertung mit Umami', 'Sales insights with Umami'],
    summary: [
      'Sehen, welcher Kanal Umsatz bringt: Kauf-Trichter, Ziele, Kampagnen-Links und Umsatz je Quelle.',
      'See which channel brings in sales: purchase funnel, goals, campaign links and revenue by source.',
    ],
    description: [
      'Wir erweitern Ihr Umami-Dashboard um Verkaufsauswertungen: einen Trichter von der Produktseite bis zum Kauf, Ziele, Umsatz je Kanal und fertige Kampagnen-Links für Instagram, Newsletter und Flyer. In einem kurzen Video-Termin zeigen wir Ihnen, wie Sie die Zahlen lesen.',
      'We extend your Umami dashboard with sales reports: a funnel from product page to purchase, goals, revenue by channel and ready-made campaign links for Instagram, newsletters and flyers. In a short video call we show you how to read the numbers.',
    ],
    includes: [
      ['Kauf-Trichter und Ziele', 'Purchase funnel and goals'],
      ['Umsatz je Quelle und Kampagne', 'Revenue by source and campaign'],
      ['Kampagnen-Links (UTM) für Ihre Kanäle', 'Campaign links (UTM) for your channels'],
      ['30 Minuten Einweisung per Video', '30-minute video walkthrough'],
    ],
    icon: 'analytics',
    price: 29_000,
    days: 2,
  },
  {
    title: ['KI-Produktberater', 'AI shopping assistant'],
    summary: [
      'Ein Chat, der Fragen zu Produkten, Größen, Versand und Rückgabe beantwortet – rund um die Uhr.',
      'A chat that answers questions about products, sizes, shipping and returns – around the clock.',
    ],
    description: [
      'Ein KI-Assistent im Chatfenster beantwortet Fragen zu Ihren Produkten, Lieferzeiten und zur Rückgabe auf Basis Ihrer Shop-Inhalte und empfiehlt passende Produkte. Er ist klar als KI erkennbar, und Fragen, die er nicht beantworten kann, leitet er an Sie weiter.',
      'An AI assistant in a chat window answers questions about your products, delivery times and returns based on your shop content, and suggests matching products. It is clearly marked as AI, and it forwards questions it cannot answer to you.',
    ],
    includes: [
      ['Antworten aus Ihren Produkt- und Shopdaten', 'Answers from your product and shop data'],
      ['Produktempfehlungen im Chat', 'Product suggestions in the chat'],
      ['Klar als KI erkennbar, Übergabe an Sie', 'Clearly marked as AI, hands over to you'],
    ],
    icon: 'chatbot',
    price: 49_000,
    days: 3,
  },
  {
    title: ['Automatisierung mit n8n', 'Automation with n8n'],
    summary: [
      'Wiederkehrende Shop-Aufgaben automatisch erledigen, z. B. Bestand melden oder Bestellungen in Ihre Tabelle.',
      'Handle recurring shop tasks automatically, e.g. low-stock alerts or orders into your spreadsheet.',
    ],
    description: [
      'Wir richten einen automatischen Ablauf rund um Ihren Shop mit n8n ein. Zum Beispiel bekommen Sie eine Nachricht, wenn ein Produkt knapp wird, Bestellungen landen in Ihrer Tabelle, oder Ihr Lager erhält automatisch eine Packliste.',
      'We set up an automated workflow around your shop with n8n. For example, you get a message when a product runs low, orders land in your spreadsheet, or your warehouse receives a packing list automatically.',
    ],
    includes: [
      ['Ein automatischer Ablauf mit n8n', 'One automated n8n workflow'],
      ['Anbindung an Ihre Werkzeuge', 'Connected to your tools'],
      ['Test vor der Übergabe', 'Tested before handover'],
    ],
    icon: 'automation',
    price: 59_000,
    days: 3,
  },
  {
    title: ['Barrierefreiheit nach BFSG', 'Accessibility (BFSG)'],
    summary: [
      'Prüfung nach WCAG 2.1 AA und Erklärung zur Barrierefreiheit – für Shops, für die das BFSG gilt.',
      'A WCAG 2.1 AA review and an accessibility statement – for shops covered by the BFSG.',
    ],
    description: [
      'Seit dem 28. Juni 2025 gilt das Barrierefreiheitsstärkungsgesetz für viele Onlineshops; Kleinstunternehmen sind in der Regel ausgenommen. Unsere Shops sind von Anfang an barrierearm. Mit diesem Extra prüfen wir Ihren Shop nach WCAG 2.1 AA, beheben gefundene Punkte und entwerfen die Erklärung zur Barrierefreiheit.',
      "Since 28 June 2025, Germany's Accessibility Act (BFSG) applies to many online shops; micro-enterprises are usually exempt. Our shops are built to be accessible from the start. With this extra we review your shop against WCAG 2.1 AA, fix what we find and draft your accessibility statement.",
    ],
    includes: [
      ['Prüfung nach WCAG 2.1 AA', 'Review against WCAG 2.1 AA'],
      ['Gefundene Punkte im Shop behoben', 'Issues found are fixed in the shop'],
      ['Entwurf der Erklärung zur Barrierefreiheit', 'Draft accessibility statement'],
    ],
    icon: 'design',
    price: 49_000,
    days: 3,
  },
]

function ordering(locale: Locale) {
  const tr = ([de, en]: Pair) => (locale === 'de' ? de : en)
  return {
    mode: 'order',
    baseName: tr(['Starter-Shop', 'Starter shop']),
    baseDescription: tr([
      'Ihr eigener Onlineshop: fürs Handy gebaut, mit sicherer Kasse über Stripe, Bestellmails, SEO-Grundlagen und Umami-Statistik. Produkte, Preise und Bestand pflegen Sie selbst – ohne Mengenbegrenzung.',
      'Your own online shop: built for phones, with a secure Stripe checkout, order emails, SEO basics and Umami statistics. You manage products, prices and stock yourself – with no product limit.',
    ]),
    baseIncludes: (
      [
        ['Beliebig viele Produkte mit Varianten, Kategorien und Suche', 'Unlimited products with variants, categories and search'],
        ['Kasse über Stripe: PayPal, Klarna, Karte, Apple Pay, Google Pay, SEPA', 'Stripe checkout: PayPal, Klarna, cards, Apple Pay, Google Pay, SEPA'],
        ['Bestell- und Widerrufsbutton, Grundpreise und Versandkosten', 'Order and withdrawal buttons, unit prices and shipping costs'],
        ['Bestell- und Versandmails, neue Bestellungen sofort an Sie', 'Order and shipping emails, new orders sent to you at once'],
        ['SEO-Grundlagen: Produktdaten für Google, Sitemap, Search Console', 'SEO basics: product data for Google, sitemap, Search Console'],
        ['Umami-Dashboard ohne Cookies, mit Herkunft und Käufen', 'Cookie-free Umami dashboard with traffic sources and sales'],
        ['Einrichtung von Domain und Hosting in Deutschland', 'Domain and hosting in Germany set up for you'],
        ['Testbestellung, zwei Feedbackrunden und Einweisung per Video', 'Test order, two feedback rounds and a video walkthrough'],
      ] as Pair[]
    ).map((item) => ({ text: tr(item) })),
    basePrice: PRICES.base,
    baseDays: PRICES.baseDays,
    depositPercent: PRICES.depositPercent,
    maintenancePrice: PRICES.maintenance,
    maintenancePlusPrice: PRICES.maintenancePlus,
    maintenancePlusHours: PRICES.maintenancePlusHours,
    questions: questions.map((entry) => ({
      question: tr(entry.question),
      help: tr(entry.help),
      active: true,
      isHosting: entry.isHosting ?? false,
      answers: entry.answers.map((answer) => ({
        label: tr(answer.label),
        description: tr(answer.description),
        price: answer.price ?? null,
        days: answer.days ?? 0,
        recurringPrice: answer.recurring ?? null,
        interval: answer.interval ?? 'month',
      })),
    })),
    extras: [
      ...extras.map((extra) => ({
        title: tr(extra.title),
        summary: tr(extra.summary),
        description: tr(extra.description),
        includes: extra.includes.map((item) => ({ text: tr(item) })),
        icon: extra.icon,
        price: extra.price,
        days: extra.days,
        maintenanceSurcharge: extra.maintenance ?? null,
        active: true,
      })),
      catalogExtras(ONLINE_SHOP_SLUG, locale).theme,
    ],
  }
}

/** Page sections. `selfId` is the service's own id (for "Package and price"). */
function sections(locale: Locale, selfId?: number, seoServiceId?: number) {
  const t = (de: string, en: string) => (locale === 'de' ? de : en)
  return [
    fullWidth({}, [
      {
        type: 'facts',
        facts: [
          { value: t('Festpreis', 'Fixed price'), label: t('Gesamtpreis vor der Bestellung sichtbar', 'See the total before you order') },
          { value: t('0 % Provision', '0% commission'), label: t('Wir verdienen nicht an Ihrem Umsatz', 'We take no cut of your sales') },
          { value: t('0 € Plattformgebühr', '€0 platform fee'), label: t('Kein Shop-Abo, keine kostenpflichtigen Apps', 'No shop subscription, no paid apps') },
          { value: t('Ohne Cookies', 'Cookie-free'), label: t('Umami-Statistik inklusive', 'Umami statistics included') },
        ],
      },
    ]),
    fullWidth(
      {
        eyebrow: t('Für wen', 'Who it is for'),
        title: t('Für Läden, Manufakturen und Gastronomie', 'For shops, makers and food businesses'),
        subtitle: t(
          'Ob Laden um die Ecke oder kleine Marke: Mit einem eigenen Shop verkaufen Sie rund um die Uhr – unter Ihrem Namen.',
          'From the shop around the corner to a small brand: your own shop sells around the clock – under your name.',
        ),
      },
      [
        whoWeHelp([
          [
            t('Läden mit Ladengeschäft', 'Shops with a store'),
            t('Ihre Kundschaft möchte auch abends oder von unterwegs bei Ihnen kaufen.', 'Your customers want to buy from you in the evening or on the go, too.'),
            t('Ihr Sortiment online, mit Versand oder **Abholung im Laden** – und Ihr Bestand immer im Blick.', 'Your range online, with shipping or **pickup in store** – and your stock always in view.'),
            'shop',
            undefined,
          ],
          [
            t('Manufakturen und kleine Marken', 'Makers and small brands'),
            t('Auf Marktplätzen gehen Ihre Produkte zwischen vielen anderen unter, und jeder Verkauf kostet Provision.', 'On marketplaces your products get lost among many others, and every sale costs commission.'),
            t('Ein eigener Shop mit Ihrer Marke und **ohne Provision an uns** – Ihre Kundschaft bleibt Ihre Kundschaft.', 'Your own shop with your brand and **no commission for us** – your customers stay your customers.'),
            'design',
            undefined,
          ],
          [
            t('Cafés, Röstereien und Feinkost', 'Cafés, roasters and delis'),
            t('Stammgäste fragen nach Ihrem Kaffee, Ihren Saucen oder Gutscheinen für zu Hause.', 'Regulars ask for your coffee, your sauces or gift cards to take home.'),
            t('Verkaufen Sie Spezialitäten, **Abos und Geschenkgutscheine** online – auch an Gäste, die weiter weg wohnen.', 'Sell your specialities, **subscriptions and gift cards** online – also to guests who live further away.'),
            'restaurant',
            undefined,
          ],
          [
            t('Dienstleister mit festen Angeboten', 'Service providers with fixed offers'),
            t('Kurse, Pakete oder Zubehör verkaufen Sie heute per E-Mail und Überweisung.', 'Today you sell courses, bundles or accessories by email and bank transfer.'),
            t('Ihre Kundschaft kauft **direkt online** und zahlt sofort – Sie bekommen die Bestellung per E-Mail.', 'Customers buy **directly online** and pay at once – you get the order by email.'),
            'briefcase',
            undefined,
          ],
          [
            t('Wechsel vom Mietshop', 'Moving from a hosted shop'),
            t('Monatliche Gebühren, kostenpflichtige Apps und ein Design wie bei vielen anderen.', 'Monthly fees, paid apps and a design like everyone else’s.'),
            t('Wir übernehmen Ihre Produkte und bauen einen **schnellen eigenen Shop** auf Servern in Deutschland.', 'We move your products and build a **fast shop of your own** on servers in Germany.'),
            'cart',
            undefined,
          ],
          [
            t('Großhandel und Geschäftskunden', 'Wholesale and trade customers'),
            t('Händler und Gastronomie bestellen per Telefon, E-Mail oder WhatsApp – und Sie tippen alles ab.', 'Retailers and restaurants order by phone, email or WhatsApp – and you retype it all.'),
            t('Ein Bestellshop mit **eigenen Preisen, Mindestmengen und Kauf auf Rechnung**.', 'An ordering shop with **their own prices, minimum quantities and pay by invoice**.'),
            'delivery',
            undefined,
          ],
        ]),
      ],
    ),
    fullWidth(
      {
        eyebrow: t('Ihre Vorteile', 'Your advantages'),
        title: t('Ein Shop, der verkauft – nicht nur gut aussieht', 'A shop that sells – not just one that looks good'),
        subtitle: t(
          'Alles, was Kundschaft zum Kaufen bringt und Ihnen Arbeit spart, ist schon im Starter-Shop enthalten.',
          'Everything that turns visitors into buyers and saves you work is already in the starter shop.',
        ),
        tone: 'surface',
        headingPosition: 'beside',
      },
      [
        cards([
          [
            t('Bezahlen, wie Ihre Kundschaft will', 'Payment the way customers like it'),
            t(
              '**PayPal, Klarna, Karte, Apple Pay, Google Pay und SEPA-Lastschrift** über die sichere Bezahlseite von Stripe. Das Geld geht direkt an Sie.',
              '**PayPal, Klarna, cards, Apple Pay, Google Pay and SEPA Direct Debit** on Stripe’s secure payment page. The money goes straight to you.',
            ),
            'payment',
            t('Stripe Checkout', 'Stripe Checkout'),
            ['stripe', 'paypal', 'klarna'],
          ],
          [
            t('Bei Google gefunden', 'Found on Google'),
            t(
              'Jedes Produkt mit **Preis, Verfügbarkeit, Versand und Rückgabe als strukturierte Daten** – dazu saubere Kategorien, Sitemap und Search Console.',
              'Every product with **price, availability, shipping and returns as structured data** – plus clean categories, a sitemap and Search Console.',
            ),
            'search',
            t('Produkt-SEO inklusive', 'Product SEO included'),
            ['google', 'googlesearchconsole'],
          ],
          [
            t('Ihr Umami-Dashboard', 'Your Umami dashboard'),
            t(
              '**Besucher, Herkunft, Top-Produkte und Käufe** auf einen Blick – ohne Cookies und mit anonymisierten Daten auf einem Server in Deutschland.',
              '**Visitors, traffic sources, top products and sales** at a glance – without cookies and with anonymised data on a server in Germany.',
            ),
            'analytics',
            t('Statistik ohne Cookie-Banner', 'Stats without a cookie banner'),
            ['umami'],
          ],
          [
            t('Fürs Handy gebaut', 'Built for phones'),
            t(
              'Die meisten kaufen am Smartphone. Große Buttons, kurze Wege und eine **Kasse in wenigen Schritten** – auch ohne Kundenkonto.',
              'Most people shop on their phone. Big buttons, short paths and a **checkout in a few steps** – no account needed.',
            ),
            'mobile',
            t('Gastbestellung', 'Guest checkout'),
          ],
          [
            t('Schnell geladen', 'Fast to load'),
            t(
              '**Schlanke Seiten und Bilder im WebP-Format** laden schnell. Das hält Kundschaft im Shop und zählt bei Google.',
              '**Lean pages and WebP images** load fast. That keeps customers in your shop and counts with Google.',
            ),
            'speed',
            t('Core Web Vitals', 'Core Web Vitals'),
          ],
          [
            t('Für den deutschen Markt aufgebaut', 'Built for the German market'),
            t(
              '**Bestellbutton, Widerrufsbutton, Grundpreise, Versandkosten und Herstellerangaben** sind vorbereitet. Ihre Rechtstexte binden wir ein.',
              '**Order button, withdrawal button, unit prices, shipping costs and manufacturer details** are built in. We add your legal texts.',
            ),
            'shield',
            t('Mit Widerrufsbutton', 'With withdrawal button'),
          ],
          [
            t('Produkte selbst pflegen', 'Manage products yourself'),
            t(
              'Produkte, Preise, Bestand und Bilder ändern Sie im **eigenen Verwaltungsbereich** – auch vom Handy aus.',
              'Change products, prices, stock and images in **your own admin area** – from your phone, too.',
            ),
            'cms',
            t('Mit Payload CMS', 'With Payload CMS'),
            ['payloadcms'],
          ],
          [
            t('Server in Deutschland', 'Servers in Germany'),
            t(
              'Ihr Shop läuft auf **Servern bei Hetzner in Deutschland**, mit SSL-Verschlüsselung und täglichen Backups.',
              'Your shop runs on **Hetzner servers in Germany**, with SSL encryption and daily backups.',
            ),
            'server',
            t('DSGVO-freundlich', 'GDPR-friendly'),
            ['hetzner', 'letsencrypt'],
          ],
          [
            t('Keine Provision, kein Abo', 'No commission, no subscription'),
            t(
              'Wir verdienen **nicht an Ihrem Umsatz**. Sie zahlen den Festpreis, optional Hosting und Wartung – und die Stripe-Gebühren direkt an Stripe.',
              'We earn **nothing from your sales**. You pay the fixed price, optional hosting and maintenance – and Stripe’s fees directly to Stripe.',
            ),
            'tag',
            t('0 % Umsatzbeteiligung', '0% revenue share'),
          ],
        ]),
      ],
    ),
    fullWidth(
      {
        eyebrow: t('Vergleich', 'Comparison'),
        title: t('Eigener Shop, Mietshop oder Marktplatz?', 'Your own shop, a hosted shop or a marketplace?'),
        subtitle: t(
          'Alle drei haben ihren Platz. So unterscheiden sie sich für kleine Unternehmen.',
          'All three have their place. Here is how they differ for small businesses.',
        ),
      },
      [
        comparison(
          [t('*Ihr Shop von Rheino', '*Your shop by Rheino'), t('Mietshop (Baukasten)', 'Hosted shop (builder)'), t('Marktplatz', 'Marketplace')],
          [
            [t('Monatliche Plattformgebühr', 'Monthly platform fee'), [t('Keine', 'None'), t('Ja, je nach Tarif', 'Yes, depending on plan'), t('Je nach Tarif', 'Depending on plan')]],
            [t('Provision auf Ihren Umsatz', 'Commission on your sales'), [t('Keine', 'None'), t('Je nach Tarif und Zahlungsart', 'Depending on plan and payment'), t('Ja, pro Verkauf', 'Yes, per sale')]],
            [t('Erweiterungen', 'Add-ons'), [t('Festpreis, einmalig', 'One-off fixed price'), t('Apps, oft mit Monatsgebühr', 'Apps, often with a monthly fee'), t('Kaum möglich', 'Hardly possible')]],
            [t('Eigenes Design und eigene Marke', 'Your own design and brand'), [true, t('Mit Vorlagen', 'With templates'), false]],
            [t('Kundendaten und Kundenkontakt', 'Customer data and contact'), [t('Bei Ihnen', 'With you'), t('Beim Anbieter gespeichert', 'Stored with the provider'), t('Beim Marktplatz', 'With the marketplace')]],
            [t('Statistik ohne Cookies', 'Cookie-free statistics'), [t('Umami inklusive', 'Umami included'), t('Je nach Anbieter', 'Depends on the provider'), t('Nur Zahlen des Marktplatzes', "Only the marketplace's numbers")]],
            [t('Server-Standort', 'Server location'), [t('Deutschland', 'Germany'), t('Je nach Anbieter', 'Depends on the provider'), t('Je nach Marktplatz', 'Depends on the marketplace')]],
            [t('Reichweite ab dem ersten Tag', 'Reach from day one'), [t('Über Google und Ihre Kanäle', 'Via Google and your channels'), t('Über Google und Ihre Kanäle', 'Via Google and your channels'), t('Ja, Kundschaft des Marktplatzes', "Yes, the marketplace's shoppers")]],
            [t('Einrichtung', 'Set-up'), [t('Wir bauen ihn für Sie', 'We build it for you'), t('Sie bauen selbst oder lassen bauen', 'You build it or hire someone'), t('Produkte einstellen', 'List your products')]],
            [t('Ansprechpartner', 'Contact person'), [t('Persönlich, aus Köln', 'Personal, in Cologne'), t('Support des Anbieters', "The provider's support"), t('Support des Marktplatzes', "The marketplace's support")]],
          ],
        ),
      ],
    ),
    twoColumns(
      {
        eyebrow: t('Im Paket', 'In the package'),
        title: t('Alles, was ein guter Shop braucht', 'Everything a good shop needs'),
        subtitle: t(
          'Schon der Starter-Shop ist ein vollständiger Shop – für Ihre Kundschaft und für Sie.',
          'The starter shop is already a complete shop – for your customers and for you.',
        ),
        tone: 'surface',
      },
      [
        text(
          t(
            `### Für Ihre Kundschaft

- Produktseiten mit Bildern, Varianten wie Größe oder Farbe und Lieferzeit
- Kategorien, Filter und Suche
- Warenkorb und Bestellung als Gast – ohne Pflicht-Konto
- Kasse mit PayPal, Klarna, Karte, Apple Pay, Google Pay und SEPA
- Versandkosten und Grundpreise schon am Produkt sichtbar
- Bestellbestätigung und Versandmail mit Sendungsnummer
- Widerrufsbutton im Fußbereich, wie seit Juni 2026 vorgeschrieben`,
            `### For your customers

- Product pages with images, variants such as size or colour, and delivery times
- Categories, filters and search
- Cart and guest checkout – no forced account
- Checkout with PayPal, Klarna, cards, Apple Pay, Google Pay and SEPA
- Shipping costs and unit prices shown right on the product
- Order confirmation and shipping email with tracking number
- Withdrawal button in the footer, as required since June 2026`,
          ),
        ),
      ],
      [
        text(
          t(
            `### Für Sie

- Neue Bestellungen sofort per E-Mail
- Bestellübersicht mit Status: bezahlt, versendet, erstattet
- Produkte, Preise, Bestand und Bilder selbst pflegen
- „Ausverkauft“ wird automatisch angezeigt
- Erstattungen mit wenigen Klicks über Stripe
- Umami-Dashboard mit Besuchern, Herkunft und Käufen
- Einweisung per Video und eine kurze Anleitung`,
            `### For you

- New orders by email straight away
- Order list with status: paid, shipped, refunded
- Manage products, prices, stock and images yourself
- "Sold out" shown automatically
- Refunds in a few clicks via Stripe
- Umami dashboard with visitors, sources and sales
- A video walkthrough and short instructions`,
          ),
        ),
      ],
    ),
    fullWidth(
      {
        eyebrow: t('SEO für Onlineshops', 'SEO for online shops'),
        title: t('Gefunden werden – bei Google, im Shopping-Tab und in KI-Suchen', 'Get found – on Google, in the Shopping tab and in AI search'),
        subtitle: t(
          'SEO ist bei uns kein Zusatzmodul. Jeder Shop bekommt diese Grundlagen von Anfang an.',
          "SEO isn't an add-on with us. Every shop gets these basics from the start.",
        ),
      },
      [
        cards([
          [
            t('Produktdaten, die Google versteht', 'Product data Google understands'),
            t(
              'Name, Bild, **Preis, Verfügbarkeit, Versandkosten und Rückgaberegeln** als strukturierte Daten – die Grundlage für Produkt-Ergebnisse mit Preis.',
              'Name, image, **price, availability, shipping costs and return policy** as structured data – the basis for product results with prices.',
            ),
            'search',
          ],
          [
            t('Saubere Struktur', 'Clean structure'),
            t(
              '**Sprechende Adressen**, Kategorien mit eigenem Text, Brotkrumen-Navigation, Sitemap und eindeutige Adressen für Varianten.',
              '**Readable addresses**, categories with their own copy, breadcrumbs, a sitemap and clear addresses for variants.',
            ),
            'website',
          ],
          [
            t('Schnell und mobil', 'Fast and mobile'),
            t(
              'Google bewertet die **Ladezeit am Handy** (Core Web Vitals). Wir bauen schlank, Bilder kommen im WebP-Format.',
              'Google rates **loading speed on phones** (Core Web Vitals). We build lean, and images come as WebP.',
            ),
            'speed',
          ],
          [
            t('Search Console eingerichtet', 'Search Console set up'),
            t(
              'Wir melden Ihren Shop bei Google an und reichen die **Sitemap** ein. So sehen Sie, wonach Ihre Kundschaft sucht.',
              'We register your shop with Google and submit the **sitemap**. You see what your customers search for.',
            ),
            'check',
            undefined,
            ['googlesearchconsole'],
          ],
          [
            t('Bereit für KI-Suchen', 'Ready for AI search'),
            t(
              'ChatGPT, Perplexity und der KI-Modus von Google lesen **klare Produktdaten und Antworten**. Die Such-Bots dieser Dienste lassen wir zu.',
              "ChatGPT, Perplexity and Google's AI Mode read **clear product data and answers**. We let these services' search bots in.",
            ),
            'sparkles',
          ],
          [
            t('Google Shopping kostenlos', 'Google Shopping for free'),
            t(
              'Mit dem Extra **Google Shopping** erscheinen Ihre Produkte kostenlos im Shopping-Tab – mit Preis und Verfügbarkeit.',
              'With the **Google Shopping** extra, your products appear in the Shopping tab for free – with price and availability.',
            ),
            'cart',
            t('Extra', 'Extra'),
          ],
        ]),
        ...(seoServiceId
          ? [buttons([[t('Mehr zu SEO und KI-Suche', 'More on SEO and AI search'), service(seoServiceId), 'secondary']])]
          : []),
      ],
    ),
    twoColumns(
      {
        eyebrow: t('Statistik ohne Cookies', 'Cookie-free statistics'),
        title: t('Ihr Umami-Dashboard: sehen, was verkauft', 'Your Umami dashboard: see what sells'),
        subtitle: t(
          'Jeder Shop bekommt ein eigenes Dashboard mit Umami – datensparsam, verständlich und auf einem Server in Deutschland.',
          'Every shop gets its own Umami dashboard – privacy-friendly, easy to read and on a server in Germany.',
        ),
        tone: 'surface',
      },
      [
        text(
          t(
            `Umami ist eine **quelloffene Statistik-Software**, die wir für Sie in Deutschland betreiben. Sie setzt **keine Cookies** und erstellt keine persönlichen Profile. Für die Statistik ist deshalb in der Regel **kein Cookie-Banner** nötig – Ihre Besucher sehen sofort Ihren Shop.

Sie öffnen das Dashboard im Browser oder am Handy und sehen auf einen Blick, wie Ihr Shop läuft. Mit dem Extra **Umsatz-Auswertung** sehen Sie außerdem, welcher Kanal wie viel Umsatz bringt.`,
            `Umami is **open-source statistics software** that we run for you in Germany. It sets **no cookies** and builds no personal profiles. That is why your statistics usually need **no cookie banner** – visitors see your shop straight away.

Open the dashboard in your browser or on your phone and see at a glance how your shop is doing. With the **sales insights** extra, you also see which channel brings in how much revenue.`,
          ),
        ),
      ],
      [
        text(
          t(
            `### Das sehen Sie

- Besucher, Seitenaufrufe und Verweildauer
- Woher Ihre Kundschaft kommt: Google, Instagram, Newsletter
- Welche Produkte am häufigsten angesehen werden
- Wie oft in den Warenkorb gelegt und gekauft wird
- Geräte, Browser und Länder
- Ergebnisse Ihrer Kampagnen mit UTM-Links`,
            `### What you see

- Visitors, page views and time on site
- Where customers come from: Google, Instagram, newsletters
- Which products are viewed most
- How often products go into the cart and get bought
- Devices, browsers and countries
- Results of your campaigns with UTM links`,
          ),
        ),
      ],
    ),
    fullWidth(
      {
        eyebrow: t('Ablauf', 'How it works'),
        title: t('Von der Bestellung bis zum ersten Verkauf', 'From your order to your first sale'),
        subtitle: t('Sie wissen jederzeit, was als Nächstes passiert.', 'You always know what happens next.'),
      },
      [
        {
          type: 'steps',
          steps: (
            [
              [['Zusammenstellen', 'Put it together'], ['Paket wählen, Fragen beantworten, Extras ergänzen. **Preis und Lieferzeit** sehen Sie sofort.', 'Choose the package, answer a few questions, add extras. You see **price and delivery time** right away.'], ['online', 'online'], 'cart'],
              [['Bestellen', 'Order'], ['Mit Ihrem Geschäftskonto bestellen und die **Anzahlung sicher über Stripe** zahlen.', 'Order with your business account and pay the **deposit securely via Stripe**.'], ['Stripe', 'Stripe'], 'payment'],
              [['Inhalte senden', 'Send your content'], ['Logo, Fotos, Produktliste, **Versandkosten und Rechtstexte**. Wir sagen Ihnen genau, was wir brauchen.', 'Logo, photos, product list, **shipping costs and legal texts**. We tell you exactly what we need.'], null, 'mail'],
              [['Umsetzung', 'Build'], ['Wir bauen Ihren Shop und verbinden **Ihr eigenes Stripe-Konto**. Die Lieferzeit läuft ab Eingang aller Inhalte.', 'We build your shop and connect **your own Stripe account**. Delivery time starts once we have all content.'], null, 'code'],
              [['Testbestellungen', 'Test orders'], ['Wir prüfen **Kasse, E-Mails und Widerruf** mit Testbestellungen – am Handy und am Computer.', 'We check **checkout, emails and withdrawals** with test orders – on phones and computers.'], null, 'check'],
              [['Zwei Feedbackrunden', 'Two feedback rounds'], ['Sie prüfen den Shop und sagen uns, was wir ändern sollen – **zweimal vor dem Start inklusive**.', 'You review the shop and tell us what to change – **twice before launch, included**.'], null, 'edit'],
              [['Start und Einweisung', 'Launch and walkthrough'], ['Ihr Shop geht online. Per Video zeigen wir Ihnen **Bestellungen, Produkte und Umami**. Den Rest zahlen Sie im Kundenkonto.', 'Your shop goes live. On a video call we show you **orders, products and Umami**. You pay the balance in your account.'], ['Video', 'video'], 'launch'],
            ] as [Pair, Pair, Pair | null, string][]
          ).map(([title, body, note, icon]) => ({
            title: t(...title),
            text: t(...body),
            ...(note ? { note: t(...note) } : {}),
            icon,
          })),
        },
        buttons([[t('Unser Ablauf im Detail', 'Our process in detail'), page('how-it-works'), 'secondary']]),
      ],
    ),
    twoColumns(
      {
        eyebrow: t('Zusammenarbeit', 'Working together'),
        title: t('Wer macht was?', 'Who does what?'),
        subtitle: t(
          'Sie kennen Ihre Produkte, wir kennen uns mit Shops aus. So teilen wir die Arbeit auf.',
          'You know your products, we know shops. This is how we share the work.',
        ),
        tone: 'surface',
      },
      [
        text(
          t(
            `### Das liefern Sie

- Logo, Farben und Fotos Ihrer Produkte
- Produktliste mit Preisen, Varianten und Beschreibungen, gern als Tabelle
- Versandkosten, Lieferzeiten und Rückgaberegeln
- Herstellerangaben und Sicherheitshinweise zu Ihren Produkten (GPSR)
- Rechtstexte: Impressum, Datenschutz, AGB und Widerrufsbelehrung, z. B. von einem Rechtstexte-Service für Onlinehändler
- Ihr Stripe-Konto – wir helfen bei der Einrichtung`,
            `### What you provide

- Logo, colours and photos of your products
- A product list with prices, variants and descriptions, ideally as a spreadsheet
- Shipping costs, delivery times and return rules
- Manufacturer details and safety information for your products (GPSR)
- Legal texts: legal notice, privacy policy, terms and withdrawal policy, e.g. from a legal-text service for online sellers
- Your Stripe account – we help you set it up`,
          ),
        ),
      ],
      [
        text(
          t(
            `### Das übernehmen wir

- Gestaltung und Aufbau Ihres Shops
- Anbindung von Stripe mit allen Zahlungsarten
- Bestellbutton, Widerrufsbutton, Grundpreise und Versandkosten
- Produktdaten für Google, Sitemap und Search Console
- Umami-Dashboard, Domain, Hosting und SSL
- Testbestellungen, Einweisung und Anleitung`,
            `### What we take care of

- Design and build of your shop
- Stripe connection with all payment methods
- Order button, withdrawal button, unit prices and shipping costs
- Product data for Google, sitemap and Search Console
- Umami dashboard, domain, hosting and SSL
- Test orders, walkthrough and instructions`,
          ),
        ),
      ],
    ),
    ...(selfId
      ? [
          fullWidth(
            {
              eyebrow: t('Paket und Preis', 'Package and price'),
              title: t('Ein klarer Festpreis – Extras nach Bedarf', 'One clear fixed price – extras as needed'),
              subtitle: t(
                'Starten Sie mit dem Starter-Shop und ergänzen Sie nur, was Ihr Shop wirklich braucht. Jedes Extra hat einen festen Preis – ohne Umsatzsteuer obendrauf (§ 19 UStG).',
                'Start with the starter shop and add only what your shop really needs. Every extra has a fixed price – with no VAT on top (§19 UStG).',
              ),
            },
            [offer(selfId, 'extras')],
          ),
        ]
      : []),
    twoColumns(
      {
        eyebrow: t('Kosten', 'Costs'),
        title: t('Was einmalig und was laufend anfällt', 'What you pay once and what you pay over time'),
        subtitle: t(
          'Ehrlich gerechnet: Diese Kosten kommen bei einem eigenen Shop auf Sie zu.',
          'An honest calculation: these are the costs of running your own shop.',
        ),
        tone: 'surface',
      },
      [
        text(
          t(
            `### Einmalig

- Der Starter-Shop zum Festpreis
- Die Extras und Optionen, die Sie wählen
- Einrichtung von Domain und Hosting: kostenlos

### Laufend

- **Hosting in Deutschland**, wenn wir es übernehmen – Monats- oder Jahrespreis sehen Sie beim Zusammenstellen
- **Stripe-Gebühren** pro Zahlung, je nach Zahlungsart, direkt an Stripe
- Ihr **Rechtstexte-Service**, falls Sie einen nutzen
- **Keine** Plattformgebühr und **keine** Provision an uns`,
            `### One-off

- The starter shop at a fixed price
- The extras and options you choose
- Domain and hosting set-up: free

### Ongoing

- **Hosting in Germany**, if we take care of it – you see the monthly or yearly price while putting your shop together
- **Stripe fees** per payment, depending on the method, paid directly to Stripe
- Your **legal-text service**, if you use one
- **No** platform fee and **no** commission for us`,
          ),
        ),
      ],
      [
        text(
          t(
            `### Mit Wartung (freiwillig)

Wir halten Shop, Zahlungsanbindung und Server aktuell, behalten Backups und Erreichbarkeit im Blick und erledigen einmal im Monat eine kleine Änderung bis 30 Minuten kostenlos. Weitere Änderungen kosten **80 € statt 120 € pro Stunde**. **Wartung Plus** deckt alle Extras ab und enthält mehrere freie Stunden für Änderungen im Monat.

### Ohne Wartung

Änderungen und neue Funktionen kosten **120 € pro Stunde**, abgerechnet je angefangene halbe Stunde. Für größere Erweiterungen erhalten Sie vorab ein Festpreis-Angebot.`,
            `### With maintenance (optional)

We keep your shop, payment connection and server up to date, watch backups and uptime, and make one small change of up to 30 minutes for free each month. Further changes cost **€80 instead of €120 per hour**. **Maintenance Plus** covers every extra and includes several free hours of changes a month.

### Without maintenance

Changes and new features cost **€120 per hour**, billed per started half hour. For larger extensions, you get a fixed-price quote first.`,
          ),
        ),
      ],
    ),
    fullWidth({ eyebrow: 'FAQ', title: t('Häufige Fragen zum Onlineshop', 'Online shop questions') }, [
      faq(
        (
          [
            [
              ['Was ist im Festpreis enthalten?', 'What does the fixed price include?'],
              [
                'Alles, was oben beim Starter-Shop steht: Gestaltung, Kasse mit Stripe, Bestellmails, SEO-Grundlagen, Umami-Dashboard, die Einrichtung von Domain und Hosting, Testbestellungen, zwei Feedbackrunden und die Einweisung. Extras wählen Sie nur, wenn Sie sie brauchen – jeweils zum **festen Preis**.',
                'Everything listed for the starter shop above: design, Stripe checkout, order emails, SEO basics, the Umami dashboard, domain and hosting set-up, test orders, two feedback rounds and the walkthrough. You only choose extras you need – each at a **fixed price**.',
              ],
            ],
            [
              ['Warum ein eigener Shop statt eines Mietshops?', 'Why your own shop instead of a hosted shop?'],
              [
                'Ein Mietshop ist ein guter Weg, wenn Sie alles selbst bauen möchten. Dafür zahlen Sie dauerhaft eine Monatsgebühr und oft Apps dazu. Wir bauen Ihren Shop mit moderner Technik (Next.js und Payload CMS) so, dass er **schnell lädt, in Deutschland läuft und keine Plattformgebühr kostet**. Erweiterungen bekommen Sie zum Festpreis statt als weiteres Abo.',
                'A hosted shop is a good choice if you want to build everything yourself. In return you pay a monthly fee for as long as you sell, often plus apps. We build your shop with modern technology (Next.js and Payload CMS) so it **loads fast, runs in Germany and has no platform fee**. You get extensions at a fixed price instead of another subscription.',
              ],
            ],
            [
              ['Gehört der Shop mir?', 'Do I own the shop?'],
              [
                'Ihre Produkte, Kundendaten, Bestellungen und Ihre Domain gehören Ihnen, und das Geld geht direkt auf Ihr Stripe-Konto. Produkte und Bestellungen können Sie **jederzeit kostenlos exportieren**. Den Code stellen wir Ihnen per Lizenz zur Nutzung bereit. Möchten Sie später zu einem anderen Anbieter wechseln und den Code übernehmen, nennen wir Ihnen vorab den Preis dafür.',
                'Your products, customer data, orders and domain belong to you, and the money goes straight to your Stripe account. You can **export products and orders for free at any time**. We license the code to you for use. If you later want to move to another provider and take the code with you, we tell you the price up front.',
              ],
            ],
            [
              ['Welche Zahlungsarten kann ich anbieten?', 'Which payment methods can I offer?'],
              [
                'Über Stripe: **PayPal, Klarna (auch Rechnung und Ratenkauf), Kredit- und Debitkarten, Apple Pay, Google Pay und SEPA-Lastschrift**. Mit dem Extra für Geschäftskunden ist auch Kauf auf Rechnung möglich. Welche Zahlungsarten Sie anbieten, entscheiden Sie in Ihrem Stripe-Konto.',
                'Via Stripe: **PayPal, Klarna (including pay later and instalments), credit and debit cards, Apple Pay, Google Pay and SEPA Direct Debit**. With the business customer extra, trade customers can also pay by invoice. You decide which methods to offer in your Stripe account.',
              ],
            ],
            [
              ['Was kostet Stripe?', 'What does Stripe cost?'],
              [
                'Stripe berechnet pro Zahlung eine Gebühr, die je nach Zahlungsart unterschiedlich hoch ist. Sie zahlen sie **direkt an Stripe** – wir verdienen daran nichts. Die aktuellen Preise stehen auf der Website von Stripe.',
                'Stripe charges a fee per payment that depends on the payment method. You pay it **directly to Stripe** – we earn nothing from it. Current prices are on the Stripe website.',
              ],
            ],
            [
              ['Ist mein Shop rechtlich auf dem neuesten Stand?', 'Is my shop legally up to date?'],
              [
                'Wir bauen den Bestellablauf für den deutschen Markt: mit Button „zahlungspflichtig bestellen“, Widerrufsbutton, Grundpreisen, Versandkosten und Feldern für Herstellerangaben nach der Produktsicherheitsverordnung (GPSR). Die Rechtstexte – Impressum, Datenschutzerklärung, AGB und Widerrufsbelehrung – liefern Sie, zum Beispiel über einen Rechtstexte-Service für Onlinehändler. Wir binden sie ein. **Eine Rechtsberatung können wir nicht leisten.**',
                'We build the order process for the German market: with a "zahlungspflichtig bestellen" (order with obligation to pay) button, a withdrawal button, unit prices, shipping costs and fields for manufacturer details under the EU product safety rules (GPSR). You provide the legal texts – legal notice, privacy policy, terms and withdrawal policy – for example from a legal-text service for online sellers, and we add them. **We cannot give legal advice.**',
              ],
            ],
            [
              ['Was ist der Widerrufsbutton?', 'What is the withdrawal button?'],
              [
                'Seit dem 19. Juni 2026 müssen Onlineshops eine einfache Möglichkeit bieten, einen Kauf online zu widerrufen: ohne Login, in zwei Schritten und mit sofortiger Bestätigung per E-Mail. **Jeder Shop von uns hat diesen Button**, gut sichtbar im Fußbereich.',
                'Since 19 June 2026, online shops must offer a simple way to withdraw from a purchase online: no login, two steps and an immediate confirmation by email. **Every shop we build has this button**, clearly visible in the footer.',
              ],
            ],
            [
              ['Brauche ich ein Cookie-Banner?', 'Do I need a cookie banner?'],
              [
                'Für die Statistik mit Umami in der Regel nicht: Umami setzt **keine Cookies** und erstellt keine Profile. Ein Banner brauchen Sie, sobald Sie Dienste einbinden, die Cookies setzen oder Daten auf dem Gerät speichern, zum Beispiel Werbe-Pixel. Das besprechen wir vor dem Start mit Ihnen.',
                'Usually not for Umami statistics: Umami sets **no cookies** and builds no profiles. You need a banner once you add services that set cookies or store data on the device, such as ad pixels. We discuss this with you before launch.',
              ],
            ],
            [
              ['Werde ich bei Google gefunden?', 'Will people find my shop on Google?'],
              [
                'Jeder Shop bekommt die SEO-Grundlagen: Produktdaten für Google, saubere Adressen, Sitemap, schnelle Ladezeiten und die Anmeldung in der Search Console. Mit den Extras **Google Shopping** und **Produkttexte für Google** können Sie die Sichtbarkeit Ihrer Produkte verbessern.',
                'Every shop gets the SEO basics: product data for Google, clean addresses, a sitemap, fast loading and Search Console registration. The **Google Shopping** and **product copy** extras can improve your products’ visibility.',
              ],
            ],
            [
              ['Wie viele Produkte kann ich verkaufen?', 'How many products can I sell?'],
              [
                'So viele Sie möchten – **es gibt keine Begrenzung**. Für sehr große Sortimente oder die Anbindung an eine Warenwirtschaft erstellen wir Ihnen ein individuelles Angebot.',
                'As many as you like – **there is no limit**. For very large ranges or a connection to an inventory system, we prepare a custom quote.',
              ],
            ],
            [
              ['Kann ich meinen bisherigen Shop umziehen?', 'Can I move my existing shop?'],
              [
                'Ja. Wählen Sie beim Zusammenstellen den **Import aus Tabelle oder bisherigem Shop**, zum Beispiel aus Shopify oder WooCommerce. Alte Produktadressen leiten wir auf die neuen weiter, damit Ihre Google-Platzierungen erhalten bleiben. Ihr alter Shop bleibt online, bis der neue fertig ist.',
                'Yes. Choose the **import from a spreadsheet or old shop** option when putting your shop together, for example from Shopify or WooCommerce. We redirect old product addresses to the new ones so your Google rankings stay. Your old shop stays online until the new one is ready.',
              ],
            ],
            [
              ['Wie läuft der Versand?', 'How does shipping work?'],
              [
                'Versandarten, Versandkosten und Lieferländer legen wir gemeinsam fest, zum Beispiel eine Pauschale und **kostenlosen Versand ab einem Bestellwert**. Die Sendungsnummer tragen Sie in der Bestellung ein, und Ihre Kundschaft bekommt die Versandmail. Mit dem Extra **Versand per Klick** erstellen Sie Etiketten für DHL oder über Sendcloud direkt aus der Bestellung.',
                'We set shipping methods, costs and countries together, for example a flat rate and **free shipping above an order value**. You add the tracking number to the order and your customer gets the shipping email. With the **one-click shipping** extra you create DHL or Sendcloud labels straight from the order.',
              ],
            ],
            [
              ['Was muss ich vor dem Start selbst erledigen?', 'What do I need to do myself before launch?'],
              [
                'Sie brauchen ein **Stripe-Konto** (wir helfen bei der Einrichtung) und Ihre **Rechtstexte**. Wenn Sie Ware verschicken, registrieren Sie sich außerdem im **Verpackungsregister LUCID** und melden Ihre Verpackungen bei einem dualen System an. Dafür bekommen Sie von uns eine kurze Checkliste.',
                'You need a **Stripe account** (we help you set it up) and your **legal texts**. If you ship goods, you also register in the German **packaging register LUCID** and sign up your packaging with a take-back system. We give you a short checklist for this.',
              ],
            ],
            [
              ['Muss mein Shop barrierefrei sein?', 'Does my shop have to be accessible?'],
              [
                'Seit dem 28. Juni 2025 gilt das Barrierefreiheitsstärkungsgesetz (BFSG) für viele Onlineshops, die an Verbraucher verkaufen. **Kleinstunternehmen** mit weniger als 10 Beschäftigten und höchstens 2 Mio. € Jahresumsatz sind in der Regel ausgenommen. Unsere Shops sind von Anfang an barrierearm; mit dem Extra **Barrierefreiheit nach BFSG** prüfen wir nach WCAG 2.1 AA und entwerfen Ihre Erklärung zur Barrierefreiheit.',
                "Since 28 June 2025, Germany's Accessibility Act (BFSG) applies to many shops that sell to consumers. **Micro-enterprises** with fewer than 10 employees and no more than €2 million annual turnover are usually exempt. Our shops are built to be accessible from the start; with the **accessibility (BFSG)** extra we review against WCAG 2.1 AA and draft your accessibility statement.",
              ],
            ],
            [
              ['Wann ist mein Shop fertig?', 'When will my shop be ready?'],
              [
                'Die Lieferzeit steht beim Starter-Shop und bei jedem Extra; beim Zusammenstellen sehen Sie die voraussichtliche Gesamtdauer in Werktagen. Sie beginnt, sobald alle Inhalte bei uns sind, und hängt auch davon ab, wie schnell Ihr Feedback kommt.',
                'The delivery time is shown for the starter shop and every extra; while putting your shop together you see the estimated total in working days. It starts once we have all content and also depends on how quickly your feedback comes.',
              ],
            ],
            [
              ['Wie bezahle ich?', 'How do I pay?'],
              [
                'Online über Stripe, direkt bei der Bestellung. Zum Start zahlen Sie nur die **Anzahlung**; den Rest zahlen Sie nach Fertigstellung in Ihrem Kundenkonto. Ihre Kartendaten gehen direkt an Stripe – wir sehen oder speichern sie nie.',
                'Online via Stripe, right when you order. To start, you pay only the **deposit**; you pay the rest in your customer account once the shop is finished. Your card details go straight to Stripe – we never see or store them.',
              ],
            ],
            [
              ['Kann ich als Privatperson bestellen?', 'Can I order as a private individual?'],
              [
                'Nein. Wir arbeiten ausschließlich für Unternehmen, Selbstständige und Freiberufler, also für Unternehmer im Sinne von § 14 BGB.',
                'No. We work only for businesses, freelancers and the self-employed, i.e. traders within the meaning of §14 BGB (German Civil Code).',
              ],
            ],
          ] as [Pair, Pair][]
        ).map(([question, answer]) => [t(...question), t(...answer)]),
      ),
    ]),
    fullWidth(
      {
        eyebrow: t('Loslegen', 'Get started'),
        title: t('Bereit für Ihren eigenen Onlineshop?', 'Ready for your own online shop?'),
        subtitle: t(
          'Stellen Sie Ihren Shop in wenigen Minuten zusammen und sehen Sie sofort Preis und Lieferzeit. Fragen beantworten wir gern persönlich.',
          'Put your shop together in a few minutes and see the price and delivery time right away. We are happy to answer questions in person.',
        ),
        tone: 'accent',
      },
      [
        ...(selfId ? [offer(selfId, 'compact')] : []),
        buttons([[t('Frage stellen', 'Ask a question'), page('contact'), selfId ? 'secondary' : 'primary']]),
      ],
    ),
  ]
}

/**
 * Everything the service document needs except its highlights (those need media ids).
 * `seoServiceId` adds a button to the SEO service page when it exists.
 */
export function onlineShopService(locale: Locale, selfId?: number, seoServiceId?: number) {
  const copy = onlineShopSeed[locale]
  return {
    slug: onlineShopSeed.slug,
    sortOrder: onlineShopSeed.sortOrder,
    title: copy.title,
    summary: copy.summary,
    keyPoints: keyPoints.map(([de, en]) => ({ text: locale === 'de' ? de : en })),
    ordering: ordering(locale),
    seo: seo[locale],
    sections: openLayouts(sections(locale, selfId, seoServiceId)),
  }
}
