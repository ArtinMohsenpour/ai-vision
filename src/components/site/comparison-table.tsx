import { getTranslations } from 'next-intl/server'

import type { WebsiteLocale } from '@/lib/pages'
import type { ContentItem } from '@/payload-types'

type Item = NonNullable<ContentItem>[number]
type Column = NonNullable<Item['tableColumns']>[number]
type Row = NonNullable<Item['tableRows']>[number]
type Cell = NonNullable<Row['cells']>[number]

function CellValue({
  cell,
  labels,
}: {
  cell: Cell | undefined
  labels: { included: string; notIncluded: string }
}) {
  if (cell?.value === 'yes')
    return (
      <>
        <span
          aria-hidden="true"
          className="inline-flex size-6 items-center justify-center rounded-full bg-primary/15 text-primary"
        >
          <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m5 12 4 4 10-10" />
          </svg>
        </span>
        <span className="sr-only">{labels.included}</span>
      </>
    )
  if (cell?.value === 'no' || !cell?.text?.trim())
    return (
      <>
        <span aria-hidden="true" className="text-muted">
          —
        </span>
        <span className="sr-only">{labels.notIncluded}</span>
      </>
    )
  return <>{cell.text}</>
}

/**
 * Options side by side: a real table (row and column headers for screen readers) from 640 px up;
 * four columns scroll inside the card instead of widening the page. On phones each row becomes a
 * block: two options side by side, three or more as stacked "option · value" lines. A recommended column gets a tinted background.
 */
export async function ComparisonTable({
  columns,
  rows,
  locale,
}: {
  columns: Column[]
  rows: Row[]
  locale: WebsiteLocale
}) {
  if (!columns.length || !rows.length) return null
  const t = await getTranslations({ locale, namespace: 'Content' })
  const labels = { included: t('included'), notIncluded: t('notIncluded') }
  const tint = (column: Column | undefined) => (column?.highlight ? 'bg-chip/45' : '')
  // Two options sit side by side on a phone; three or more stack as "option · value" rows.
  const stacked = columns.length > 2
  return (
    <div data-comparison="" className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
      <ul role="list" className="divide-y divide-border text-sm sm:hidden">
        {rows.map((row, rowIndex) => (
          <li key={row.id ?? rowIndex} className="p-4">
            <p className="font-medium">{row.label}</p>
            <dl data-stacked={stacked || undefined} className={`mt-3 grid gap-2 ${stacked ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {columns.map((column, index) => (
                <div
                  key={column.id ?? index}
                  data-recommended={column.highlight || undefined}
                  className={`rounded-xl p-3 ${column.highlight ? 'bg-chip/45' : 'bg-tint/60'} ${
                    stacked ? 'flex items-center justify-between gap-4' : ''
                  }`}
                >
                  <dt
                    className={`text-xs ${column.highlight ? 'font-medium text-primary' : 'text-muted'}`}
                  >
                    {column.label}
                    {column.highlight && <span className="sr-only"> ({t('recommended')})</span>}
                  </dt>
                  <dd className={stacked ? 'text-right' : 'mt-1.5'}>
                    <CellValue cell={row.cells?.[index]} labels={labels} />
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto sm:block">
        <table
          className={`w-full border-collapse text-left text-sm ${columns.length > 3 ? 'min-w-[40rem]' : ''}`}
        >
          <thead>
            <tr>
              <td className="w-[38%] p-4 sm:p-5" />
              {columns.map((column, index) => (
                <th
                  key={column.id ?? index}
                  scope="col"
                  data-recommended={column.highlight || undefined}
                  className={`p-4 align-bottom font-semibold sm:p-5 ${tint(column)} ${column.highlight ? 'text-primary' : ''}`}
                >
                  {column.highlight && (
                    <span className="mb-2 block w-fit rounded-full border border-primary/30 bg-surface/60 px-2 py-0.5 text-[0.6875rem] font-medium tracking-wide uppercase">
                      {t('recommended')}
                    </span>
                  )}
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={row.id ?? rowIndex} className="border-t border-border">
                <th scope="row" className="p-4 font-medium sm:p-5">
                  {row.label}
                </th>
                {columns.map((column, index) => (
                  <td
                    key={column.id ?? index}
                    data-recommended={column.highlight || undefined}
                    className={`p-4 sm:p-5 ${tint(column)} ${column.highlight ? 'text-foreground' : 'text-muted'}`}
                  >
                    <CellValue cell={row.cells?.[index]} labels={labels} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
