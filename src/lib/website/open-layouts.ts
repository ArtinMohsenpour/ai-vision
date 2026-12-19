/**
 * The card-free layouts (see design.md): standard card grids become open columns, use-case cards
 * the highlighted list and timelines the numbered flow. Numbered cards, highlight cards and
 * detailed steps stay as they are. Used by the seed and by the
 * 20261219_040000_service_pages_open_layout migration; `toOpen: false` reverses it.
 */
type Item = Record<string, unknown> & { type?: unknown }

const swaps = [
  { type: 'cards', field: 'cardStyle', from: 'standard', to: 'open', skip: (item: Item) => item.numbered === true },
  { type: 'useCases', field: 'useCasesLayout', from: 'cards', to: 'list', skip: () => false },
  { type: 'steps', field: 'stepsLayout', from: 'timeline', to: 'flow', skip: () => false },
] as const

function swapItem(item: Item, toOpen: boolean): Item {
  const swap = swaps.find(({ type }) => type === item.type)
  if (!swap || swap.skip(item)) return item
  const [from, to] = toOpen ? [swap.from, swap.to] : [swap.to, swap.from]
  return (item[swap.field] ?? swap.from) === from ? { ...item, [swap.field]: to } : item
}

export function openLayouts<S extends object>(sections: S[], toOpen = true): S[] {
  return sections.map((section) => {
    let changed = false
    const source = section as Record<string, unknown>
    const next: Record<string, unknown> = { ...source }
    for (const column of ['column1', 'column2', 'column3']) {
      const value = source[column] as { content?: Item[] | null } | undefined
      if (!value?.content) continue
      const content = value.content.map((item) => swapItem(item, toOpen))
      if (content.some((item, index) => item !== value.content![index])) {
        next[column] = { ...value, content }
        changed = true
      }
    }
    return (changed ? next : section) as S
  })
}
