import { describe, expect, it } from 'vitest'

import { productionProblems } from '@/lib/production-check'

const good = {
  PAYLOAD_SECRET: '3f9c1a7be2d84f60a5b7c9d1e3f5a7b93f9c1a7be2d84f60a5b7c9d1e3f5a7b9',
  DATABASE_URL: 'postgres://db',
  NEXT_PUBLIC_SERVER_URL: 'https://example.com',
  CUSTOMER_AUTH_IP_HEADER: 'x-real-ip',
}

describe('production start check', () => {
  it('starts with complete settings, also for a local production run', () => {
    expect(productionProblems(good)).toEqual({ errors: [], warnings: [] })
    expect(
      productionProblems({ ...good, NEXT_PUBLIC_SERVER_URL: 'http://localhost:3000' }).errors,
    ).toEqual([])
  })

  it.each([
    ['PAYLOAD_SECRET', undefined],
    ['PAYLOAD_SECRET', ''],
    ['PAYLOAD_SECRET', 'short'],
    ['PAYLOAD_SECRET', 'a'.repeat(64)],
    ['DATABASE_URL', ''],
    ['NEXT_PUBLIC_SERVER_URL', undefined],
    ['NEXT_PUBLIC_SERVER_URL', 'http://example.com'],
    ['NEXT_PUBLIC_SERVER_URL', 'https://user:pass@example.com'],
  ])('refuses %s = %s and never prints the value', (name, value) => {
    const { errors } = productionProblems({ ...good, [name]: value })
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain(name)
    if (value && value !== 'short') expect(errors[0]).not.toContain(value)
  })

  it('warns when visitors cannot be told apart', () => {
    const { errors, warnings } = productionProblems({ ...good, CUSTOMER_AUTH_IP_HEADER: '' })
    expect(errors).toEqual([])
    expect(warnings[0]).toContain('CUSTOMER_AUTH_IP_HEADER')
  })
})
