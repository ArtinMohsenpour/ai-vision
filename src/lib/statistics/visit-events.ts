/** Everything the website reports besides page views. Shared by the browser and the server. */
export const visitEvents = [
  'contact_sent',
  'whatsapp_click',
  'telegram_click',
  'email_click',
  'phone_click',
  'chat_opened',
  'signup',
  'checkout_started',
  'quote_sent',
  'portfolio_opened',
] as const

export type VisitEvent = (typeof visitEvents)[number]
