import { sql } from '@payloadcms/db-postgres'
import { createHmac, randomInt } from 'node:crypto'
import { isIP } from 'node:net'
import type { Payload } from 'payload'

import type { AuthMode } from './policy'

export async function allowAuthRequest(
  payload: Payload,
  mode:
    | AuthMode
    | 'admin-login'
    | 'second-factor'
    | 'account-security'
    | 'account-profile'
    | 'checkout'
    | 'discount-code'
    | 'quote-request'
    | 'contact',
  headers: Headers,
  email?: string,
) {
  const ip = visitorKey(headers)
  const take = (key: string, max: number, seconds: number) =>
    takeRateLimit(payload, `auth-limit:${mode}:${key}`, max, seconds)
  await pruneRateLimits(payload)

  // Narrow limits first: a request already blocked for its IP or email must not use up the
  // site-wide limit, or one client could lock every customer out.
  if (ip && !(await take(`ip:${ip}`, mode === 'login' || mode === 'admin-login' ? 15 : 10, 300))) return false
  const limits = {
    'second-factor': [8, 300],
    'account-security': [10, 900],
    'account-profile': [20, 300],
    checkout: [10, 900],
    'discount-code': [20, 900],
    'quote-request': [5, 3600],
    contact: [4, 900],
  } as const
  if (email && mode !== 'login') {
    const [max, seconds] = mode in limits ? limits[mode as keyof typeof limits] : [4, 900]
    if (!(await take(`email:${email}`, max, seconds))) return false
  }
  return take('all', ip ? 150 : 60, 60)
}

/**
 * The visitor's address from the one header the reverse proxy overwrites, or undefined. A list of
 * addresses is refused: its first entries come from the visitor.
 */
export function trustedClientIp(headers: Headers) {
  const ipHeader = process.env.CUSTOMER_AUTH_IP_HEADER?.trim()
  const suppliedIP = ipHeader ? headers.get(ipHeader)?.trim() : undefined
  return suppliedIP && isIP(suppliedIP) ? suppliedIP : undefined
}

/**
 * What the limits count as one visitor: an IPv4 address, or the /64 network of an IPv6 address.
 * One line gets at least a whole /64, so counting single addresses would limit nobody.
 */
export function visitorKey(headers: Headers) {
  const ip = trustedClientIp(headers)
  if (!ip || isIP(ip) === 4) return ip
  const address = `http://[${ip}]`
  // An address with a zone ("fe80::1%eth0") is local and never a visitor's.
  if (!URL.canParse(address)) return undefined
  const [head, tail] = new URL(address).hostname.slice(1, -1).split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const groups =
    tail === undefined
      ? left
      : [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right]
  // ::ffff:203.0.113.9 is the IPv4 address 203.0.113.9.
  if (groups.slice(0, 5).every((group) => group === '0') && groups[5] === 'ffff') {
    const [high, low] = [parseInt(groups[6], 16), parseInt(groups[7], 16)]
    return [high >> 8, high & 255, low >> 8, low & 255].join('.')
  }
  return `${groups.slice(0, 4).join(':')}::/64`
}

const bucketOf = (payload: Payload, key: string) =>
  createHmac('sha256', payload.secret).update(key).digest('hex')

export async function takeRateLimit(payload: Payload, key: string, max: number, seconds: number) {
  const bucket = bucketOf(payload, key)
  const result = await payload.db.drizzle.execute(sql`
    INSERT INTO rheino_auth.rate_limits AS limits (bucket, attempts, expires_at)
    VALUES (${bucket}, 1, now() + ${seconds} * interval '1 second')
    ON CONFLICT (bucket) DO UPDATE
    SET attempts = CASE WHEN limits.expires_at <= now() THEN 1 ELSE limits.attempts + 1 END,
      expires_at = CASE WHEN limits.expires_at <= now() THEN excluded.expires_at ELSE limits.expires_at END
    WHERE limits.expires_at <= now() OR limits.attempts < ${max}
    RETURNING bucket
  `)
  return result.rows.length === 1
}

/** Forget the attempts counted for `key`, after the right code was given. */
export async function clearRateLimit(payload: Payload, key: string) {
  await payload.db.drizzle.execute(
    sql`DELETE FROM rheino_auth.rate_limits WHERE bucket = ${bucketOf(payload, key)}`,
  )
}

export async function pruneRateLimits(payload: Payload) {
  if (randomInt(100) === 0)
    await payload.db.drizzle.execute(
      sql`DELETE FROM rheino_auth.rate_limits WHERE expires_at <= now()`,
    )
}
