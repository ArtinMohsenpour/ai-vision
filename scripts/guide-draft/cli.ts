import { readFile } from 'node:fs/promises'

import { parseDraftFile } from './parse'

const DEFAULT_TARGET = 'http://localhost:3000'
const USAGE = 'Usage: pnpm guide:draft <file> [--target <origin>]'
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
// The endpoint needs at least 32 characters. Printable ASCII without spaces also keeps a value with
// a line break or NUL out of the header, where Node's error message would repeat the whole token.
const TOKEN = /^[\x21-\x7E]{32,}$/

export type CliDeps = {
  fetch: typeof fetch
  log: (line: string) => void
  error: (line: string) => void
}

function parseArgs(args: string[]) {
  let file: string | undefined
  let target: string | undefined
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]
    if (arg === '--target') target = args[++index]
    else if (arg.startsWith('--target=')) target = arg.slice('--target='.length)
    else if (!arg.startsWith('-') && !file) file = arg
    else throw new Error(`Unexpected argument "${arg}".\n${USAGE}`)
  }
  if (!file) throw new Error(USAGE)
  if (target === '') throw new Error(`--target needs an origin.\n${USAGE}`)
  return { file, target }
}

/** Only an origin. Plain http only for this machine, so the token never crosses a network unencrypted. */
function targetOrigin(value: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(
      `The target "${value}" is not a URL. Use an origin such as https://example.com.`,
    )
  }
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password)
    throw new Error(`The target "${value}" must be an origin only, such as https://example.com.`)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)))
    throw new Error(`The target "${value}" must use https:// (plain http only for localhost).`)
  return url.origin
}

/** The token from the environment. The errors never contain the value or its length. */
function draftToken(value: string | undefined): string {
  const token = value?.trim()
  if (!token)
    throw new Error('Set GUIDE_DRAFT_TOKEN in .env (the same value as on the target site).')
  if (!TOKEN.test(token))
    throw new Error(
      'GUIDE_DRAFT_TOKEN must be at least 32 printable characters without spaces or line breaks, ' +
        'such as the output of `openssl rand -hex 32`, and the same value as on the target site.',
    )
  return token
}

/** Removes the token from text before it is printed. */
const withoutToken = (text: string, token: string | undefined) =>
  token ? text.split(token).join('[token]') : text

/** Runs `guide:draft` and returns the exit code. Nothing it prints contains the token. */
export async function runGuideDraft(
  args: string[],
  env: Record<string, string | undefined>,
  deps: CliDeps = {
    fetch: (input, init) => fetch(input, init),
    log: (line) => console.log(line),
    error: (line) => console.error(line),
  },
): Promise<number> {
  let token: string | undefined
  try {
    const { file, target } = parseArgs(args)
    const origin = targetOrigin(target ?? (env.RHEINO_DRAFT_TARGET?.trim() || DEFAULT_TARGET))
    token = draftToken(env.GUIDE_DRAFT_TOKEN)

    const draft = parseDraftFile(await readFile(file, 'utf8'))
    const response = await deps.fetch(`${origin}/api/guides/draft`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
      // Never resend the token somewhere else.
      redirect: 'error',
      signal: AbortSignal.timeout(60_000),
    })
    const result = (await response.json().catch(() => null)) as {
      adminUrl?: string
      error?: string
      issues?: string[]
    } | null

    if (response.status === 201 && result?.adminUrl) {
      deps.log(withoutToken(`Draft saved (unpublished): ${result.adminUrl}`, token))
      return 0
    }
    const details = result?.issues?.length ? `\n- ${result.issues.join('\n- ')}` : ''
    const reason =
      response.status === 404
        ? 'the draft endpoint is off (GUIDE_DRAFT_TOKEN on the target is unset or too short) or missing'
        : (result?.error ?? response.statusText)
    throw new Error(`The target answered ${response.status}: ${reason}${details}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const cause =
      error instanceof Error && error.cause instanceof Error ? ` (${error.cause.message})` : ''
    deps.error(withoutToken(`${message}${cause}`, token))
    return 1
  }
}
