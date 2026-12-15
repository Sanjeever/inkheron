import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const origin = 'http://127.0.0.1:8799'
test.use({ baseURL: origin })
test('offer one editable draft without publishing sample content', async ({
  page,
  request,
}) => {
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
  await expect(page.locator('.entryState')).toHaveText(['Draft'])
  expect(await (await request.get('/')).text()).not.toContain(
    'Rain at the window'
  )
  await page.setViewportSize({ width: 320, height: 640 })
  await post.click()
  await expect(page.getByLabel('Title', { exact: true })).toBeEditable()
  await expect(page.getByRole('button', { name: 'Publish' })).toBeInViewport({
    ratio: 1,
  })
})
