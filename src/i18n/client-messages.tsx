import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import type { ReactNode } from 'react'

import type deMessages from '../../messages/de.json'

export type MessageNamespace = keyof typeof deMessages

/**
 * Hands client components their strings. Without `messages`, NextIntlClientProvider copies every
 * message of the language into each page's HTML (account, billing and shop text on the home
 * page); this passes only the listed namespaces. Locale, formats and time zone are inherited.
 *
 * A nested provider replaces the messages of the one above it, so list every namespace that a
 * client component inside `children` reads with `useTranslations`.
 */
export async function ClientMessages({
  namespaces,
  children,
}: {
  namespaces: readonly MessageNamespace[]
  children: ReactNode
}) {
  const messages = await getMessages()
  return (
    <NextIntlClientProvider
      messages={Object.fromEntries(namespaces.map((namespace) => [namespace, messages[namespace]]))}
    >
      {children}
    </NextIntlClientProvider>
  )
}
