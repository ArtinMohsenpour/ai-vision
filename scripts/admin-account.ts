/**
 * Admin accounts from the server's command line, for what /admin can't do by itself:
 *
 *   pnpm payload run scripts/admin-account.ts create <email> <first name> <last name>
 *     Creates an admin, above all the first one of a new production database (the website never
 *     offers that to visitors). Reads the password from ADMIN_PASSWORD.
 *   pnpm payload run scripts/admin-account.ts reset-second-factor <email>
 *     Removes the authenticator of an admin without phone and recovery codes and ends their
 *     sessions. Their next login sets up a new one.
 *
 * Uses DATABASE_URL and PAYLOAD_SECRET of the environment it runs in.
 */
import config from '@payload-config'
import { getPayload } from 'payload'

import { removeAdminFactor } from '../src/lib/admin-auth/second-factor'
import { authTransaction } from '../src/lib/customer-auth/transaction'

// `payload run` removes its own arguments and the script path.
const [command, email, firstName, lastName] = process.argv.slice(2).filter((arg) => arg !== '--')

const payload = await getPayload({ config })
let done = false
if (command === 'create' && email && firstName && lastName && process.env.ADMIN_PASSWORD) {
  const user = await payload.create({
    collection: 'users',
    data: { email, password: process.env.ADMIN_PASSWORD, firstName, lastName },
  })
  payload.logger.info(`Created the admin ${user.email}. Sign in at /admin to set up two-factor login.`)
  done = true
} else if (command === 'reset-second-factor' && email) {
  const { docs } = await payload.find({
    collection: 'users',
    where: { email: { equals: email.trim().toLowerCase() } },
    limit: 1,
    depth: 0,
  })
  if (docs[0]) {
    await authTransaction(payload, (_, db) => removeAdminFactor(db, docs[0].id))
    payload.logger.info(`Removed the authenticator of ${docs[0].email}.`)
    done = true
  } else payload.logger.error('No admin has this email address.')
} else
  payload.logger.error(
    'Usage: create <email> <first name> <last name> (password in ADMIN_PASSWORD), or reset-second-factor <email>',
  )
process.exit(done ? 0 : 1)
