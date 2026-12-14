import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fromMarkdown } from '../src/client/files'

test('install, sign in, publish a revision and restrict its image', async ({
  page,
  browser,
  request,
}, testInfo) => {
  const password = randomUUID()
  page.on('pageerror', e => console.error(e.message))
  expect((await request.get('/api/v1/posts')).status()).toBe(401)
  await page.goto('/admin')
  await expect(
    page.getByRole('heading', { name: 'Set up your blog' })
  ).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('setup.png') })
  await page.getByLabel('Setup key').fill(process.env.TEST_SETUP_KEY!)
  await page.getByLabel('Site name').fill('Journal')
  await page.getByLabel('Author').fill('Editor')
  await page.getByLabel('Username').fill('writer')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create blog' }).click()
  const newPost = page.getByRole('button', { name: 'New', exact: true })
  await expect(newPost).toBeVisible({ timeout: 12000 })
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Username').fill('writer')
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText('credentials')
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await newPost.click()
  await page.getByLabel('Title', { exact: true }).fill('A first entry')
  const body = page.locator('.cm-content')
  await body.fill('## Introduction\n\nThis is **published**.\n\n')
  await page.keyboard.press('Control+End')
  const upload = page.waitForResponse(r => r.url().includes('/api/v1/media?'))
  await page.locator('input[accept*="image/png"]').setInputFiles({
    name: 'sample.png',
    mimeType: 'image/png',
    buffer: await page.screenshot(),
  })
  const response = await upload
  expect(response.status()).toBe(201)
  const image = (await response.json()).url
  expect((await request.get(image)).status()).toBe(404)
  await page.getByRole('button', { name: 'Split', exact: true }).click()
  await expect(page.locator('article strong')).toHaveText('published')
  await page.screenshot({ path: testInfo.outputPath('editor.png') })
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByText('View', { exact: true })).toBeVisible()
  expect((await request.get(image)).status()).toBe(200)
  const first = await page.request.get('/api/v1/posts')
  const [entry] = await first.json()
  const draft = await (
    await page.request.get('/api/v1/posts/' + entry.id)
  ).json()
  expect(
    (
      await page.request.put('/api/v1/posts', {
        data: { ...draft, version: draft.version - 1 },
        headers: { Origin: new URL(page.url()).origin },
      })
    ).status()
  ).toBe(409)
  await body.fill('Unpublished changes')
  await page.keyboard.press('Control+s')
  await expect(page.locator('.editor header small')).not.toHaveText('Unsynced')
  const visitor = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  })
  await visitor.goto(new URL('/posts/a-first-entry', page.url()).href)
  await expect(visitor.locator('article strong')).toHaveText('published')
  await expect(visitor.locator('body')).not.toContainText('Unpublished changes')
  await visitor.screenshot({ path: testInfo.outputPath('mobile.png') })
  await visitor.close()
  expect(await (await request.get('/feed.xml')).text()).toContain(
    'A first entry'
  )
  await page.getByLabel('Post settings').click()
  await page.getByRole('button', { name: 'Withdraw' }).click()
  await expect(page.getByText('View', { exact: true })).toHaveCount(0)
  expect((await request.get(image)).status()).toBe(404)
  expect((await request.get('/posts/a-first-entry')).status()).toBe(404)
  expect(await (await request.get('/api/v1/search?locale=en')).json()).toEqual(
    []
  )
  const origin = new URL(page.url()).origin
  const headers = { Origin: origin }
  const postId = randomUUID()
  const sample = process.env.INKHERON_SAMPLE
  const content = sample
    ? fromMarkdown(readFileSync(sample, 'utf8'))
    : fromMarkdown('# 中文长文\n\n' + '春天'.repeat(28000))
  const longPost = {
    ...content,
    slug: '中文长文',
    id: postId,
    content_id: randomUUID(),
    locale: 'zh-CN',
    kind: 'post',
    version: 0,
  }
  expect(
    (await page.request.put('/api/v1/posts', { headers, data: longPost })).ok()
  ).toBeTruthy()
  const endpoint = '/api/v1/posts/' + postId + '/publish'
  const data = { version: 1, visibility: 'public' }
  expect(
    (await page.request.post(endpoint, { headers, data })).ok()
  ).toBeTruthy()
  const publicPath = '/zh-CN/posts/中文长文'
  const longResponse = await request.get(publicPath)
  expect(longResponse.status()).toBe(200)
  expect((await longResponse.text()).length).toBeGreaterThan(40000)
  expect(await (await request.get('/zh-CN/atom.xml')).text()).toContain(
    content.title
  )
  expect(await (await request.get('/sitemap.xml')).text()).toContain(
    encodeURIComponent('中文长文')
  )
  expect(
    (
      await page.request.post(endpoint, {
        headers,
        data: { ...data, visibility: 'private' },
      })
    ).ok()
  ).toBeTruthy()
  expect((await request.get(publicPath)).status()).toBe(404)
  expect(await (await request.get('/zh-CN/feed.xml')).text()).not.toContain(
    content.title
  )
  expect(
    (await page.request.post(endpoint, { headers, data })).ok()
  ).toBeTruthy()
  expect((await request.get(publicPath)).status()).toBe(200)
  await page.getByLabel('Close', { exact: true }).click()
  await page.getByLabel('Back', { exact: true }).click()
  await newPost.click()
  await page.context().setOffline(true)
  await page.getByLabel('Title', { exact: true }).fill('Offline entry')
  await body.fill('Local text')
  await page.keyboard.press('Control+s')
  await expect(page.getByRole('alert')).toContainText('Cannot sync')
  await page.context().setOffline(false)
  await expect(page.locator('.editor header small')).toHaveText('Saved')
  await page.getByLabel('Back', { exact: true }).click()
  await expect(page.getByText('Offline entry')).toBeVisible()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({
    path: testInfo.outputPath('dashboard.png'),
    animations: 'disabled',
  })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390)
  await page.getByText('Offline entry', { exact: true }).click()
  await expect(body).toHaveText('Local text')
  await page.context().setOffline(true)
  await body.fill('Restored after a reload')
  await page.keyboard.press('Control+s')
  await expect(page.getByRole('alert')).toContainText('Cannot sync')
  await page.goto('about:blank')
  await page.context().setOffline(false)
  await page.goto('/admin')
  await page.getByText('Offline entry', { exact: true }).click()
  await page.getByRole('button', { name: 'Load local' }).click()
  await expect(body).toHaveText('Restored after a reload')
  await page.getByLabel('Back', { exact: true }).click()
  await page.getByRole('button', { name: 'Switch language' }).click()
  await expect(page.getByRole('heading', { name: '文章' })).toBeVisible()
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await expect(page.getByLabel('站点名称')).toHaveValue('Journal')
})
