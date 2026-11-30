/** One still and matching hover loop per shop feature, shared by both locales. */
export const onlineShopHighlights = [
  ['Farben und Größen als Varianten', 'Product colors and sizes', 'product-variants'],
  ['Bestellen ohne Kundenkonto', 'Guest checkout', 'guest-checkout'],
  ['Mit Karte oder Wallet bezahlen', 'Card and wallet payments', 'card-wallet'],
  ['Lagerbestand selbst verwalten', 'Manage your stock', 'stock-control'],
  ['Umami-Statistik ohne Cookies', 'Cookie-free Umami stats', 'umami-stats'],
  ['Optionales Hosting in Deutschland', 'Optional hosting in Germany', 'german-hosting'],
].map(([de, en, artwork]) => ({
  slug: 'online-shop',
  de,
  en,
  filename: `rheino-highlight-shop-${artwork}.webp`,
}))
