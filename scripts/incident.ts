/**
 * Emergency steps (docs/incident-response.md). Uses DATABASE_URL and PAYLOAD_SECRET of the
 * environment it runs in.
 *
 *   pnpm payload run scripts/incident.ts sign-everybody-out
 *   pnpm payload run scripts/incident.ts remove-all-second-factors     after changing PAYLOAD_SECRET
 *   pnpm payload run scripts/incident.ts remove-customer-second-factor <email>
 *   pnpm payload run scripts/incident.ts activity <"admin 3" or "customer 12"> [days]
 *     What the account did, from the security log: logins, changes, downloaded invoices.
 */
import config from '@payload-config'
import { getPayload } from 'payload'

import { removeSecondFactors, signEverybodyOut } from '../src/lib/incident'

const [command, target, days = '90'] = process.argv.slice(2).filter((arg) => arg !== '--')
const payload = await getPayload({ config })
let done = true
if (command === 'sign-everybody-out') console.log('Sessions ended:', await signEverybodyOut(payload))
else if (command === 'remove-all-second-factors') {
  await signEverybodyOut(payload)
  console.log('Authenticators removed:', await removeSecondFactors(payload))
} else if (command === 'remove-customer-second-factor' && target) {
  const { docs } = await payload.find({
    collection: 'customers',
    where: { email: { equals: target.trim().toLowerCase() } },
    limit: 1,
    depth: 0,
    joins: false,
  })
  if (docs[0]) console.log('Authenticators removed:', await removeSecondFactors(payload, docs[0].id))
  else done = false
} else if (command === 'activity' && target) {
  const since = new Date(Date.now() - Number(days) * 86_400_000)
  const { docs } = await payload.find({
    collection: 'security-events',
    where: {
      and: [
        { createdAt: { greater_than: since.toISOString() } },
        { or: [{ account: { equals: target } }, { detail: { equals: `by ${target}` } }] },
      ],
    },
    sort: 'createdAt',
    pagination: false,
  })
  for (const { createdAt, event, account, detail, visitor } of docs)
    console.log([createdAt, event, account, detail, visitor].map((value) => value ?? '-').join('  '))
  console.log(`${docs.length} entries`)
} else done = false
if (!done) console.error('Unknown command or account. See the top of scripts/incident.ts.')
process.exit(done ? 0 : 1)
