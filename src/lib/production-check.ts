/** Shortest secret the server accepts, e.g. `openssl rand -hex 32` (64 characters). */
export const MIN_SECRET_LENGTH = 32

type Environment = Record<string, string | undefined>

const isLocal = (hostname: string) =>
  ['localhost', '127.0.0.1', '[::1]'].includes(hostname) || hostname.endsWith('.localhost')

/**
 * Settings without which the production server must not run (`errors`) and settings that leave a
 * protection weaker than intended (`warnings`). Messages name the variable, never its value.
 */
export function productionProblems(env: Environment): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const secret = env.PAYLOAD_SECRET?.trim() ?? ''
  if (!secret) errors.push('PAYLOAD_SECRET is missing. It signs every login.')
  else if (secret.length < MIN_SECRET_LENGTH || new Set(secret).size < 8)
    errors.push(
      `PAYLOAD_SECRET is too weak. Use at least ${MIN_SECRET_LENGTH} random characters (openssl rand -hex 32).`,
    )
  const database = env.DATABASE_URL?.trim() ?? ''
  if (!database) errors.push('DATABASE_URL is missing.')
  else if (URL.canParse(database)) {
    const { hostname, searchParams } = new URL(database)
    // A container name such as "postgres" has no dot: that traffic never leaves the server.
    const remote = hostname.includes('.') && !isLocal(hostname)
    if (remote && !['require', 'verify-ca', 'verify-full'].includes(searchParams.get('sslmode') ?? ''))
      warnings.push('DATABASE_URL has no sslmode=require, so the connection may be unencrypted.')
  }

  const url = env.NEXT_PUBLIC_SERVER_URL?.trim() ?? ''
  if (!URL.canParse(url)) errors.push('NEXT_PUBLIC_SERVER_URL must be the full address of the site.')
  else {
    const { protocol, hostname, username, password } = new URL(url)
    if (username || password) errors.push('NEXT_PUBLIC_SERVER_URL must not contain a login.')
    if (protocol !== 'https:' && !isLocal(hostname))
      errors.push('NEXT_PUBLIC_SERVER_URL must start with https://.')
  }

  if (!env.CUSTOMER_AUTH_IP_HEADER?.trim())
    warnings.push(
      'CUSTOMER_AUTH_IP_HEADER is not set, so login, chat and forms are limited for all visitors together, not per visitor.',
    )
  return { errors, warnings }
}

/** Ends the process on an error. Throwing would leave a running server that answers nothing. */
export function checkProduction() {
  const { errors, warnings } = productionProblems(process.env)
  for (const warning of warnings) console.warn(`Security: ${warning}`)
  if (!errors.length) return
  for (const error of errors) console.error(`The server refuses to start: ${error}`)
  process.exit(1)
}
