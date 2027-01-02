/**
 * The free months of a product, filled so that nobody misses them or takes the box for a selected
 * package. Used on the product's page and its order page.
 */
export function FreeTrial({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      data-free-trial=""
      className="flex items-start gap-4 rounded-2xl bg-primary p-5 text-primary-foreground sm:items-center sm:p-6"
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-foreground text-lg font-bold text-primary"
      >
        ✓
      </span>
      <div className="min-w-0">
        <p className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">{title}</p>
        <p className="mt-1 leading-relaxed text-pretty">{children}</p>
      </div>
    </div>
  )
}
