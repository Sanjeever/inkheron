import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

export async function fitsScreen(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const root = document.documentElement
        return [
          root.scrollWidth - root.clientWidth,
          root.scrollHeight - root.clientHeight,
        ]
      })
    )
    .toEqual([0, 0])
}

export async function section(page: Page, name: string) {
  await expect(page.locator('.dashboard')).toBeVisible()
  const menu = page.getByRole('button', { name: /Navigation menu|导航菜单/ })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('link', { name, exact: true }).click()
  await expect(
    page.getByRole('heading', { level: 1, name, exact: true })
  ).toBeVisible()
}

export async function installSite(page: Page) {
  const password = randomUUID()
  page.on('pageerror', e => console.error(e.message))
  await page.goto('/admin')
  await expect(
    page.getByRole('heading', { name: 'Set up your blog' })
  ).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('setup.png') })
  const key = process.env.TEST_SETUP_KEY!
  await page.getByLabel('Setup key').fill(key)
  await page.getByLabel('Site name').fill('Journal')
  await page.getByLabel('Author').fill('Editor')
  await page.getByLabel('Username').fill('writer')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  const setupRequest = page.waitForRequest(r => r.url().endsWith('/auth/setup'))
  await page.getByRole('button', { name: 'Create blog' }).click()
  expect((await setupRequest).postData()?.includes(key)).toBe(false)
  const newPost = page.getByRole('button', { name: 'Write post', exact: true })
  await expect(newPost).toBeVisible({ timeout: 12000 })
  return { password, newPost }
}

export async function openEditor(page: Page) {
  const { newPost } = await installSite(page)
  await newPost.click()
  await expect(page.locator('.visual')).toBeVisible()
  const body = page.locator(
    '.editor__panes .visual, .editor__panes .cm-content'
  )
  await expect(page.locator('.editor__sheet[data-mode=live]')).toBeVisible()
  async function chooseMode(name: string) {
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('button', { name, exact: true }).click()
  }
  return { body, chooseMode, newPost }
}
