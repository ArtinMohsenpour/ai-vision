import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'

export const replySenders = ['info@rheino.de', 'sale@rheino.de', 'no-reply@rheino.de'] as const
export const defaultReplySender = replySenders[0]
export const maxReplyLength = 5000

export const replyTemplates = ['acknowledgement', 'personal', 'quote'] as const
export type ReplyTemplate = (typeof replyTemplates)[number]
export const replyTemplateLabels: Record<ReplyTemplate, string> = {
  acknowledgement: 'Quick acknowledgement',
  personal: 'Personal reply',
  quote: 'Quote / pricing',
}

export function replyTemplateContent(template: ReplyTemplate, locale: string, name: string) {
  const german = locale === 'de'
  const copy = german
    ? {
        acknowledgement: {
          subject: 'Vielen Dank für Ihre Anfrage',
          paragraphs: [
            'Vielen Dank für Ihre Nachricht. Wir haben Ihre Anfrage erhalten und melden uns in Kürze bei Ihnen.',
          ],
        },
        personal: {
          subject: 'Ihre Anfrage bei Rheino',
          paragraphs: ['Vielen Dank für Ihre Nachricht.', '{{Persönliche Antwort ergänzen}}'],
        },
        quote: {
          subject: 'Preis und Umfang für Ihr Projekt',
          paragraphs: [
            'Vielen Dank für Ihre Anfrage. Hier ist unser Vorschlag für Ihr Projekt.',
            'Leistungsumfang: {{Leistungen ergänzen}}',
            'Preis: {{Preis und Umsatzsteuer ergänzen}}',
            'Zeitrahmen: {{Zeitrahmen ergänzen}}',
            'Wenn das für Sie passt, stimmen wir gerne die nächsten Schritte ab.',
          ],
        },
      }
    : {
        acknowledgement: {
          subject: 'Thanks for your enquiry',
          paragraphs: [
            'Thanks for getting in touch. We’ve received your enquiry and will get back to you soon.',
          ],
        },
        personal: {
          subject: 'Your enquiry with Rheino',
          paragraphs: ['Thanks for your message.', '{{Write your personal reply}}'],
        },
        quote: {
          subject: 'Pricing and scope for your project',
          paragraphs: [
            'Thanks for your enquiry. Here is our proposal for your project.',
            'Scope: {{Add the work included}}',
            'Price: {{Add the price and VAT details}}',
            'Timeline: {{Add the timeframe}}',
            'If this works for you, we can agree on the next steps.',
          ],
        },
      }
  const { subject, paragraphs } = copy[template]
  const greeting = german ? `Guten Tag ${name},` : `Hi ${name},`
  return {
    subject,
    paragraphs: [greeting, ...paragraphs, german ? 'Viele Grüße' : 'Best regards', 'Rheino'],
  }
}

export function replyText(value: unknown) {
  const data = value as SerializedEditorState | null | undefined
  return Array.isArray(data?.root?.children) ? convertLexicalToPlaintext({ data }).trim() : ''
}

export function replyHasPlaceholders(text: string) {
  return /\{\{[^{}]+\}\}/.test(text)
}
