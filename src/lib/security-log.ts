import { randomInt } from 'node:crypto'
import type { Payload } from 'payload'

import { accountOrigin, customerMailAvailable } from '@/lib/customer-auth/email'
import { takeRateLimit, trustedClientIp } from '@/lib/customer-auth/rate-limit'
import { readShopSettings } from '@/lib/shop/config'
import { deferAfterCommit } from '@/lib/shop/defer'
import { shortenIp } from '@/lib/statistics/visit'
import { securityEvents, type SecurityEventName } from './security-events'

const KEEP_DAYS = 90
/** An attack must not fill the database: the rest of the hour shows only in the server log. */
const MAX_PER_HOUR = 500

type Details = {
  /** For example `admin 3` or `customer 12`, never an email address. */
  account?: string
  detail?: string
  headers?: Headers
}

/** Emails the owner (Shop settings → notification address). Silent without mail or an address. */
async function alertOwner(payload: Payload, event: SecurityEventName, details: Details) {
  if (!customerMailAvailable) return
  const { orderNotificationEmail } = await readShopSettings(payload)
  if (!orderNotificationEmail) return
  const log = new URL('/admin/collections/security-events', accountOrigin(null)).href
  const lines = [
    securityEvents[event].label + '.',
    [details.account && `Account: ${details.account}`, details.detail].filter(Boolean).join('\n'),
    `Security log: ${log}`,
    'If you did not expect this, follow docs/incident-response.md.',
  ].filter(Boolean)
  await payload.sendEmail({
    to: orderNotificationEmail,
    subject: `Rheino – Security: ${securityEvents[event].label}`,
    text: lines.join('\n\n'),
  })
}

async function record(payload: Payload, event: SecurityEventName, details: Details) {
  try {
    const { account, detail, headers } = details
    payload.logger.info({ securityEvent: event, account }, securityEvents[event].label)
    if (!(await takeRateLimit(payload, `security-log:${event}`, MAX_PER_HOUR, 3600))) return
    await payload.create({
      collection: 'security-events',
      data: {
        event,
        account,
        detail: detail?.slice(0, 200),
        visitor: headers && shortenIp(trustedClientIp(headers)),
      },
      depth: 0,
      overrideAccess: true,
    })
    if (randomInt(50) === 0) await deleteOldSecurityEvents(payload)
    if (
      'alert' in securityEvents[event] &&
      (await takeRateLimit(payload, `security-alert:${event}:${account ?? ''}`, 1, 3600))
    )
      await alertOwner(payload, event, details)
  } catch (error) {
    payload.logger.error({ err: error, securityEvent: event }, 'Security event was not recorded')
  }
}

export async function deleteOldSecurityEvents(payload: Payload, now = new Date()) {
  await payload.delete({
    collection: 'security-events',
    where: {
      createdAt: { less_than: new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString() },
    },
    overrideAccess: true,
  })
}

/** Records an event after the response. Never fails or slows the action it belongs to. */
export function noteSecurityEvent(
  payload: Payload,
  event: SecurityEventName,
  details: Details = {},
): Promise<void> {
  return deferAfterCommit(() => record(payload, event, details), payload.logger)
}

/** One failed customer login; many in an hour, whatever the account, are reported once. */
export async function noteFailedCustomerLogin(payload: Payload, headers: Headers) {
  await noteSecurityEvent(payload, 'customer-login-failed', { headers })
  if (!(await takeRateLimit(payload, 'security:failed-logins', 50, 3600)))
    await noteSecurityEvent(payload, 'many-failed-logins')
}
