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
  const source =
    '## Introduction\n\nThis is **published**. Read [the journal](/) or use `pnpm dev`.\n\n'
  const example =
    source + '### Getting started\n\n```ts\nconst day = 14\n```\n\n'
  await body.fill(example)
  await page.getByRole('button', { name: 'Live preview' }).click()
  await expect(body.locator('.live-heading')).toHaveText([
    'Introduction',
    'Getting started',
  ])
  await expect(body.locator('.live-strong')).toHaveText('published')
  await expect(body.locator('.live-code')).toHaveText('pnpm dev')
  await expect(body.locator('.live-link')).toHaveText('the journal')
  await body.locator('.live-strong').click()
  await expect(body).toContainText('**published**')
  await page.keyboard.press('Control+End')
  await expect(body.locator('.live-strong')).toHaveText('published')
  await page.screenshot({ path: testInfo.outputPath('live.png') })
  await page.getByRole('button', { name: 'Source' }).click()
  await expect(body).toContainText('## Introduction')
  await expect(body).toContainText('[the journal](/)')
  await body.focus()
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
  expect(draft.markdown.startsWith(example)).toBe(true)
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
  await test.step('navigate headings and copy the original code', async () => {
    const reader = await page.context().newPage()
    await reader
      .context()
      .grantPermissions(['clipboard-write', 'clipboard-read'])
    await reader.goto('/posts/a-first-entry')
    const chapter = reader.getByRole('navigation', { name: 'On this page' })
    await expect(chapter.getByText('Introduction')).toHaveAttribute(
      'aria-current',
      'location'
    )
    await reader.getByRole('button', { name: 'Copy code' }).click()
    await expect(reader.getByRole('button', { name: 'Copied' })).toBeVisible()
    const clipboard = await reader.evaluate(() =>
      navigator.clipboard.readText()
    )
    expect(clipboard.replaceAll('\r\n', '\n')).toBe('const day = 14\n')
    await reader.screenshot({ path: testInfo.outputPath('contents.png') })
    await reader.setViewportSize({ width: 390, height: 600 })
    await reader.locator('summary').filter({ hasText: 'On this page' }).click()
    await chapter.getByText('Getting started').click()
    await expect(reader).toHaveURL(/#section-\d+$/)
    await expect(reader.locator('.inlineOutline')).not.toHaveAttribute('open')
    await reader.close()
  })
  await test.step('read and adjust text with browser storage disabled', async () => {
    const reader = await page.context().newPage()
    await reader.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Storage blocked', 'SecurityError')
        },
      })
    })
    await reader.goto('/posts/a-first-entry')
    await reader.getByLabel('Reading settings').click()
    await expect(reader.getByRole('alert')).toContainText('could not be saved')
    await reader.getByRole('button', { name: 'Larger text' }).click()
    await expect(reader.locator('article')).toHaveCSS('font-size', '19px')
    await expect(reader.locator('article strong')).toHaveText('published')
    await reader.close()
  })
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
    : fromMarkdown(
        '# 中文长文\n\n## 春天的风\n\n' +
          '三月，江边的柳树开始发芽。清晨的渡船离开码头，水面漾开一圈波纹。\n\n'.repeat(
            1600
          )
      )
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
  await test.step('remember reading preferences and resume without overriding deep links', async () => {
    const reader = await page.context().newPage()
    const article = reader.locator('article')
    await reader.goto(publicPath)
    await reader.getByLabel('阅读设置').click()
    await reader.getByRole('button', { name: '增大字号' }).click()
    await reader.getByRole('button', { name: '宽', exact: true }).click()
    await reader.getByRole('button', { name: '衬线', exact: true }).click()
    await reader.getByRole('button', { name: '宽松' }).click()
    await expect(article).toHaveCSS('font-size', '19px')
    await expect(reader.locator('.fontSize output')).toHaveText('19px')
    await expect(article).toHaveAttribute('data-spacing', 'loose')
    await expect(reader.locator('.paper')).toHaveAttribute('data-width', 'wide')
    await reader.screenshot({
      path: testInfo.outputPath('reader.png'),
      animations: 'disabled',
    })
    await reader.keyboard.press('Escape')
    await expect(reader.getByRole('button', { name: '增大字号' })).toBeHidden()
    await reader.evaluate(() => scrollTo(0, 4200))
    await expect(reader.getByLabel('返回顶部')).toBeVisible()
    await reader.goto('/')
    await reader.goto(publicPath)
    await expect(article).toHaveAttribute('data-font', 'serif')
    await expect(article).toHaveCSS('font-size', '19px')
    await reader.getByRole('button', { name: /继续阅读/ }).click()
    await expect
      .poll(() => reader.evaluate(() => scrollY))
      .toBeGreaterThan(3500)
    await reader.goto('/')
    await reader.goto(publicPath + '#section-0')
    await expect(reader.getByRole('button', { name: /继续阅读/ })).toHaveCount(
      0
    )
    await reader.setViewportSize({ width: 390, height: 844 })
    await reader.emulateMedia({ colorScheme: 'dark' })
    await reader.getByLabel('阅读设置').click()
    await reader.screenshot({
      path: testInfo.outputPath('reading-mobile.png'),
      animations: 'disabled',
    })
    await expect(article).toHaveCSS('font-size', '17px')
    await expect(reader.locator('.fontSize output')).toHaveText('17px')
    await reader.getByRole('button', { name: '重置' }).click()
    await expect(article).toHaveCSS('font-size', '16px')
    expect(
      await reader.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390)
    await reader.close()
  })
  await page.getByLabel('Close', { exact: true }).click()
  await page.getByLabel('Back', { exact: true }).click()
  await newPost.click()
  await page.context().setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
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
  await page.waitForFunction(() => !navigator.onLine)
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
