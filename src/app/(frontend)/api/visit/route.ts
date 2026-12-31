import config from '@payload-config'
import { after } from 'next/server'
import { getPayload } from 'payload'

import { takeRateLimit, visitorKey } from '@/lib/customer-auth/rate-limit'
import { readBody } from '@/lib/http/bearer'
import { sendToUmami, umamiMessage, visitSchema } from '@/lib/statistics/visit'

const MAX_LENGTH = 4000
const done = () => new Response(null, { status: 204 })

/** Receives the website's own visit message and passes a reduced copy on to Umami. */
export async function POST(request: Request) {
  // Browsers set this header themselves; other websites cannot report visits for ours.
  if (request.headers.get('sec-fetch-site') !== 'same-origin')
    return new Response(null, { status: 403 })
  const text = await readBody(request, MAX_LENGTH)
  if (text === null) return new Response(null, { status: 413 })

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return new Response(null, { status: 400 })
  }
  const visit = visitSchema.safeParse(body)
  if (!visit.success) return new Response(null, { status: 400 })

  const message = umamiMessage(
    visit.data,
    request.headers,
    process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000',
  )
  // After the response, so a slow Umami never slows the website down.
  if (message)
    after(async () => {
      try {
        // Made-up visits must not distort the statistics or use up Umami's quota.
        const payload = await getPayload({ config })
        const visitor = visitorKey(request.headers)
        if (visitor && !(await takeRateLimit(payload, `visit:${visitor}`, 120, 600))) return
        if (!(await takeRateLimit(payload, 'visit:all', 600, 60))) return
        await sendToUmami(message)
      } catch (error) {
        console.error(
          'Visit could not be sent to Umami:',
          error instanceof Error ? error.message : error,
        )
      }
    })
  return done()
}
