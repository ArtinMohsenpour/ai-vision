import { getTranslations } from 'next-intl/server'

import { contactEmail, telegramUsername, telephoneHref, whatsappNumber } from '@/lib/website/contact'
import type { Footer } from '@/payload-types'
import { BrandIcon } from './brand-marks'
import { SiteIcon } from './site-icon'

export async function ContactDetails({ contact }: { contact: Footer['contact'] }) {
  const t = await getTranslations('Contact')
  const email = contactEmail(contact?.email)
  const phone = contact?.phone?.trim()
  const phoneLink = telephoneHref(phone)
  const whatsapp = whatsappNumber()
  const whatsappLink = whatsapp && `https://wa.me/${whatsapp.slice(1)}`
  const telegram = telegramUsername()
  const address = contact?.address?.trim()
  const channels = [
    {
      label: 'email',
      icon: 'mail',
      value: email,
      href: email && `mailto:${encodeURIComponent(email).replace('%40', '@')}`,
    },
    // Shown only once a number is entered in the footer settings: until then nobody takes calls.
    ...(phoneLink ? [{ label: 'phone', icon: 'mobile', value: phone, href: phoneLink } as const] : []),
    {
      label: 'whatsapp',
      icon: 'whatsapp',
      value: whatsappLink ? whatsapp : undefined,
      href: whatsappLink,
    },
    {
      label: 'telegram',
      icon: 'telegram',
      value: telegram && `@${telegram}`,
      href: telegram && `https://t.me/${telegram}`,
    },
    { label: 'address', icon: 'location', value: address },
  ] as const

  return (
    <section
      aria-labelledby="contact-details-heading"
      className="min-w-0 rounded-3xl border border-border bg-tint p-5 shadow-card sm:p-7"
    >
      <h2 id="contact-details-heading" className="text-xl font-semibold tracking-tight">
        {t('detailsTitle')}
      </h2>
      <dl className="mt-5 divide-y divide-border border-y border-border">
        {channels.map(({ label, icon, value, ...channel }) => {
          const href = 'href' in channel ? channel.href : undefined
          return (
            <div key={label} className="relative py-4 pl-13">
              <dt className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-muted">
                <span
                  aria-hidden="true"
                  className="absolute top-4 left-0 grid size-10 place-items-center rounded-xl border border-border bg-chip text-primary"
                >
                  {icon === 'whatsapp' || icon === 'telegram' ? (
                    <BrandIcon brand={icon} size={19} />
                  ) : (
                    <SiteIcon name={icon} size={19} />
                  )}
                </span>
                <span>{t(`channels.${label}`)}</span>
                {!value && (
                  <span className="rounded-full border border-border px-2 text-xs font-normal leading-5">
                    {t('sample')}
                  </span>
                )}
              </dt>
              <dd className="mt-0.5 wrap-anywhere whitespace-pre-line text-[0.95rem] leading-relaxed">
                {href ? (
                  <a
                    className="inline-flex items-center gap-1.5 rounded-sm font-medium hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                    href={href}
                  >
                    <span className="min-w-0">{value}</span>
                    <span className="shrink-0">
                      <SiteIcon name="launch" size={14} />
                    </span>
                  </a>
                ) : (
                  value || (label !== 'phone' && t(`samples.${label}`))
                )}
              </dd>
            </div>
          )
        })}
      </dl>
      {!phoneLink && (
        <p className="mt-5 flex items-start gap-2.5 text-sm leading-relaxed text-muted">
          <span className="mt-0.5 shrink-0 text-primary">
            <SiteIcon name="chatbot" size={17} />
          </span>
          {t('noCalls')}
        </p>
      )}
      <p className="mt-5 flex items-start gap-2.5 text-sm leading-relaxed text-muted">
        <span className="mt-0.5 shrink-0 text-primary">
          <SiteIcon name="language" size={17} />
        </span>
        {t('languages')}
      </p>
    </section>
  )
}
