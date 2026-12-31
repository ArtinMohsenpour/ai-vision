/**
 * Answers privacy requests (docs/security.md, "Customer data"):
 *
 *   pnpm payload run scripts/customer-data.ts export <email>
 *     Writes everything stored about the address to private/exports/ (git-ignored).
 *   pnpm payload run scripts/customer-data.ts erase <email>
 *     Shows what would be deleted. Add the word `confirm` to delete it. Records that must be kept for 8 years
 *     stay, and the command says so.
 */
import config from '@payload-config'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { getPayload } from 'payload'

import { eraseCustomerData, exportCustomerData } from '../src/lib/privacy/customer-data'

const args = process.argv.slice(2).filter((arg) => arg !== '--')
const [command, email] = args
const payload = await getPayload({ config })
const count = (data: object) =>
  Object.entries(data)
    .filter(([, value]) => Array.isArray(value) && value.length)
    .map(([name, value]) => `${name}: ${(value as unknown[]).length}`)
    .join(', ') || 'nothing else'

let done = true
if (command === 'export' && email?.includes('@')) {
  const data = await exportCustomerData(payload, email)
  const folder = path.resolve('private/exports')
  await mkdir(folder, { recursive: true, mode: 0o700 })
  const file = path.join(folder, `customer-data-${Date.now()}.json`)
  await writeFile(file, JSON.stringify(data, null, 2), { mode: 0o600 })
  console.log(`Account: ${data.account ? 'yes' : 'no'}; ${count(data)}\nWritten to ${file}`)
  console.log('Add from Stripe: the customer record and payments. Delete the file after sending it.')
} else if (command === 'erase' && email?.includes('@') && args[2] !== 'confirm') {
  const data = await exportCustomerData(payload, email)
  console.log(`Account: ${data.account ? 'yes' : 'no'}; ${count(data)}`)
  console.log('Nothing was deleted. Run the command again with the word "confirm" at the end to delete.')
} else if (command === 'erase' && email?.includes('@')) {
  const { enquiries, account, reason } = await eraseCustomerData(payload, email)
  console.log(`Contact enquiries deleted: ${enquiries}. Account: ${account}${reason ? `. ${reason}` : ''}`)
  console.log(
    'Still to do by hand: Stripe (customer, where no payment must be kept), the mailbox, Brevo contacts and logs.',
  )
} else {
  console.error('Usage: export <email> | erase <email> [confirm]')
  done = false
}
process.exit(done ? 0 : 1)
