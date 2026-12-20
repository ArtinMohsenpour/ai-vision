'use client'

import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport } from 'ai'
import { useLocale, useTranslations } from 'next-intl'
import NextLink from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { SiteIcon } from '@/components/site/site-icon'
import { Link } from '@/i18n/navigation'
import { isServicePagePath } from '@/lib/chat/service-page'
import styles from './chat.module.css'

const maxDraftLength = 1200

export function ChatPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('Chat')
  const locale = useLocale()
  const path = usePathname()
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const currentTurn = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const inputId = useId()
  const hintId = useId()
  const [draft, setDraft] = useState('')

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/chat',
        prepareSendMessagesRequest: ({ messages }) => ({
          body: {
            locale,
            path: window.location.pathname.slice(0, 300),
            messages: messages.slice(-7).flatMap(({ role, parts }) => {
              const content = parts
                .flatMap((part) => (part.type === 'text' ? [part.text] : []))
                .join('\n')
                .trim()
                .slice(0, role === 'user' ? 1200 : 1400)
              return content ? [{ role, content }] : []
            }),
          },
        }),
      }),
    [locale],
  )
  const { messages, sendMessage, regenerate, status, error, stop } = useChat({
    transport,
    experimental_throttle: 45,
  })
  const busy = status === 'submitted' || status === 'streaming'
  const latestMessage = messages.at(-1)
  const waitingForText =
    busy &&
    !(
      latestMessage?.role === 'assistant' &&
      latestMessage.parts.some((part) => part.type === 'text' && part.text)
    )

  useEffect(() => {
    const element = dialog.current
    if (!open || !element) return
    if (!element.open) element.showModal()
    closeButton.current?.focus({ preventScroll: true })

    const viewport = window.visualViewport
    function resize() {
      if (viewport) element?.style.setProperty('--chat-viewport-height', `${viewport.height}px`)
    }
    resize()
    viewport?.addEventListener('resize', resize)
    return () => viewport?.removeEventListener('resize', resize)
  }, [open])

  const questionIndex = Math.max(0, messages.map(({ role }) => role).lastIndexOf('user'))
  const questionId = messages[questionIndex]?.id

  function scrollToQuestion() {
    const area = transcript.current
    const turn = currentTurn.current
    if (area && turn) {
      area.scrollTop = turn.offsetTop - parseFloat(getComputedStyle(area).paddingTop)
    }
  }

  useLayoutEffect(() => {
    scrollToQuestion()
  }, [questionId])

  async function close() {
    const element = dialog.current
    if (!element?.open || element.hasAttribute('data-closing')) return
    element.setAttribute('data-closing', '')
    // Keep the native modal in the top layer until its exit transition finishes.
    await Promise.allSettled(element.getAnimations().map((animation) => animation.finished))
    if (!element.isConnected) return
    element.close()
    element.removeAttribute('data-closing')
    onClose()
  }

  function send(text: string) {
    if (!text.trim() || busy) return
    setDraft('')
    void sendMessage({ text: text.trim() })
  }

  const prompts = isServicePagePath(path)
    ? (['promptService', 'promptQuote'] as const)
    : (['promptOverview', 'promptQuote'] as const)

  const bubbles = messages.map(({ id, role, parts }, index) => {
    const text = parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n')
    const sources = parts.flatMap((part) =>
      part.type === 'source-url' && /^\/(?![/\\])/.test(part.url) ? [part] : [],
    )
    const showSources = sources.length > 0 && (index < questionIndex || !busy)
    if (!text && !showSources) return null
    return (
      <li key={id} className={role === 'user' ? styles.user : styles.assistant}>
        <span className="sr-only">{role === 'user' ? t('you') : t('title')} </span>
        {text && <p className={styles.messageText}>{text}</p>}
        {showSources && (
          <div className={styles.sources}>
            <p>{t('sources')}</p>
            <ul>
              {sources.map(({ sourceId, title, url }) => (
                <li key={sourceId}>
                  <NextLink href={url} onClick={close}>
                    {title}
                    <SiteIcon name="launch" size={14} />
                  </NextLink>
                </li>
              ))}
            </ul>
          </div>
        )}
      </li>
    )
  })

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className={styles.panel}>
        <header className={styles.header}>
          <div className={styles.emblem}>
            <SiteIcon name="sparkles" size={25} />
          </div>
          <div>
            <h2 id={titleId}>{t('title')}</h2>
            <p id={descriptionId}>{t('identity')}</p>
          </div>
          <button
            ref={closeButton}
            className={styles.iconButton}
            type="button"
            aria-label={t('close')}
            onClick={close}
          >
            ×
          </button>
        </header>

        <div
          ref={transcript}
          className={styles.transcript}
          aria-label={t('conversation')}
          tabIndex={0}
        >
          {messages.length === 0 ? (
            <div className={styles.welcome}>
              <h3>{t('welcome')}</h3>
              <p>{t('intro')}</p>
              <div className={styles.prompts}>
                {prompts.map((prompt) => (
                  <button key={prompt} type="button" onClick={() => send(t(prompt))}>
                    {t(prompt)}
                    <SiteIcon name="launch" size={15} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {questionIndex > 0 && (
                <ol className={styles.history}>{bubbles.slice(0, questionIndex)}</ol>
              )}
              <div className={styles.currentTurn} ref={currentTurn}>
                <ol className={styles.messages} start={questionIndex + 1}>
                  {bubbles.slice(questionIndex)}
                </ol>
                {waitingForText && (
                  <p className={styles.progress} aria-hidden="true">
                    {t('searching')}
                  </p>
                )}
                {error && (
                  <div className={styles.error} role="alert">
                    <p>{t(error.message === 'rate_limit' ? 'rateLimit' : 'error')}</p>
                    <button
                      type="button"
                      onClick={() => {
                        scrollToQuestion()
                        void regenerate()
                      }}
                    >
                      {t('retry')}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <p className="sr-only" role="status">
          {busy
            ? t('searching')
            : status === 'ready' && messages.at(-1)?.role === 'assistant'
              ? t('answerReady')
              : ''}
        </p>

        <footer className={styles.footer}>
          <form
            className={styles.composer}
            onSubmit={(event) => {
              event.preventDefault()
              send(draft)
            }}
          >
            <label className="sr-only" htmlFor={inputId}>
              {t('input')}
            </label>
            <textarea
              id={inputId}
              value={draft}
              onChange={(event) => setDraft(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  send(draft)
                }
              }}
              aria-describedby={hintId}
              placeholder={t('placeholder')}
              rows={1}
              maxLength={maxDraftLength}
            />
            <div className={styles.composerInfo} id={hintId}>
              {draft.length >= maxDraftLength - 100 ? (
                <span>{t('remaining', { count: maxDraftLength - draft.length })}</span>
              ) : (
                <span className={styles.shortcut}>{t('keyboardHint')}</span>
              )}
            </div>
            {busy ? (
              <button
                className={styles.send}
                type="button"
                aria-label={t('stop')}
                title={t('stop')}
                onClick={() => void stop()}
              >
                <span className={styles.stopIcon} aria-hidden="true" />
              </button>
            ) : (
              <button
                className={styles.send}
                type="submit"
                aria-label={t('send')}
                title={t('send')}
                disabled={!draft.trim()}
              >
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 19V5m-6 6 6-6 6 6"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            )}
          </form>
          <p className={styles.notice}>{t('privacyNote')}</p>
          <div className={styles.footerLinks}>
            <Link href="/contact" onClick={close}>
              {t('contact')} <SiteIcon name="launch" size={14} />
            </Link>
            <Link href="/privacy" onClick={close}>
              {t('privacy')}
            </Link>
          </div>
        </footer>
      </div>
    </dialog>
  )
}
