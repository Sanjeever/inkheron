import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { openEditor, section } from './site'
import { checkPublishedArticle } from './reading-checks'
test('publish and withdraw an illustrated post, then recover offline edits', async ({
  page,
  browser,
  request,
}, testInfo) => {
  const { body, chooseMode, newPost } = await openEditor(page)
  const origin = new URL(page.url()).origin
  const headers = { Origin: origin }
  await page.getByLabel('Title', { exact: true }).fill('A first entry')
  await chooseMode('Source')
  const source =
    '## Introduction\n\nThis is **published**. Read [the journal](/) or use `pnpm dev`.\n\n'
  const example =
    source + '### Getting started\n\n```ts\nconst day = 14\n```\n\n'
  await body.fill(
    '::: tip\nEdit here\n:::\n\n::: custom\nPreserve this\n:::\n\nOutside'
  )
  await chooseMode('Visual editor')
  await expect(body.locator('.tip')).toContainText('Edit here')
  await expect(body.locator('.visual__source')).toContainText('::: custom')
  await body.locator('p').last().click()
  await page.keyboard.press('End')
  await page.keyboard.type(' ')
  await page.keyboard.press('ControlOrMeta+Shift+m')
  await page.getByLabel('LaTeX').fill('a+b')
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(body.locator('.expression--math-inline .katex')).toBeVisible()
  await chooseMode('Source')
  await expect(body).toContainText('Outside $a+b$')
  await expect(body).toContainText('::: custom')
  await body.fill('~~~mermaid\ngraph TD\nA-->B\n~~~')
  await chooseMode('Split')
  await expect(page.locator('article img.diagram')).toBeVisible()
  await page.setViewportSize({ width: 850, height: 720 })
  await page.getByLabel('Post settings').click()
  const sourceMode = page.locator('#editor-options [data-mode=write]')
  await expect(sourceMode).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.editor__panes article')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('article img.diagram')).toBeVisible()
  await page.setViewportSize({ width: 320, height: 640 })
  await expect(sourceMode).toHaveAttribute('aria-pressed', 'true')
  await expect(body).toContainText('graph TD')
  await page.setViewportSize({ width: 1280, height: 850 })
  await expect(page.locator('article img.diagram')).toBeVisible()
  await chooseMode('Source')
  await body.fill(example)
  await page.keyboard.press('ControlOrMeta+Home')
  await page.keyboard.press('ControlOrMeta+b')
  await expect(body).toContainText('****')
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('button', { name: 'Outline' }).click()
  await page.getByRole('button', { name: '### Getting started' }).click()
  await expect(body).toBeFocused()
  await chooseMode('Visual editor')
  await expect(body.locator('h2,h3')).toHaveText([
    'Introduction',
    'Getting started',
  ])
  await expect(body.locator('strong')).toHaveText('published')
  await expect(body.locator('p code')).toHaveText('pnpm dev')
  await expect(body.locator('a')).toHaveText('the journal')
  await expect(body.locator('pre')).toContainText(['const day = 14'])
  await expect(body).not.toContainText('```')
  await body.locator('strong').click()
  await expect(body).not.toContainText('**published**')
  await page.keyboard.press('ControlOrMeta+End')
  await expect(body.locator('strong')).toHaveText('published')
  await page.screenshot({ path: testInfo.outputPath('live.png') })
  await chooseMode('Source')
  await expect(body).toContainText('## Introduction')
  await expect(body).toContainText('[the journal](/)')
  await body.focus()
  await page.keyboard.press('ControlOrMeta+End')
  const upload = page.waitForResponse(
    r => r.request().method() === 'POST' && r.url().includes('/api/v1/media?')
  )
  await page.getByRole('button', { name: 'Insert image' }).click()
  await page.locator('input[accept*="image/png"]').setInputFiles({
    name: 'sample.png',
    mimeType: 'image/png',
    buffer: await page.screenshot(),
  })
  const response = await upload
  expect(response.status()).toBe(201)
  const image = (await response.json()).url
  expect((await request.get(image)).status()).toBe(404)
  await chooseMode('Visual editor')
  await expect(body.locator('img[src]')).toHaveAttribute('src', image)
  await expect(body.locator('img[src]')).toHaveJSProperty('complete', true)
  expect(
    await body
      .locator('img[src]')
      .evaluate(img => (img as HTMLImageElement).naturalWidth)
  ).toBeGreaterThan(0)
  await body.locator('img[src]').click()
  await page.getByLabel('Alt text').fill('Editor')
  await page.getByLabel('Caption').fill('In the editor')
  await page.getByLabel('Width (px)').fill('420')
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(body.locator('img[src]')).toHaveAttribute('width', '420')
  await chooseMode('Split')
  await expect(page.locator('article .captioned small')).toHaveText(
    'In the editor'
  )
  await expect(page.locator('article strong')).toHaveText('published')
  await page.screenshot({ path: testInfo.outputPath('editor.png') })
  await page.getByRole('button', { name: 'Publish · Public' }).click()
  await expect(page.getByText('View', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Publish changes/ })
  ).toHaveCount(0)
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.getByRole('button', { name: 'Copy link' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    origin + '/posts/a-first-entry'
  )
  expect((await request.get(image)).status()).toBe(200)
  const first = await page.request.get('/api/v1/posts')
  const [entry] = await first.json()
  const imageApi = '/api/v1/media/' + image.split('/').pop()
  const orphanUrl = '/api/v1/media?owner=' + entry.id + '&name=orphan.png'
  const uploadHeaders = { ...headers, 'Content-Type': 'image/png' }
  await test.step('reject invalid images and protect referenced media', async () => {
    const invalid = await page.request.post(orphanUrl, {
      headers: uploadHeaders,
      data: Buffer.from('not an image'),
    })
    expect(invalid.status()).toBe(415)
    const cached = await request.get(image)
    expect(cached.headers()['server-timing']).toContain('media_hit')
    const bytes = await cached.body()
    const mismatch = await page.request.post(orphanUrl, {
      headers: { ...headers, 'Content-Type': 'image/jpeg' },
      data: bytes,
    })
    expect(mismatch.status()).toBe(415)
    expect((await page.request.delete(imageApi, { headers })).status()).toBe(
      409
    )
    expect((await request.get('/api/v1/media')).status()).toBe(401)
    const orphan = await page.request.post(orphanUrl, {
      headers: uploadHeaders,
      data: bytes,
    })
    expect(orphan.status()).toBe(201)
    const { url } = await orphan.json()
    const id = url.split('/').pop()
    const { site } = await (
      await page.request.get('/api/v1/auth/status')
    ).json()
    const save = (logo_id: string | null, avatar_id: string | null) =>
      page.request.put('/api/v1/settings', {
        headers,
        data: { ...site, logo_id, avatar_id },
      })
    expect((await save(randomUUID(), null)).status()).toBe(409)
    expect((await request.get(url)).status()).toBe(404)
    expect((await save(id, id)).ok()).toBe(true)
    expect((await request.get(url)).ok()).toBe(true)
    const home = await browser.newPage({ javaScriptEnabled: false })
    await home.goto(origin)
    await expect(home.locator('.mast .logo img')).toHaveAttribute('src', url)
    await expect(home.locator('link[rel="icon"]')).toHaveAttribute('href', url)
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
      'href',
      '/heron.svg'
    )
    expect(await (await page.request.get('/api/v1/media')).json()).toEqual([])
    const asset = '/api/v1/media/' + id
    expect((await page.request.delete(asset, { headers })).status()).toBe(409)
    const refs = await page.request.get(asset + '?library&offset=0')
    expect(await refs.json()).toMatchObject([
      { state: 'logo' },
      { state: 'avatar' },
    ])
    expect((await save(null, id)).ok()).toBe(true)
    expect((await request.get(url)).ok()).toBe(true)
    await home.reload()
    await expect(home.locator('.mast .logo img')).toHaveAttribute(
      'src',
      '/heron.svg'
    )
    await expect(home.locator('link[rel="icon"]')).toHaveAttribute(
      'href',
      '/heron.svg'
    )
    await home.close()
    expect((await save(null, null)).ok()).toBe(true)
    expect((await request.get(url)).status()).toBe(404)
  })
  const draft = await (
    await page.request.get('/api/v1/posts/' + entry.id)
  ).json()
  expect(draft.markdown.startsWith(example)).toBe(true)
  expect(
    (
      await page.request.put('/api/v1/posts', {
        headers,
        data: { ...draft, locale: 'zh-CN' },
      })
    ).status()
  ).toBe(409)
  expect(
    (
      await page.request.put('/api/v1/posts', {
        data: { ...draft, version: draft.version - 1 },
        headers: { Origin: new URL(page.url()).origin },
      })
    ).status()
  ).toBe(409)
  await body.fill('Unpublished changes')
  await expect(
    page.getByRole('button', { name: /Publish changes/ })
  ).toBeVisible()
  await page.keyboard.press('Control+s')
  await expect(page.locator('.editor header small')).toHaveText(
    'Changes saved, not published'
  )
  const visitor = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  })
  await visitor.goto(new URL('/posts/a-first-entry', page.url()).href)
  await expect(visitor.locator('article strong')).toHaveText('published')
  await expect(visitor.locator('.mast__links a')).toHaveText(['Archive'])
  await expect(visitor.locator('.mast__options a')).toHaveCount(0)
  await expect(visitor.locator('body')).not.toContainText('Unpublished changes')
  await visitor.screenshot({ path: testInfo.outputPath('mobile.png') })
  await visitor.close()
  await checkPublishedArticle(page, image, testInfo)
  expect(await (await request.get('/feed.xml')).text()).toContain(
    'A first entry'
  )
  await page.getByLabel('Post settings').click()
  await page.getByRole('button', { name: 'Withdraw' }).click()
  await expect(page.getByText('View', { exact: true })).toHaveCount(0)
  expect((await request.get(image)).status()).toBe(404)
  expect((await request.get('/posts/a-first-entry')).status()).toBe(404)
  expect(
    await (await request.get('/api/v1/search?locale=en&q=journal')).json()
  ).toEqual([])
  expect((await page.request.delete(imageApi, { headers })).status()).toBe(409)
  await page.getByLabel('Close', { exact: true }).click()
  await page.getByLabel('Back', { exact: true }).click()
  await newPost.click()
  await page.getByRole('button', { name: 'Insert image', exact: true }).click()
  await page.getByRole('button', { name: 'sample.png' }).click()
  await expect(page.locator('.editor-panel')).toContainText('History')
  await page.getByRole('button', { name: 'Use image' }).click()
  await expect(body).toBeFocused()
  await expect(body.locator('img[src]')).toHaveAttribute('src', image)
  await page.context().setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  await page.getByLabel('Title', { exact: true }).fill('Offline entry')
  await body.fill('Local text')
  await page.keyboard.press('Control+s')
  await expect(page.getByRole('alert')).toContainText('Cannot sync')
  await expect(page.locator('.editor header small')).toHaveText(
    'Saved on this device'
  )
  await page.context().setOffline(false)
  await expect(page.locator('.editor header small')).toHaveText('Draft saved')
  await page.getByLabel('Back', { exact: true }).click()
  await expect(page.getByText('Offline entry')).toBeVisible()
  await test.step('filter drafts and permanently delete only a trashed translation', async () => {
    await page.getByLabel('Filter', { exact: true }).selectOption('draft')
    const id = randomUUID()
    await page.request.put('/api/v1/posts', {
      headers,
      data: {
        ...draft,
        id,
        content_id: randomUUID(),
        version: 0,
        title: 'Discardable',
      },
    })
    await page.getByRole('searchbox').fill('Discardable')
    await page.getByLabel('Select Discardable').check()
    await page.getByText('Move to trash', { exact: true }).click()
    await page.getByRole('link', { name: 'Trash' }).click()
    await page.getByLabel('Select Discardable').check()
    page.once('dialog', dialog => dialog.accept())
    await page.getByText('Delete permanently').click()
    await expect(page.getByText('Discardable')).toHaveCount(0)
    expect((await page.request.get('/api/v1/posts/' + id)).status()).toBe(404)
    await section(page, 'Posts')
    await expect(page.getByText('Offline entry')).toBeVisible()
  })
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
  await test.step('restore the editor on reload and save before browser back', async () => {
    await expect(page).toHaveURL(/edit=/)
    await page.reload()
    await expect(body).toHaveText('Local text')
    await body.fill('Local text revised')
    await page.getByRole('button', { name: 'Change visibility' }).click()
    const audience = page.getByRole('combobox', { name: 'Visibility' })
    await expect(audience).toBeFocused()
    await page.setViewportSize({ width: 320, height: 480 })
    await audience.selectOption('unlisted')
    await expect
      .poll(() =>
        page.evaluate(() => {
          const bottom = document
            .querySelector('.editor header')!
            .getBoundingClientRect().bottom
          return (
            document.querySelector('.editor-panel')!.getBoundingClientRect()
              .top - bottom
          )
        })
      )
      .toBe(0)
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await expect(page.locator('#editor-options')).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')
    await expect(page.locator('#editor-options')).toBeHidden()
    await expect(audience).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await audience.selectOption('private')
    await page.getByLabel('Publish at').fill('2042-03-04T17:30')
    await page.goBack()
    await expect(
      page.getByRole('button', { name: 'Offline entry', exact: true })
    ).toBeVisible()
    await page.goForward()
    await expect(body).toBeEditable()
    await expect(body).toHaveText('Local text revised')
    await page.reload()
    await expect(
      page.getByRole('button', { name: 'Schedule · Only me' })
    ).toBeVisible()
    await page.getByLabel('Post settings').click()
    await expect(page.getByLabel('Publish at')).toHaveValue('2042-03-04T17:30')
    await page.getByLabel('Publish at').fill('')
    await page.keyboard.press('ControlOrMeta+s')
    await expect(page.locator('.editor header small')).toHaveText('Draft saved')
    await page.reload()
    await expect(
      page.getByRole('button', { name: 'Save privately' })
    ).toBeVisible()
  })
  await test.step('resolve a concurrent draft update without losing the other device version', async () => {
    const [row] = await (
      await page.request.get('/api/v1/posts?q=Offline')
    ).json()
    const other = await (
      await page.request.get('/api/v1/posts/' + row.id)
    ).json()
    expect(
      (
        await page.request.put('/api/v1/posts', {
          headers,
          data: { ...other, markdown: 'Second device' },
        })
      ).ok()
    ).toBeTruthy()
    await body.fill('Local changes')
    await page.keyboard.press('Control+s')
    await page.getByText('Compare server draft').click()
    await expect(body).toHaveText('Second device')
    await page.getByText('Local draft', { exact: true }).click()
    await expect(page.locator('.editor__local-copy pre')).toHaveText(
      'Local changes'
    )
    await page.getByText('Use server').click()
    await expect(page.locator('.editor__local-copy')).toHaveCount(0)
    await expect(body).toHaveText('Second device')
  })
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
  await section(page, '设置')
  await expect(page.getByLabel('站点名称')).toHaveValue('Journal')
  await test.step('review unused images before removal', async () => {
    await section(page, '媒体库')
    await page.getByRole('link', { name: '图片清理' }).click()
    await page.getByRole('button', { name: '扫描' }).click()
    await expect(page.locator('.media-cleanup__name')).toHaveCount(1)
    await expect(page.locator('.media-cleanup__name')).toContainText(
      'orphan.png'
    )
    const asset = await page
      .locator('.media-cleanup__name')
      .getAttribute('href')
    await page.screenshot({
      path: testInfo.outputPath('settings.png'),
      fullPage: true,
    })
    await page.getByRole('button', { name: '删除', exact: true }).click()
    await page.getByRole('button', { name: '永久删除' }).click()
    await expect(page.getByText('没有未引用的图片')).toBeVisible()
    expect((await page.request.get(asset!)).status()).toBe(404)
  })
})
