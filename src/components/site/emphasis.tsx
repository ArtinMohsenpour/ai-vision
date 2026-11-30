import { Fragment } from 'react'

/**
 * Short card texts with highlights: words wrapped in **double asterisks** render bold in the
 * foreground color, so readers scanning muted text catch the key facts first. Plain text otherwise.
 */
export function Emphasis({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g)
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <strong key={index} className="font-semibold text-foreground">
            {part}
          </strong>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  )
}
