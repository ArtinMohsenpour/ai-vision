import { createHash, timingSafeEqual } from 'node:crypto'

const digest = (value: string) => createHash('sha256').update(value).digest()

/**
 * Constant-time check of `Authorization: Bearer <token>`. Both sides are hashed first, so
 * timingSafeEqual always compares equal-length buffers and the time taken says nothing about the
 * token's length. A different length gives a different digest, so it counts as unequal.
 */
export function bearerMatches(header: string | null, token: string): boolean {
  const given = /^Bearer +(\S+)$/i.exec(header?.trim() ?? '')?.[1] ?? ''
  return timingSafeEqual(digest(given), digest(token))
}

/**
 * The request body as text, or null when it is larger than maxBytes. Counts while reading, because
 * a sender may leave out Content-Length or lie about it.
 */
export async function readBody(
  req: { headers: Headers; body?: ReadableStream<Uint8Array> | null },
  maxBytes: number,
): Promise<string | null> {
  if (Number(req.headers.get('content-length')) > maxBytes) return null
  const reader = req.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBytes) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks).toString('utf8')
}
