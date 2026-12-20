import { getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import type { Payload } from 'payload'

import { accountLocale, accountMetadata } from '@/components/account/auth-page'
import { PortalMessage, type MessageProject } from '@/components/account/portal-message'
import { PortalShell } from '@/components/account/portal-shell'
import { localizedPath } from '@/i18n/routing'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { contactChannels } from '@/lib/messages/email'
import { MESSAGE_SYSTEM } from '@/lib/messages/lifecycle'
import type { Customer, CustomerMessage } from '@/payload-types'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ locale: string; id: string }> }

export function generateMetadata({ params }: Props) {
  return accountMetadata(params, 'messagesTitle')
}

/** The order or quote request the message is about, if the customer can still open it. */
async function projectOf(
  payload: Payload,
  user: Customer,
  project: CustomerMessage['project'],
): Promise<MessageProject> {
  if (!project) return null
  const id = typeof project.value === 'object' ? project.value.id : project.value
  const t = await getTranslations('Messages')
  if (project.relationTo === 'orders') {
    const order = await payload
      .findByID({
        collection: 'orders',
        id,
        user,
        overrideAccess: false,
        depth: 0,
        select: { number: true },
      })
      .catch(() => null)
    return order
      ? {
          href: `/account/orders/${order.id}`,
          label: t('orderProject', { number: order.number ?? order.id }),
        }
      : null
  }
  const request = await payload
    .findByID({
      collection: 'quote-requests',
      id,
      user,
      overrideAccess: false,
      depth: 0,
      joins: false,
      select: { number: true, projectName: true, serviceTitle: true },
    })
    .catch(() => null)
  if (!request) return null
  return {
    href: `/account/requests/${request.id}`,
    label:
      request.projectName ||
      request.serviceTitle ||
      t('requestProject', { number: request.number ?? request.id }),
  }
}

export default async function AccountMessagePage({ params }: Props) {
  const locale = await accountLocale(params)
  const { id } = await params
  const messageId = Number(id)
  if (!/^\d{1,10}$/.test(id) || !Number.isSafeInteger(messageId)) notFound()
  const session = await getCustomerSession()
  if (!session)
    redirect(
      localizedPath(locale, `/login?next=${encodeURIComponent(`/account/messages/${messageId}`)}`),
    )
  const { payload, user } = session
  // Read as the customer: access control returns only their own sent messages.
  const message = await payload
    .findByID({
      collection: 'customer-messages',
      id: messageId,
      user,
      overrideAccess: false,
      depth: 0,
    })
    .catch(() => null)
  if (!message) notFound()

  // The customer opened it: mark it read once, as the system (customers can't write messages).
  if (!message.readAt) {
    await payload
      .update({
        collection: 'customer-messages',
        id: message.id,
        data: { readAt: new Date().toISOString() },
        overrideAccess: true,
        context: MESSAGE_SYSTEM,
        depth: 0,
      })
      .catch((error: unknown) =>
        payload.logger.warn({ err: error }, `Could not mark message ${message.id} as read`),
      )
  }

  const [project, contact] = await Promise.all([
    projectOf(payload, user, message.project),
    contactChannels(payload, locale),
  ])
  return (
    <PortalShell section="messages" user={user} locale={locale}>
      <PortalMessage message={message} project={project} contact={contact} />
    </PortalShell>
  )
}
