/** Classes for a numbered step title on the order page (an h2 or a fieldset legend). */
export const stepTitleClass = 'flex items-center gap-3 text-lg font-semibold tracking-tight'

/**
 * The step number in front of a step title ("1 Your project"). Visual only: screen readers get
 * the title, and the steps follow each other in reading order anyway.
 */
export function StepNumber({ step }: { step: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-chip text-sm font-semibold text-primary ring-1 ring-primary/30 tabular-nums"
    >
      {step}
    </span>
  )
}
