// @vitest-environment node
import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createGoogle } from '@ai-sdk/google'
import { POST } from '@/app/(frontend)/api/chat/route'
import { isServicePagePath } from '@/lib/chat/service-page'

const { getModel, findPassages, takeRateLimit } = vi.hoisted(() => ({
  getModel: vi.fn(),
  findPassages: vi.fn(),
  takeRateLimit: vi.fn(),
}))

vi.mock('@ai-sdk/google', () => ({ createGoogle: vi.fn(() => getModel) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({ getPayload: async () => ({}) }))
vi.mock('@/lib/customer-auth/email', () => ({ accountOrigin: () => 'https://rheino.example' }))
vi.mock('@/lib/customer-auth/rate-limit', () => ({
  pruneRateLimits: async () => {},
  trustedClientIp: () => undefined,
  takeRateLimit,
}))
vi.mock('@/lib/chat/knowledge', () => ({ findPassages }))

function request() {
  return new Request('https://rheino.example/api/chat', {
    method: 'POST',
    headers: { Origin: 'https://rheino.example' },
    body: JSON.stringify({
      locale: 'en',
      path: '/en/services/software-und-apps',
      messages: [{ role: 'user', content: 'Do you build custom apps?' }],
    }),
  })
}

describe('website assistant', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'test-key')
    vi.stubEnv('RHEINO_CHAT_DAILY_LIMIT', '10')
    takeRateLimit.mockResolvedValue(true)
    findPassages.mockResolvedValue([
      {
        title: 'Custom software and apps',
        href: '/en/services/software-und-apps',
        body: 'Rheino builds custom web apps.',
      },
    ])
  })

  afterEach(() => vi.unstubAllEnvs())

  it('streams a grounded model reply with a server-selected source and a spending cap', async () => {
    vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', '')
    vi.stubEnv('RHEINO_CHAT_MODEL', '')
    vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key')
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.8-flash')
    const model = new MockLanguageModelV4({
      doStream: {
        stream: simulateReadableStream({
          chunks: [
            { type: 'stream-start', warnings: [] },
            { type: 'text-start', id: 'text' },
            { type: 'text-delta', id: 'text', delta: 'Yes, Rheino builds custom web apps.' },
            { type: 'text-end', id: 'text' },
            {
              type: 'finish',
              finishReason: { unified: 'stop', raw: undefined },
              usage: {
                inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: 10, text: 10, reasoning: 0 },
              },
            },
          ],
        }),
      },
    })
    getModel.mockReturnValue(model)
    const response = await POST(request())
    const body = await response.text()
    expect(response.status).toBe(200)
    expect(createGoogle).toHaveBeenCalledWith({ apiKey: 'test-gemini-key' })
    expect(getModel).toHaveBeenCalledWith('gemini-3.8-flash')
    expect(body).toContain('Yes, Rheino builds custom web apps.')
    expect(body).toContain('"url":"/en/services/software-und-apps"')
    expect(model.doStreamCalls).toHaveLength(1)
    expect(JSON.stringify(model.doStreamCalls[0].prompt)).toContain(
      'Rheino builds custom web apps.',
    )
    expect(takeRateLimit).toHaveBeenCalledWith({}, 'chat:gemini-budget', 10, 86400)
  })

  it('skips model usage for unsupported questions and after the daily budget is reached', async () => {
    findPassages.mockResolvedValueOnce([])
    const fallback = await POST(request())
    expect(await fallback.text()).toContain('couldn’t find a reliable answer')
    expect(takeRateLimit).not.toHaveBeenCalledWith({}, 'chat:gemini-budget', 10, 86400)

    takeRateLimit.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const limited = await POST(request())
    expect(limited.status).toBe(429)
    expect(getModel).not.toHaveBeenCalled()
  })
})

describe('service page detection', () => {
  it('recognises a service page by its German and its English path', () => {
    for (const path of [
      '/leistungen/websites',
      '/en/services/websites',
      '/en/services/websites/',
    ]) {
      expect(isServicePagePath(path), path).toBe(true)
    }
  })

  it('ignores the overview, the order and quote pages and other pages', () => {
    for (const path of [
      '/leistungen',
      '/en/services',
      '/leistungen/websites/order',
      '/en/services/websites/quote',
      '/ueber-uns',
      '/en/about',
      '/',
      '/en',
      '/english/services/websites',
      '/leistungenx/websites',
    ]) {
      expect(isServicePagePath(path), path).toBe(false)
    }
  })
})
