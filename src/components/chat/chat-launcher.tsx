'use client'

import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'

import { SiteIcon } from '@/components/site/site-icon'
import { trackEvent } from '@/lib/statistics/track'
import styles from './chat.module.css'

const ChatPanel = dynamic(() => import('./chat-panel').then((module) => module.ChatPanel))

export function ChatLauncher() {
  const t = useTranslations('Chat')
  const button = useRef<HTMLButtonElement>(null)
  const [opened, setOpened] = useState(false)
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        ref={button}
        className={styles.launcher}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setOpened(true)
          setOpen(true)
          trackEvent('chat_opened')
        }}
      >
        <SiteIcon name="chatbot" size={22} />
        {t('launcher')}
      </button>
      {opened && (
        <ChatPanel
          open={open}
          onClose={() => {
            setOpen(false)
            button.current?.focus({ preventScroll: true })
          }}
        />
      )}
    </>
  )
}
