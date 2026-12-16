import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { ready, server } from '@serenity-kit/opaque'

const origin = 'http://127.0.0.1:8799'
test.use({ baseURL: origin })
test('show a motion-aware loading mark until the initial status arrives', async ({
  page,
}, testInfo) => {
  let resume!: () => void
  const pending = new Promise<void>(resolve => {
    resume = resolve
  })
  await page.route('**/api/v1/auth/status', async route => {
    await pending
    await route.continue()
  })
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/admin')
  const mark = page.getByRole('status').filter({ hasText: 'InkHeron' })
  try {
    await expect(mark.locator('img')).toHaveCSS('animation-name', 'heronFloat')
    await page.screenshot({ path: testInfo.outputPath('startup.png') })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(mark.locator('img')).toHaveCSS('animation-name', 'none')
    expect(
      await mark.evaluate(el => el.getAnimations({ subtree: true }).length)
    ).toBe(0)
  } finally {
    resume()
  }
  await expect(mark).toHaveCount(0)
})
test('prepare a missing Worker secret locally and recheck configuration', async ({
  page,
}) => {
  const registration = await page.request.post('/api/v1/auth/register', {
    headers: { Origin: origin },
    data: { username: 'writer', setup_key: '1'.repeat(64), message: 'invalid' },
  })
  expect(registration.status()).toBe(403)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route(
    '**/api/v1/auth/status',
    route =>
      route.fulfill({
        json: {
          site: null,
          authenticated: false,
          needs_secret: true,
        },
      }),
    { times: 2 }
  )
  await page.goto('/admin')
  await page.getByRole('button', { name: 'Generate secret' }).click()
  const opaque = await page
    .getByLabel('OPAQUE_SERVER_SETUP', { exact: true })
    .inputValue()
  await ready
  expect(server.getPublicKey(opaque)).toBeTruthy()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320
  )
  const check = page.getByRole('button', { name: 'Check configuration' })
  await check.click()
  await expect(page.getByRole('alert')).toContainText('Still waiting')
  await check.click()
  await expect(page.getByLabel('Setup key')).toHaveCount(0)
  await page.reload()
  await expect(page.getByLabel('Setup key')).toHaveValue('')
})

test('start writing on a single-language site and opt in to translations', async ({
  page,
  request,
}, testInfo) => {
  const password = randomUUID()
  await page.goto('/admin')
  const choice = page.getByLabel('Add a sample draft')
  await expect(choice).not.toBeChecked()
  await choice.check()
  await page.getByLabel('Site name').fill('Notebook')
  await page.getByLabel('Author').fill('Writer')
  await page.getByLabel('Setup key').fill(process.env.TEST_SETUP_KEY!)
  await page.getByLabel('Username').fill('writer')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create blog' }).click()
  await expect(page.locator('.dashboard')).toBeVisible({ timeout: 20000 })
  const post = page.getByRole('button', { name: 'Rain at the window' })
  await expect(post).toBeVisible()
  const translate = page.getByRole('button', { name: 'Translate', exact: true })
  await expect(translate).toHaveCount(0)
  await expect(page.locator('.entryState')).toHaveText(['Draft'])
  expect(await (await request.get('/')).text()).not.toContain(
    'Rain at the window'
  )
  await page.getByRole('link', { name: 'Pages', exact: true }).click()
  await page.getByRole('button', { name: 'Start with an About page' }).click()
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'About me'
  )
  await expect(page.locator('.visual')).toContainText('Writer')
  await page.getByLabel('Page settings').click()
  await page.getByText('Page address', { exact: true }).click()
  await expect(page.getByLabel('Page address')).toHaveValue('about')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('button', { name: 'About me' })).toBeVisible()
  expect((await request.get('/about')).status()).toBe(404)
  await test.step('order links and keep visibility independent of navigation', async () => {
    const settings = page.getByRole('link', { name: 'Settings', exact: true })
    const nav = page.getByRole('link', { name: 'Navigation', exact: true })
    const save = async () => {
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(
        page.getByRole('button', { name: 'Saved', exact: true })
      ).toBeDisabled()
    }
    await settings.click()
    await nav.click()
    await expect(page.getByLabel('About me', { exact: true })).toBeChecked()
    for (const [name, url] of [
      ['Projects', 'https://example.org/projects'],
      ['Social', 'https://example.org/social'],
    ]) {
      await page.getByRole('button', { name: 'Add external link' }).click()
      await page.getByLabel('Link name').last().fill(name)
      await page.getByLabel('URL', { exact: true }).last().fill(url)
    }
    await page.getByLabel('Location').last().selectOption('footer')
    await page.getByLabel('Move up Projects').click()
    await save()
    const [about] = await (
      await page.request.get('/api/v1/settings/pages')
    ).json()
    expect((await request.get('/api/v1/settings/pages')).status()).toBe(401)
    expect(await (await request.get('/')).text()).not.toContain(about.id)
    expect(
      await (await request.get('/api/v1/auth/status')).text()
    ).not.toContain(about.id)
    const reader = await page.context().newPage()
    const links = reader.locator('.menuLinks a')
    await reader.goto('/')
    await expect(links).toHaveText(['Archive', 'Projects'])
    await expect(
      reader.locator('footer').getByRole('link', { name: 'Social' })
    ).toHaveAttribute('href', 'https://example.org/social')
    await page.getByRole('link', { name: 'Pages', exact: true }).click()
    await page.getByRole('button', { name: 'About me' }).click()
    await page.getByRole('button', { name: 'Publish · Public' }).click()
    await expect(page.getByText('View', { exact: true })).toBeVisible()
    await reader.goto('/about')
    await expect(links).toHaveText(['Archive', 'Projects', 'About me'])
    await test.step('restore a published revision into the draft without changing the live page', async () => {
      await page.locator('.visual').fill('New biography')
      await page
        .getByRole('button', { name: 'Publish changes · Public' })
        .click()
      await expect(
        page.getByRole('button', { name: 'Copy link' })
      ).toBeVisible()
      await page.getByLabel('Page settings').click()
      await page.getByText('Revision history · 2').click()
      await page
        .locator('.panel details button')
        .filter({ hasText: /v\d+/ })
        .last()
        .click()
      await expect(page.locator('dialog.revision article')).toContainText(
        'Writer'
      )
      await page.getByRole('button', { name: /Load v\d+ into draft/ }).click()
      await expect(page.locator('.visual')).toContainText('Writer')
      await expect(page.locator('.editor header small')).toHaveText(
        'Changes saved, not published',
        { timeout: 10000 }
      )
      const restored = await (
        await page.request.get('/api/v1/posts/' + about.id)
      ).json()
      expect(restored.markdown).toContain('Writer')
      expect(restored.version).toBeGreaterThan(restored.published_version)
      await reader.reload()
      await expect(reader.locator('article')).toContainText('New biography')
    })
    await page.getByLabel('Back', { exact: true }).click()
    await settings.click()
    await nav.click()
    await page.getByLabel('About me', { exact: true }).uncheck()
    await save()
    await reader.reload()
    await expect(links).toHaveText(['Archive', 'Projects'])
    await expect(reader.locator('h1')).toHaveText('About me')
    await reader.close()
    await page.setViewportSize({ width: 320, height: 640 })
    await page.screenshot({ path: testInfo.outputPath('navigation.png') })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(320)
    await page.setViewportSize({ width: 1280, height: 850 })
  })
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('link', { name: 'Advanced' }).click()
  await page.getByLabel('Show translation tools on this device').check()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Saved', exact: true })
  ).toBeVisible()
  await page.reload()
  await page.getByRole('link', { name: 'Posts', exact: true }).click()
  await expect(translate).toBeVisible()
  await page.setViewportSize({ width: 320, height: 640 })
  await post.click()
  const title = page.getByLabel('Title', { exact: true })
  await expect(title).toBeEditable()
  const preview = page.locator('.sheet.preview article')
  await expect(preview.locator('img.diagram')).toBeVisible()
  await expect(preview.locator('.captioned img')).toHaveJSProperty(
    'naturalWidth',
    960
  )
  await expect(preview.locator('.captioned small')).toContainText('6:30')
  await expect(preview.locator('.katex-display')).toBeVisible()
  await expect(preview.locator('table tbody tr')).toHaveCount(4)
  await expect(preview.locator('pre .hljs-keyword').first()).toBeVisible()
  await preview.locator('summary').click()
  await expect(preview.locator('details p')).toBeVisible()
  await expect(page.locator('.sheet.preview')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320
  )
  await preview.locator('.captioned img').scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('sample-mobile.png') })
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.locator('.editor .title').scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('sample.png') })
  await page.getByRole('button', { name: 'Resume editing' }).click()
  await expect(page.locator('.cm-content')).toContainText('::: tip')
  await expect(page.getByText(/Opened Markdown source/)).toBeVisible()
  expect(
    await page.evaluate(() => localStorage.getItem('inkheron.editor'))
  ).not.toBe('write')
  await page.setViewportSize({ width: 320, height: 640 })
  await expect(page.locator('.editActions > span')).toHaveText('EN')
  await expect(page.getByLabel('Insert image')).toBeInViewport({ ratio: 1 })
  await page.getByLabel('More formatting').click()
  await expect(
    page.getByRole('button', { name: 'Table', exact: true })
  ).toBeInViewport()
  await page.keyboard.press('Escape')
  await page.screenshot({ path: testInfo.outputPath('narrow-editor.png') })
  await expect(page.getByRole('button', { name: 'Publish' })).toBeInViewport({
    ratio: 1,
  })
  for (const text of ['窗边的第一场雨', '窗边的第一场雨'.repeat(4)]) {
    await title.fill(text)
    expect(await title.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(
      0
    )
  }
  await test.step('load and publish the Chinese sample from an empty translation', async () => {
    await page.setViewportSize({ width: 1280, height: 850 })
    await page.getByLabel('Back', { exact: true }).click()
    await translate.click()
    await expect(page.locator('.visual')).toBeVisible()
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('button', { name: 'Load sample post' }).click()
    await expect(title).toHaveValue('窗边的第一场雨')
    await expect(preview.locator('img.diagram')).toBeVisible()
    await expect(preview.locator('.captioned small')).toContainText(
      '早上六点半'
    )
    await page.screenshot({ path: testInfo.outputPath('sample-zh.png') })
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await expect(
      page.getByRole('button', { name: 'Load sample post' })
    ).toHaveCount(0)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Publish · Public' }).click()
    const link = page.getByRole('link', { name: 'View', exact: true })
    await expect(link).toBeVisible()
    await page.goto((await link.getAttribute('href'))!)
    await expect(page.locator('article img.diagram')).toBeVisible()
    await expect(page.locator('article .katex-display')).toBeVisible()
    await expect(page.locator('article .captioned img')).toHaveJSProperty(
      'naturalWidth',
      960
    )
    await expect(
      page.locator('article pre .hljs-keyword').first()
    ).toBeVisible()
    await page.locator('article summary').click()
    await expect(page.locator('article details p')).toContainText('1 毫升')
  })
})
