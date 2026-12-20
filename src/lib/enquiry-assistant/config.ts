import type { Payload } from 'payload'

const MIN_SECRET_LENGTH = 32
const DEFAULT_DAILY_LIMIT = 50

export type EnquiryAssistantConfig = {
  webhookUrl: string
  webhookSecret: string
  callbackSecret: string
  dailyLimit: number
}

let warned = false

/**
 * The n8n enquiry assistant's settings, or null when it is off. It is off when the webhook URL is
 * unset, and also (with one warning) when the URL is not http(s) or a secret is missing or shorter
 * than 32 characters, so a half-configured server never sends enquiries anywhere.
 */
export function enquiryAssistantConfig(
  logger?: Payload['logger'],
): EnquiryAssistantConfig | null {
  const webhookUrl = process.env.N8N_ENQUIRY_WEBHOOK_URL?.trim()
  if (!webhookUrl) return null
  const webhookSecret = process.env.N8N_WEBHOOK_SECRET?.trim() ?? ''
  const callbackSecret = process.env.N8N_CALLBACK_SECRET?.trim() ?? ''
  const problem = !/^https?:\/\//.test(webhookUrl)
    ? 'N8N_ENQUIRY_WEBHOOK_URL must start with http:// or https://'
    : webhookSecret.length < MIN_SECRET_LENGTH || callbackSecret.length < MIN_SECRET_LENGTH
      ? `N8N_WEBHOOK_SECRET and N8N_CALLBACK_SECRET need at least ${MIN_SECRET_LENGTH} characters`
      : webhookSecret === callbackSecret
        ? 'N8N_WEBHOOK_SECRET and N8N_CALLBACK_SECRET must differ'
        : null
  if (problem) {
    if (!warned) logger?.warn(`${problem}, so the enquiry assistant stays off.`)
    warned = true
    return null
  }
  const limit = Number.parseInt(process.env.ENQUIRY_DRAFT_DAILY_LIMIT ?? '', 10)
  return {
    webhookUrl,
    webhookSecret,
    callbackSecret,
    dailyLimit: Number.isSafeInteger(limit) && limit >= 0 ? limit : DEFAULT_DAILY_LIMIT,
  }
}
