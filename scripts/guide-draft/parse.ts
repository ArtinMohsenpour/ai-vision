import {
  describeIssues,
  guideDraftInput,
  type GuideDraftInput,
} from '../../src/endpoints/guide-draft-input'

/*
 * Reads a draft file: YAML-style front matter between `---` lines, then the Markdown body.
 *
 * The front matter is a small YAML subset, enough for the draft keys:
 *   key: plain value          key: "JSON-style string"          key: 'single '' quoted'
 *   key: |                    (a literal block: the more-indented lines below, kept as written)
 *   seo:                      (a map of the lines indented below)
 *     title: …
 *   faq:                      (a list of maps)
 *     - question: …
 *       answerMarkdown: …
 * Whole-line `#` comments are skipped. There are no inline comments, so `#` inside a value stays.
 */

const FRONT_MATTER_KEYS = [
  'slug',
  'title',
  'summary',
  'serviceSlug',
  'authorSlug',
  'templateUrl',
  'faq',
  'sources',
  'seo',
]

const KEY = /^([A-Za-z_][\w-]*):(?:[ \t]+(.*))?$/

type Line = { no: number; raw: string; indent: number; text: string }

function parseFrontMatter(raw: string[]): Record<string, unknown> {
  // Front matter starts on line 2 of the file, after the opening `---`.
  const lines: Line[] = raw.map((line, index) => ({
    no: index + 2,
    raw: line,
    indent: line.length - line.trimStart().length,
    text: line.trim(),
  }))
  let i = 0
  const fail = (line: Line, message: string): never => {
    throw new Error(`Front matter line ${line.no}: ${message}`)
  }
  const skipBlank = () => {
    while (i < lines.length && (lines[i].text === '' || lines[i].text.startsWith('#'))) i++
  }

  const scalar = (rest: string, line: Line): string => {
    if (rest.startsWith('"')) {
      try {
        const value: unknown = JSON.parse(rest)
        if (typeof value === 'string') return value
      } catch {}
      return fail(line, 'a double-quoted value must be one complete "…" string')
    }
    if (rest.startsWith("'")) {
      if (rest.length < 2 || !rest.endsWith("'"))
        return fail(line, "a single-quoted value must end with '")
      return rest.slice(1, -1).replaceAll("''", "'")
    }
    return rest
  }

  const literal = (indent: number): string => {
    const block: string[] = []
    while (i < lines.length && (lines[i].text === '' || lines[i].indent > indent))
      block.push(lines[i++].raw)
    const used = block.filter((line) => line.trim())
    const cut = Math.min(...used.map((line) => line.length - line.trimStart().length))
    return used.length
      ? block
          .map((line) => line.slice(cut).trimEnd())
          .join('\n')
          .trim()
      : ''
  }

  const value = (rest: string, indent: number, line: Line): unknown => {
    if (rest === '|' || rest === '|-') return literal(indent)
    if (rest) return scalar(rest, line)
    skipBlank()
    const next = lines[i]
    if (!next || next.indent <= indent) return ''
    return next.text === '-' || next.text.startsWith('- ') ? list(next.indent) : map(next.indent)
  }

  function map(indent: number, first?: { key: string; rest: string; line: Line }) {
    // No prototype, so a key such as `__proto__` is just an (unknown) key.
    const result: Record<string, unknown> = Object.create(null)
    const add = (key: string, rest: string, line: Line) => {
      if (Object.hasOwn(result, key)) fail(line, `"${key}" appears twice`)
      result[key] = value(rest, indent, line)
    }
    if (first) add(first.key, first.rest, first.line)
    for (;;) {
      skipBlank()
      const line = lines[i]
      if (!line || line.indent < indent) return result
      if (line.indent > indent) fail(line, 'unexpected indentation')
      const match = KEY.exec(line.text) ?? fail(line, 'expected "key: value"')
      i++
      add(match[1], match[2]?.trim() ?? '', line)
    }
  }

  function list(indent: number) {
    const items: Record<string, unknown>[] = []
    for (;;) {
      skipBlank()
      const line = lines[i]
      if (!line || line.indent < indent) return items
      if (line.indent > indent || !line.text.startsWith('- '))
        fail(line, 'expected a list item "- key: value"')
      const itemText = line.raw.slice(line.indent + 1).trimStart()
      const match = KEY.exec(itemText.trimEnd()) ?? fail(line, 'list items must be "- key: value"')
      i++
      items.push(
        map(line.raw.length - itemText.length, {
          key: match[1],
          rest: match[2]?.trim() ?? '',
          line,
        }),
      )
    }
  }

  const result = map(0)
  if (i < lines.length) fail(lines[i], 'unexpected indentation')
  return result
}

/** Parses and validates a draft file. Throws an Error whose message names the bad key. */
export function parseDraftFile(text: string): GuideDraftInput {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/)
  const end = lines.findIndex((line, index) => index > 0 && line.trimEnd() === '---')
  if (lines[0]?.trimEnd() !== '---' || end < 0)
    throw new Error('The draft must start with front matter between two "---" lines.')

  const frontMatter = parseFrontMatter(lines.slice(1, end))
  const unknown = Object.keys(frontMatter).find((key) => !FRONT_MATTER_KEYS.includes(key))
  if (unknown)
    throw new Error(
      unknown === 'bodyMarkdown'
        ? 'Front matter key "bodyMarkdown" is not allowed: write the body below the front matter.'
        : `Unknown front-matter key "${unknown}". Allowed keys: ${FRONT_MATTER_KEYS.join(', ')}.`,
    )

  const input = { ...frontMatter, bodyMarkdown: lines.slice(end + 1).join('\n') }
  const result = guideDraftInput.safeParse(input)
  if (!result.success)
    throw new Error(`The draft is invalid:\n- ${describeIssues(result.error, input).join('\n- ')}`)
  return result.data
}
