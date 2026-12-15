import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { ready, server } from '@serenity-kit/opaque'

const origin = 'http://127.0.0.1:8799'
test.use({ baseURL: origin })
test('prepare missing Worker secrets locally and recheck configuration', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route(
    '**/api/v1/auth/status',
    route =>
      route.fulfill({
        json: {
          site: null,
          authenticated: false,
          missing_secrets: ['INKHERON_SETUP_KEY', 'OPAQUE_SERVER_SETUP'],
        },
      }),
    { times: 2 }
  )
  await page.goto('/admin')
  await page.getByRole('button', { name: 'Generate secrets' }).click()
  const setup = await page
    .getByLabel('INKHERON_SETUP_KEY', { exact: true })
    .inputValue()
  const opaque = await page
    .getByLabel('OPAQUE_SERVER_SETUP', { exact: true })
    .inputValue()
  expect(/^[a-f0-9]{64}$/.test(setup)).toBe(true)
  await ready
  expect(server.getPublicKey(opaque)).toBeTruthy()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320
  )
  const check = page.getByRole('button', { name: 'Check configuration' })
  await check.click()
  await expect(page.getByRole('alert')).toContainText('Still waiting')
  await check.click()
  expect((await page.getByLabel('Setup key').inputValue()) === setup).toBe(true)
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
  await expect(page.locator('.cm-content')).toContainText('Writer')
  await page.getByLabel('Page settings').click()
  await expect(page.getByLabel('Page address')).toHaveValue('about')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('button', { name: 'About me' })).toBeVisible()
  expect((await request.get('/about')).status()).toBe(404)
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
  await expect(page.locator('.editActions > span')).toHaveText('EN')
  await expect(page.getByLabel('Insert image')).toBeInViewport({ ratio: 1 })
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
})
