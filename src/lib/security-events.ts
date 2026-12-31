/**
 * What the security log records (src/lib/security-log.ts). `alert` also emails the owner, at most
 * once an hour for the same event and account. No imports, so the collection can use it.
 */
export const securityEvents = {
  'admin-login': { label: 'Admin signed in' },
  'admin-login-failed': { label: 'Admin login failed' },
  'admin-locked': { label: 'Admin account locked after wrong passwords', alert: true },
  'admin-codes-paused': { label: 'Too many wrong admin codes', alert: true },
  'admin-factor-on': { label: 'Admin set up an authenticator', alert: true },
  'admin-factor-removed': { label: 'Authenticator of an admin removed', alert: true },
  'admin-created': { label: 'Admin account created', alert: true },
  'admin-deleted': { label: 'Admin account deleted', alert: true },
  'admin-password-changed': { label: 'Admin password changed', alert: true },
  'customer-login-failed': { label: 'Customer login failed' },
  'many-failed-logins': { label: 'More than 50 failed customer logins in an hour', alert: true },
  'customer-password-changed': { label: 'Customer changed the password' },
  'customer-factor-on': { label: 'Customer turned two-step verification on' },
  'customer-factor-off': { label: 'Customer turned two-step verification off' },
  'customer-suspended': { label: 'Customer suspended' },
  'invoice-downloaded': { label: 'Invoice downloaded' },
  'many-downloads': { label: 'Unusually many invoice downloads', alert: true },
  'webhook-rejected': { label: 'Stripe webhook with a wrong signature' },
  'webhook-failed': { label: 'Stripe webhook could not be processed', alert: true },
  'ai-budget-reached': { label: 'Daily limit of the AI chat reached', alert: true },
  'signup-limit-reached': { label: 'Daily limit of new accounts reached', alert: true },
} as const satisfies Record<string, { label: string; alert?: true }>

export type SecurityEventName = keyof typeof securityEvents
