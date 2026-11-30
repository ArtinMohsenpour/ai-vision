import { sql } from '@payloadcms/db-postgres'
import { convertLexicalToHTML } from '@payloadcms/richtext-lexical/html'
import type { PayloadRequest } from 'payload'

import { isAdmin } from '@/access'
import { customerMailAvailable } from '@/lib/customer-auth/email'
import { customerRequest } from '@/lib/customer-auth/request'
import { authDatabase, authTransaction } from '@/lib/customer-auth/transaction'
import { contactEmail, enquiryReplySubject } from './contact'
import { defaultReplySender, replyHasPlaceholders, replySenders, replyText } from './reply-content'

export async function lockSubmission(req: PayloadRequest, id: number | string) {
  await authDatabase(req).execute(sql`SELECT id FROM form_submissions WHERE id = ${id} FOR UPDATE`)
}

const fail = (error: string, status: number) => Response.json({ error }, { status })

export async function replyToSubmission(req: PayloadRequest): Promise<Response> {
  if (!isAdmin({ req })) return fail('Sign in to the CMS to reply.', 403)
  const id = Number(req.routeParams?.id)
  const method = req.routeParams?.method
  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    id > 2_147_483_647 ||
    (method !== 'email' && method !== 'external')
  )
    return fail('Submission or reply method not found.', 404)

  try {
    if (!(await customerRequest()))
      return fail('Open the CMS on its configured address to reply.', 403)
    const input = await req.json?.()
    if (typeof input?.updatedAt !== 'string') return fail('Save your reply first.', 400)
    return await authTransaction(req.payload, async (transaction) => {
      await lockSubmission(transaction, id)
      const submission = await req.payload.findByID({
        collection: 'form-submissions',
        id,
        disableErrors: true,
        req: transaction,
      })
      if (!submission) return fail('Submission not found.', 404)
      if (input.updatedAt !== submission.updatedAt)
        return fail('This enquiry changed. Refresh it and review the reply before sending.', 409)
      const text = replyText(submission.reply)
      if (!submission.reply || !text) return fail('Save your reply first.', 400)
      const subject = submission.replySubject?.trim() || enquiryReplySubject(submission.locale)
      if (subject.length > 160 || /[\r\n]/.test(subject))
        return fail('Use a single line for the email subject.', 400)
      if (replyHasPlaceholders(text) || replyHasPlaceholders(subject))
        return fail('Fill in the template placeholders before sending.', 400)
      const from = submission.replyFrom || defaultReplySender
      if (!replySenders.includes(from)) return fail('Choose a Rheino sender address.', 400)

      if (method === 'email') {
        if (!customerMailAvailable)
          return fail(
            'Email delivery is unavailable. Open your email app to send the saved reply.',
            503,
          )
        const to = contactEmail(submission.email)
        if (!to) return fail('This submission has an invalid email address.', 400)
        const html = convertLexicalToHTML({
          data: submission.reply,
          disableContainer: true,
          converters: ({ defaultConverters }) => ({
            paragraph: defaultConverters.paragraph,
            heading: defaultConverters.heading,
            text: defaultConverters.text,
            linebreak: defaultConverters.linebreak,
            list: defaultConverters.list,
            listitem: defaultConverters.listitem,
            link: defaultConverters.link,
            autolink: defaultConverters.autolink,
          }),
        })
        await req.payload.sendEmail({ from, to, subject, text, html })
      }

      const sentAt = new Date().toISOString()
      await req.payload.update({
        collection: 'form-submissions',
        id,
        data: {
          status: method === 'email' ? 'sent' : 'external',
          repliedAt: sentAt,
          reply: null,
          replySubject: null,
          replyHistory: [
            ...(submission.replyHistory ?? []),
            { from, subject, body: text, sentAt, method },
          ],
        },
        req: transaction,
      })
      return Response.json({ ok: true })
    })
  } catch {
    req.payload.logger.error(`Could not record contact reply for submission ${id}`)
    return fail('Could not confirm your reply. Check email delivery before trying again.', 502)
  }
}
