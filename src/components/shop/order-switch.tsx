import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { orderPath, quotePath } from '@/lib/pages'

/**
 * The two buttons under the heading of the order page and the quote form: "Choose a package"
 * and "Request a quote". Plain links; the current page is marked. Shown only while the service
 * can be ordered online (otherwise /order leads to the quote form anyway).
 */
export function OrderSwitch({ slug, current }: { slug: string; current: 'order' | 'quote' }) {
  const t = useTranslations('Shop')
  const items = [
    { key: 'order', href: orderPath(slug), label: t('choosePackage') },
    { key: 'quote', href: quotePath(slug), label: t('requestQuote') },
  ] as const
  return (
    <nav aria-label={t('orderSwitchLabel')} className="mt-5">
      <ul className="inline-grid max-w-full grid-cols-2 gap-1 rounded-full border border-border bg-surface p-1 text-sm font-semibold">
        {items.map((item) => {
          const active = item.key === current
          return (
            <li key={item.key} className="min-w-0">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-10 items-center justify-center rounded-full px-4 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none sm:px-5 ${
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted hover:bg-chip hover:text-foreground'
                }`}
              >
                {item.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
