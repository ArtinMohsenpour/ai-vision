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

function ReplyTemplatesPicker() {
  const [editor] = useLexicalComposerContext()
  const { data } = useDocumentInfo()
  const { setValue: setSubject, value: subject } = useField<string>({ path: 'replySubject' })
  const reply = useField<FormSubmission['reply']>({ path: 'reply' })
  const [selection, setSelection] = useState<ReplyTemplate | ''>('')
  const submission = data as FormSubmission | undefined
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
    </div>
  )
}

export const ReplyTemplatesClient = createClientFeature({
  plugins: [{ Component: ReplyTemplatesPicker, position: 'aboveContainer' }],
})
