import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto'
import { Secret, TOTP } from 'otpauth'
import QRCode from 'qrcode'

/*
 * Authenticator codes (TOTP) and recovery codes, shared by customer and admin accounts. `owner`
 * names the account a value belongs to: the customer's ID, or `admin:<id>`. It is part of every
 * encrypted value and hash, so one account's value never works for another.
 */

const PERIOD = 30
const RECOVERY_CODES = 8

const encryptionKey = (secret: string) =>
  createHmac('sha256', secret).update('rheino-mfa-encryption-v1').digest()

export function encryptFor(secret: string, owner: string, text: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(secret), iv)
  cipher.setAAD(Buffer.from(owner))
  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url')
}

/** Throws when the value was changed, belongs to another account or uses another PAYLOAD_SECRET. */
export function decryptFor(secret: string, owner: string, value: string) {
  const data = Buffer.from(value, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(secret), data.subarray(0, 12), {
    authTagLength: 16,
  })
  decipher.setAAD(Buffer.from(owner))
  decipher.setAuthTag(data.subarray(12, 28))
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8')
}

const authenticator = (secret: Secret, label = '', issuer = 'Rheino') =>
  new TOTP({ issuer, label, secret, period: PERIOD, digits: 6, algorithm: 'SHA1' })

/** A new secret with the QR code and the key to type in by hand. */
export async function newAuthenticator(label: string, issuer?: string) {
  const secret = new Secret({ size: 20 })
  const qr = await QRCode.toDataURL(authenticator(secret, label, issuer).toString(), {
    width: 224,
    margin: 3,
    errorCorrectionLevel: 'M',
  })
  return { key: secret.base32, qr }
}

/** The time step a code is valid for (now, one before or one after), or null. */
export function matchingStep(secret: string, code: string, timestamp = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null
  const delta = authenticator(Secret.fromBase32(secret)).validate({
    token: code,
    timestamp,
    window: 1,
  })
  return delta === null ? null : Math.floor(timestamp / (PERIOD * 1000)) + delta
}

const recoveryHash = (secret: string, owner: string, code: string) =>
  createHmac('sha256', secret).update(`rheino-mfa-recovery-v1:${owner}:${code}`).digest('hex')

/** Single-use codes for a lost phone: shown once, only their hashes are stored. */
export function newRecoveryCodes(secret: string, owner: string) {
  const codes = Array.from({ length: RECOVERY_CODES }, () => randomBytes(10).toString('hex'))
  return {
    codes: codes.map((value) => value.match(/.{4}/g)!.join('-')),
    hashes: codes.map((value) => recoveryHash(secret, owner, value)),
  }
}

/** The stored hash this recovery code matches, or null. */
export function matchingRecoveryHash(
  secret: string,
  owner: string,
  input: string,
  stored: readonly string[],
) {
  const code = input.replaceAll('-', '').toLowerCase()
  if (!/^[a-f0-9]{20}$/.test(code)) return null
  const hash = Buffer.from(recoveryHash(secret, owner, code), 'hex')
  return stored.find((entry) => timingSafeEqual(Buffer.from(entry, 'hex'), hash)) ?? null
}
