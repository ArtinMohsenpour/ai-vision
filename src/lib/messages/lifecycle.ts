import { after } from 'next/server'
import {
  ValidationError,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type Payload,
  type PayloadRequest,
} from 'payload'

import { customerRequest } from '@/lib/customer-auth/request'
import type { CustomerMessage } from '@/payload-types'
import { sendMessageEmail } from './email'

/** Context of writes by the system itself (emailedAt, readAt): they skip the send logic. */
export const MESSAGE_SYSTEM = { messageSystem: true } as const

const refuse = (path: string, message: string) =>
  new ValidationError({ collection: 'customer-messages', errors: [{ path, message }] })

/** Fields the customer was sent: kept as stored once the message is sent, whoever writes. */
const lockedOnceSent = [
  'customer',
  'project',
  'locale',
  'subject',
  'body',
  'link',
  'sentAt',
] as const
/** Set only by the system. */
const systemFields = ['sentAt', 'emailedAt', 'readAt'] as const

const idOf = (value: unknown): number | string | null => {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'object' && 'id' in value) return (value as { id: number | string }).id
  return value as number | string
}

type ProjectValue = CustomerMessage['project']

/** The customer id of the order or quote request chosen as the project, or null. */
async function projectCustomer(req: PayloadRequest, project: ProjectValue) {
  if (!project) return { found: false, customer: null }
  const id = idOf(project.value)
  if (id === null) return { found: false, customer: null }
  const doc = await req.payload.findByID({
    collection: project.relationTo,
    id,
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
    select: { customer: true },
    req,
  })
  return { found: Boolean(doc), customer: doc ? idOf(doc.customer) : null }
}

/**
 * Draft → sent, once. Sending checks that the customer can read the portal (verified, not
 * suspended) and that the project is theirs, and stamps `sentAt`. A sent message keeps what the
 * customer was sent; only the system writes `sentAt`, `emailedAt` and `readAt`.
 */
export const messageBeforeChange: CollectionBeforeChangeHook<CustomerMessage> = async ({
  data,
  originalDoc,
  req,
  context,
}) => {
  if (context.messageSystem === true) return data
  const stored = originalDoc as CustomerMessage | undefined
  const from = stored?.status ?? 'draft'
  const to = data.status ?? from

  for (const field of systemFields)
    (data as Record<string, unknown>)[field] = stored?.[field] ?? null

  if (from === 'sent') {
    if (to !== 'sent') throw refuse('status', 'A sent message cannot go back to draft.')
    for (const field of lockedOnceSent)
      (data as Record<string, unknown>)[field] = stored?.[field] ?? null
    return data
  }

  const customerId = idOf(data.customer ?? stored?.customer)
  if (customerId === null) throw refuse('customer', 'Choose a customer.')
  const project = data.project === undefined ? stored?.project : data.project
  if (project) {
    const owner = await projectCustomer(req, project)
    if (!owner.found) throw refuse('project', 'The chosen project no longer exists.')
    if (String(owner.customer) !== String(customerId))
      throw refuse('project', 'Choose a project of this customer.')
  }

  if (to === 'sent') {
    const customer = await req.payload.findByID({
      collection: 'customers',
      id: customerId,
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
      select: { _verified: true, suspended: true },
      req,
    })
    if (!customer) throw refuse('customer', 'The customer no longer exists.')
    if (customer._verified !== true)
      throw refuse(
        'status',
        'The customer has not confirmed their email address yet. Send the message once they have.',
      )
    if (customer.suspended)
      throw refuse('status', 'The customer is suspended. Messages cannot be sent.')
    data.sentAt = new Date().toISOString()
  }
  return data
}

/** Messages whose email is being sent by this process, so two quick saves never send twice. */
const sending = new Set<string>()

/**
 * Emails a sent message to its customer and stamps `emailedAt`. Returns false when the email
 * failed (logged; `emailedAt` stays empty) or is already being sent. With `req` it runs in that
 * request's transaction.
 */
export async function emailMessage(
  payload: Payload,
  message: CustomerMessage,
  req?: PayloadRequest,
): Promise<boolean> {
  const key = String(message.id)
  if (sending.has(key)) return false
  sending.add(key)
  // Passing `context` with `req` replaces `req.context`; the outer operation gets its own back.
  const outerContext = req?.context
  try {
    const customer = await payload.findByID({
      collection: 'customers',
      id: idOf(message.customer)!,
      depth: 0,
      overrideAccess: true,
      select: { email: true, firstName: true },
      req,
    })
    await sendMessageEmail(payload, message, customer, req)
    await payload.update({
      collection: 'customer-messages',
      id: message.id,
      data: { emailedAt: new Date().toISOString() },
      overrideAccess: true,
      context: MESSAGE_SYSTEM,
      req,
    })
    return true
  } catch (error) {
    payload.logger.error({ err: error }, `Could not email customer message ${message.id}`)
    return false
  } finally {
    if (req && outerContext) req.context = outerContext
    sending.delete(key)
  }
}

/**
 * Emails a message when it is sent, after the save commits (the admin can send a failed email
 * again from the status field). Outside a Next.js request (tests, scripts) it runs right away on
 * the same request.
 */
export const messageAfterChange: CollectionAfterChangeHook<CustomerMessage> = async ({
  doc,
  req,
  context,
}) => {
  if (context.messageSystem === true || doc.status !== 'sent' || doc.emailedAt) return doc
  try {
    after(() => emailMessage(req.payload, doc).then(() => undefined))
  } catch {
    await emailMessage(req.payload, doc, req)
  }
  return doc
}

/**
 * `POST /api/customer-messages/:id/email`: the admin sends the email of a sent message again
 * after it failed. Never sends twice: a message with `emailedAt` is left alone.
 */
export async function resendMessageEmail(req: PayloadRequest): Promise<Response> {
  const fail = (error: string, status: number) => Response.json({ error }, { status })
  if (req.user?.collection !== 'users') return fail('Sign in to the CMS.', 403)
  if (!(await customerRequest())) return fail('Open the CMS on its configured address.', 403)
  const id = Number(req.routeParams?.id)
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2_147_483_647)
    return fail('Message not found.', 404)
  const message = await req.payload.findByID({
    collection: 'customer-messages',
    id,
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
  })
  if (!message) return fail('Message not found.', 404)
  if (message.status !== 'sent') return fail('Send the message first.', 400)
  if (message.emailedAt) return Response.json({ emailed: true })
  if (!(await emailMessage(req.payload, message)))
    return fail('The email could not be sent. Check the email settings and try again.', 502)
  return Response.json({ emailed: true })
}
