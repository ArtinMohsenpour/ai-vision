/** R = order, A = quote request, Z = payment request. Example: R-2026-0042. */
export function documentNumber(prefix: 'R' | 'A' | 'Z', createdAt: string, id: number): string {
  return `${prefix}-${new Date(createdAt).getFullYear()}-${String(id).padStart(4, '0')}`
}
