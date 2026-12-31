import type { UIFieldServerComponent } from 'payload'

import { adminFactorEnabled } from '@/lib/admin-auth/second-factor'
import { SecondFactorReset } from './second-factor-reset'

/** Admin users: whether the account has an authenticator, and removing it for a new phone. */
const SecondFactor: UIFieldServerComponent = async ({ id, payload, user }) => {
  if (!id || user?.collection !== 'users') return null
  const [enabled, ownEnabled] = await Promise.all([
    adminFactorEnabled(payload, Number(id)),
    adminFactorEnabled(payload, Number(user.id)),
  ])
  return (
    <SecondFactorReset
      id={Number(id)}
      enabled={enabled}
      askCode={ownEnabled}
      own={String(user.id) === String(id)}
    />
  )
}

export default SecondFactor
