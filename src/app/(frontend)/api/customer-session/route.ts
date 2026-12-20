import { getCustomerSession } from '@/lib/customer-auth/session'
import { unreadMessageCount } from '@/lib/messages/unread'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getCustomerSession()
  const unreadMessages = session
    ? await unreadMessageCount(session.payload, session.user).catch(() => 0)
    : 0
  return Response.json(
    { authenticated: Boolean(session), unreadMessages },
    {
      headers: {
        'Cache-Control': 'private, no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    },
  )
}
