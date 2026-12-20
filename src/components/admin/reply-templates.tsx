'use client'

import { createClientFeature } from '@payloadcms/richtext-lexical/client'
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
} from '@payloadcms/richtext-lexical/lexical'
import { useLexicalComposerContext } from '@payloadcms/richtext-lexical/lexical/react/LexicalComposerContext'
import { Button, useDocumentInfo, useField } from '@payloadcms/ui'
import { useState } from 'react'

import {
  replyTemplateContent,
  replyTemplateLabels,
  replyTemplates,
  type ReplyTemplate,
} from '@/lib/website/reply-content'
import type { FormSubmission } from '@/payload-types'
import { useEnquiryDraft } from './use-enquiry-draft'

function ReplyTemplatesPicker() {
  const [editor] = useLexicalComposerContext()
  const { data } = useDocumentInfo()
  const { setValue: setSubject, value: subject } = useField<string>({ path: 'replySubject' })
  const reply = useField<FormSubmission['reply']>({ path: 'reply' })
  const [selection, setSelection] = useState<ReplyTemplate | ''>('')
  const submission = data as FormSubmission | undefined
  const ai = useEnquiryDraft('form-submissions', submission?.id)
  if (!submission) return null
  const { name, locale } = submission

  function applyTemplate() {
    if (!selection || !editor.isEditable()) return
    const hasText = editor.getEditorState().read(() => Boolean($getRoot().getTextContent().trim()))
    if (
      (hasText || subject?.trim()) &&
      !window.confirm('Replace the current subject and reply with this template?')
    )
      return
    const template = replyTemplateContent(selection, locale, name)
    editor.update(
      () => {
        const root = $getRoot().clear()
        for (const paragraph of template.paragraphs) {
          root.append($createParagraphNode().append($createTextNode(paragraph)))
        }
      },
      { discrete: true },
    )
    reply.setValue(editor.getEditorState().toJSON())
    setSubject(template.subject)
    setSelection('')
  }

  /** Puts the AI draft into the editor as plain paragraphs (never HTML), after a confirm. */
  function insertDraft() {
    const text = ai.draft?.draft
    if (!text || !editor.isEditable()) return
    const hasText = editor.getEditorState().read(() => Boolean($getRoot().getTextContent().trim()))
    if (hasText && !window.confirm('Replace the current reply with the AI draft?')) return
    editor.update(
      () => {
        const root = $getRoot().clear()
        for (const paragraph of text.split(/\n\s*\n/)) {
          const lines = paragraph.trim()
          if (lines) root.append($createParagraphNode().append($createTextNode(lines)))
        }
      },
      { discrete: true },
    )
    reply.setValue(editor.getEditorState().toJSON())
  }

  return (
    <div className="reply-template-picker">
      <label>
        <span>Email template</span>
        <select
          value={selection}
          onChange={(event) => setSelection(event.target.value as ReplyTemplate | '')}
        >
          <option value="">Choose a starting point</option>
          {replyTemplates.map((template) => (
            <option key={template} value={template}>
              {replyTemplateLabels[template]}
            </option>
          ))}
        </select>
      </label>
      <Button type="button" buttonStyle="secondary" disabled={!selection} onClick={applyTemplate}>
        Insert template
      </Button>
      {ai.state === 'ready' && ai.draft?.draft && (
        <Button type="button" buttonStyle="secondary" onClick={insertDraft}>
          Insert AI draft
        </Button>
      )}
    </div>
  )
}

export const ReplyTemplatesClient = createClientFeature({
  plugins: [{ Component: ReplyTemplatesPicker, position: 'aboveContainer' }],
})
