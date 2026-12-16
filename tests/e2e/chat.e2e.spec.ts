import { expect, test } from '@playwright/test'

test('opens the assistant on public pages and reads streamed text and sources', async ({
  page,
}) => {
  let lastRequest: unknown
  await page.route('**/api/chat', async (route) => {
    lastRequest = route.request().postDataJSON()
    const chunks = [
      { type: 'start', messageId: 'reply' },
      { type: 'text-start', id: 'answer' },
      { type: 'text-delta', id: 'answer', delta: 'Read how to request a quote on our FAQ page.' },
      { type: 'text-end', id: 'answer' },
      { type: 'source-url', sourceId: 'faq', title: 'FAQ', url: '/en/faq' },
      { type: 'finish', finishReason: 'stop' },
    ]
    await route.fulfill({
      headers: {
        'content-type': 'text/event-stream',
        'x-vercel-ai-ui-message-stream': 'v1',
      },
      body:
        chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('') + 'data: [DONE]\n\n',
    })
  })

  await page.goto('/en/services/software-und-apps')
  const launcher = page.getByRole('button', { name: 'Ask Rheino' })
  await launcher.click()
  const dialog = page.getByRole('dialog', { name: 'Rheino Assistant' })
  await expect(dialog.getByText('AI assistant for the Rheino website')).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: 'What is included in this service?' }),
  ).toBeVisible()

  const input = dialog.getByRole('textbox', { name: 'Ask a question' })
  const initialHeight = await input.evaluate((el) => el.clientHeight)
  await input.fill('First line')
  await input.press('Shift+Enter')
  await input.pressSequentially('Second line')
  await expect(input).toHaveValue('First line\nSecond line')
  expect(await input.evaluate((el) => el.clientHeight)).toBeGreaterThan(initialHeight)
  expect(lastRequest).toBeUndefined()
  await input.fill('How do I get a quote?')
  await dialog.getByRole('button', { name: 'Send message' }).click()
  await expect(dialog.getByText('Read how to request a quote on our FAQ page.')).toBeVisible()
  await expect(input).toHaveValue('')
  expect(lastRequest).toEqual({
    locale: 'en',
    path: '/en/services/software-und-apps',
    messages: [{ role: 'user', content: 'How do I get a quote?' }],
  })

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(launcher).toBeFocused()
  await launcher.click()
  await dialog.getByRole('link', { name: 'FAQ', exact: true }).click()
  await expect(page).toHaveURL(/\/en\/faq$/)
  await expect(dialog).toBeHidden()
  await launcher.click()
  await expect(dialog.getByText('Read how to request a quote on our FAQ page.')).toBeVisible()
})

test('opens the German assistant and fits the mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/kontakt')
  await page.getByRole('button', { name: 'Rheino fragen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Rheino-Assistent' })
  await expect(dialog.getByRole('link', { name: 'Rheino kontaktieren' })).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: 'Welche Leistungen bietet Rheino an?' }),
  ).toBeVisible()
  const input = dialog.getByRole('textbox', { name: 'Frage stellen' })
  await expect(input).toBeVisible()
  await input.fill('a'.repeat(1199))
  await expect(dialog.getByText('Noch 1 Zeichen')).toBeVisible()
  const box = await dialog.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.x + box!.width).toBeLessThanOrEqual(360)
  expect(box!.y + box!.height).toBeLessThanOrEqual(720)
  await dialog.getByRole('button', { name: 'Chat schließen' }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Rheino fragen' }).click()
  await expect(input).toHaveValue('a'.repeat(1199))

  // A German service page gets the service prompts, like its English page.
  await page.goto('/leistungen/software-und-apps')
  await page.getByRole('button', { name: 'Rheino fragen' }).click()
  await expect(
    dialog.getByRole('button', { name: 'Was ist in dieser Leistung enthalten?' }),
  ).toBeVisible()
})

for (const width of [1280, 360]) {
  test(`keeps the question and reading position stable at ${width}px during replies`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 720 })
    await page.goto('/en/contact')
    await page.evaluate(() => {
      const fetch = window.fetch.bind(window)
      let turn = 0
      window.fetch = (input, init) => {
        if (input.toString() !== '/api/chat') return fetch(input, init)
        const encoder = new TextEncoder()
        const stream = new ReadableStream({
          start(controller) {
            function emit(chunk: object) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`))
            }
            emit({ type: 'start', messageId: `reply-${++turn}` })
            emit({ type: 'source-url', sourceId: 'faq', url: '/en/faq', title: 'FAQ' })
            window.addEventListener(
              'test-reply-start',
              () => {
                emit({ type: 'text-start', id: 'answer' })
                emit({
                  type: 'text-delta',
                  id: 'answer',
                  delta: 'The answer begins here. '.repeat(110),
                })
              },
              { once: true },
            )
            window.addEventListener(
              'test-reply-end',
              () => {
                emit({ type: 'text-delta', id: 'answer', delta: 'That completes the reply.' })
                emit({ type: 'text-end', id: 'answer' })
                emit({ type: 'finish', finishReason: 'stop' })
                controller.enqueue(encoder.encode('data: [DONE]\n\n'))
                controller.close()
              },
              { once: true },
            )
          },
        })
        return Promise.resolve(
          new Response(stream, {
            headers: { 'Content-Type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
          }),
        )
      }
    })

    await page.getByRole('button', { name: 'Ask Rheino' }).click()
    const dialog = page.getByRole('dialog')
    const transcript = dialog.getByLabel('Chat conversation')
    const input = dialog.getByRole('textbox')
    const questions = ['Which services do you offer?', 'How do I get a quote?']
    for (const [index, question] of questions.entries()) {
      await input.fill(question)
      await input.press('Enter')
      await expect(transcript.getByText('Checking the website…')).toBeVisible()
      // Sources can arrive before the first word of the reply.
      await expect(transcript.getByText('Related pages')).toHaveCount(index)
      const transcriptTop = (await transcript.boundingBox())!.y
      const questionOffset = async () =>
        (await transcript.getByText(question, { exact: true }).boundingBox())!.y - transcriptTop
      await expect.poll(questionOffset).toBeGreaterThanOrEqual(0)
      await expect.poll(questionOffset).toBeLessThan(40)
      await page.evaluate(() => window.dispatchEvent(new Event('test-reply-start')))
      await expect(transcript.getByText(/^The answer begins here/)).toHaveCount(index + 1)
      expect(await questionOffset()).toBeLessThan(40)
      expect(await questionOffset()).toBeGreaterThanOrEqual(0)

      if (index > 0)
        await transcript.evaluate((el) => {
          el.scrollTop += 120
        })
      const readingPosition = await transcript.evaluate((el) => el.scrollTop)
      await page.evaluate(() => window.dispatchEvent(new Event('test-reply-end')))
      await expect(transcript.getByText('Related pages')).toHaveCount(index + 1)
      expect(await transcript.evaluate((el) => el.scrollTop)).toBe(readingPosition)
      await expect(input).toBeFocused()
    }
  })
}
