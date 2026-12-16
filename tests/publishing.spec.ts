import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import {
  ZipReader,
  TextWriter,
  ZipWriter,
  Uint8ArrayWriter,
  Uint8ArrayReader,
  TextReader,
} from '@zip.js/zip.js'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { fromMarkdown } from '../src/client/files'
import { deriveReaderKey } from '../src/shared/reader-key'

async function fitsScreen(page: Page) {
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

async function section(page: Page, name: string) {
  await expect(page.locator('.dashboard')).toBeVisible()
  const menu = page.getByRole('button', { name: /Navigation menu|导航菜单/ })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('link', { name, exact: true }).click()
  await expect(
    page.getByRole('heading', { level: 1, name, exact: true })
  ).toBeVisible()
}

test('install, sign in, publish a revision and restrict its image', async ({
  page,
  browser,
  request,
}, testInfo) => {
  const password = randomUUID()
  const updatedKey = randomUUID()
  const origin = new URL(testInfo.project.use.baseURL!).origin
  const headers = { Origin: origin }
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
  const newPost = page.getByRole('button', { name: 'Write post', exact: true })
  await expect(newPost).toBeVisible({ timeout: 12000 })
  await expect(page.locator('#admin-nav a')).toHaveText([
    'Posts',
    'Pages',
    'Media',
    'Settings',
  ])
  await page.screenshot({ path: testInfo.outputPath('writing-home.png') })
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Username').fill('writer')
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText('credentials')
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await test.step('navigate the admin with stable URLs and independent sidebar scrolling', async () => {
    await expect(newPost).toBeVisible()
    await page.setViewportSize({ width: 1024, height: 540 })
    await section(page, 'Settings')
    await expect(page).toHaveURL(/tab=settings/)
    await page.reload()
    await expect(page.getByLabel('Site name')).toHaveValue('Journal')
    await expect(page.getByLabel('Post permalink pattern')).toHaveCount(0)
    await page.getByRole('link', { name: 'Advanced' }).click()
    if (process.env.WORKERS_CI_COMMIT_SHA)
      await expect(page.locator('.settingsBody code')).toHaveText(
        process.env.WORKERS_CI_COMMIT_SHA.slice(0, 8)
      )
    await expect(
      page.getByLabel('Show translation tools on this device')
    ).not.toBeChecked()
    await page.getByRole('link', { name: 'Site', exact: true }).click()
    await fitsScreen(page)
    await page.getByLabel('Site name').fill('Journal ')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Saved' })).toBeDisabled()
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(
      page.getByRole('button', { name: 'Sign out', exact: true })
    ).toBeInViewport()
    expect(await page.locator('.dashboard aside').boundingBox()).toMatchObject({
      y: 0,
      height: 540,
    })
    await section(page, 'Media')
    await expect(page.getByText('No images yet')).toBeVisible()
    const chooseImage = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Upload images' }).press('Enter')
    await (
      await chooseImage
    ).setFiles([
      {
        name: 'screen.png',
        mimeType: 'image/png',
        buffer: await page.screenshot(),
      },
      {
        name: 'broken.png',
        mimeType: 'image/png',
        buffer: Buffer.from('invalid'),
      },
    ])
    await expect(page.getByRole('alert')).toContainText('broken.png')
    await page.getByRole('button', { name: 'screen.png' }).click()
    await expect(page.getByText('No references')).toBeVisible()
    page.once('dialog', d => d.accept())
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page.getByText('No images yet')).toBeVisible()
    await page.goBack()
    await expect(page.getByLabel('Site name')).toBeVisible()
    await page.goForward()
    await expect(page.getByRole('heading', { name: 'Media' })).toBeVisible()
    await page.setViewportSize({ width: 320, height: 620 })
    const menu = page.getByRole('button', { name: 'Navigation menu' })
    const heading = page.getByRole('heading', { name: 'Media' })
    const position = await heading.boundingBox()
    await menu.press('Enter')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Posts' })).toBeFocused()
    expect(await heading.boundingBox()).toEqual(position)
    await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeFocused()
    await expect(page.locator('.dashboard nav')).toBeHidden()
    await menu.click()
    await page.mouse.click(2, 410)
    await expect(page.locator('.dashboard nav')).toBeHidden()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await section(page, 'Posts')
    await expect(page.locator('.dashboard main')).toHaveCSS(
      'animation-name',
      'none'
    )
    await expect(page.locator('.dashboard nav')).toBeHidden()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(320)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize({ width: 1280, height: 850 })
  })
  await newPost.click()
  await expect(page.locator('.cm-content')).toBeVisible()
  await page.reload()
  await expect(page.locator('.cm-content')).toBeVisible()
  await fitsScreen(page)
  await page.getByLabel('Post settings').click()
  const sheet = await page.locator('.sheet').boundingBox()
  const settings = await page.locator('.panel').boundingBox()
  expect(sheet!.x + sheet!.width).toBeLessThanOrEqual(settings!.x)
  await expect(
    page.getByRole('button', { name: 'Close', exact: true })
  ).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Post settings')).toBeFocused()
  await page.getByLabel('Title', { exact: true }).fill('A first entry')
  const body = page.locator('.cm-content')
  await expect(page.locator('.sheet.live')).toBeVisible()
  async function chooseMode(name: string) {
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('button', { name, exact: true }).click()
  }
  await page.keyboard.press('Enter')
  await expect(body).toBeFocused()
  await test.step('write paragraphs, verse and lists and paste formatted text', async () => {
    await page.keyboard.type('One')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Two')
    await page.keyboard.press('Shift+Enter')
    await page.keyboard.type('Three')
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
    await expect(page.locator('article p')).toHaveCount(2)
    await expect(page.locator('article p br')).toHaveCount(1)
    await page.getByRole('button', { name: 'Resume editing' }).click()
    await body.fill('Apples\nPears')
    await page.keyboard.press('ControlOrMeta+a')
    await page.getByRole('button', { name: 'Numbered list' }).click()
    await expect(body.locator('.cm-line')).toHaveText(['1. Apples', '2. Pears'])
    await page.getByRole('button', { name: 'Bulleted list' }).click()
    await expect(body.locator('.cm-line')).toHaveText(['- Apples', '- Pears'])
    await page.keyboard.press('ControlOrMeta+a')
    await body.evaluate(el => {
      const clipboardData = new DataTransfer()
      clipboardData.setData(
        'text/html',
        '<p>First <strong>light</strong></p><p><a href="https://example.org/">Second</a></p>'
      )
      el.dispatchEvent(
        new ClipboardEvent('paste', {
          clipboardData,
          bubbles: true,
          cancelable: true,
        })
      )
    })
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
    await expect(page.locator('article strong')).toHaveText('light')
    await expect(page.locator('article a')).toHaveText('Second')
    await page.getByRole('button', { name: 'Resume editing' }).click()
    await body.fill('')
    await body.focus()
  })
  await test.step('insert links and edit a table without entering Markdown', async () => {
    await page.getByRole('button', { name: 'Heading 2' }).click()
    await page.keyboard.type('Journal')
    await page.getByLabel('Title', { exact: true }).focus()
    await expect(body.locator('.live-heading')).toHaveText('Journal')
    await page.getByRole('button', { name: 'Heading 2' }).click()
    await expect(body).toHaveText('Journal')
    await page.keyboard.press('ControlOrMeta+a')
    await page.getByRole('button', { name: 'Bold', exact: true }).click()
    await page.getByLabel('Title', { exact: true }).focus()
    await expect(body.locator('.live-strong')).toHaveText('Journal')
    await page.getByRole('button', { name: 'Bold', exact: true }).click()
    await expect(body).toHaveText('Journal')
    await page.keyboard.press('ControlOrMeta+k')
    await expect(page.getByLabel('Link text')).toHaveValue('Journal')
    await page.getByLabel('URL', { exact: true }).fill('https://example.org')
    await page.getByRole('button', { name: 'Insert', exact: true }).click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.getByRole('button', { name: 'Table', exact: true }).click()
    await page.getByLabel('Row 1 column 1').fill('Place')
    await page.getByLabel('Row 2 column 1').fill('Paris')
    await page.getByRole('button', { name: 'Insert', exact: true }).click()
    await expect(body).toBeFocused()
    await body.locator('.live-row').filter({ hasText: 'Paris' }).click()
    await expect(page.getByLabel('Row 2 column 1')).toHaveValue('Paris')
    await page.getByLabel('Row 2 column 1').fill('Kyoto')
    await page.getByRole('button', { name: 'Update table' }).click()
    await page.screenshot({ path: testInfo.outputPath('table.png') })
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
    await expect(page.locator('article td').first()).toHaveText('Kyoto')
    await expect(page.locator('article a')).toHaveAttribute(
      'href',
      'https://example.org'
    )
    await page.getByRole('button', { name: 'Resume editing' }).click()
  })
  const source =
    '## Introduction\n\nThis is **published**. Read [the journal](/) or use `pnpm dev`.\n\n'
  const example =
    source + '### Getting started\n\n```ts\nconst day = 14\n```\n\n'
  await body.fill('~~~mermaid\ngraph TD\nA-->B\n~~~')
  await chooseMode('Split')
  await expect(page.locator('article img.diagram')).toBeVisible()
  await page.setViewportSize({ width: 850, height: 720 })
  await page.getByLabel('Post settings').click()
  const sourceMode = page.locator('#editor-options .write')
  await expect(sourceMode).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.panes article')).toHaveCount(0)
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
  await chooseMode('Live preview')
  await expect(body.locator('.live-heading')).toHaveText([
    'Introduction',
    'Getting started',
  ])
  await expect(body.locator('.live-strong')).toHaveText('published')
  await expect(body.locator('.live-code')).toHaveText('pnpm dev')
  await expect(body.locator('.live-link')).toHaveText('the journal')
  await expect(body.locator('.live-block')).toContainText(['const day = 14'])
  await expect(body).not.toContainText('```')
  await body.locator('.live-strong').click()
  await expect(body).toContainText('**published**')
  await page.keyboard.press('ControlOrMeta+End')
  await expect(body.locator('.live-strong')).toHaveText('published')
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
  await chooseMode('Live preview')
  await expect(body.locator('img.live-image')).toHaveAttribute('src', image)
  await expect(body.locator('img.live-image')).toHaveJSProperty(
    'complete',
    true
  )
  expect(
    await body
      .locator('img.live-image')
      .evaluate(img => (img as HTMLImageElement).naturalWidth)
  ).toBeGreaterThan(0)
  await chooseMode('Split')
  await expect(page.locator('article strong')).toHaveText('published')
  await page.screenshot({ path: testInfo.outputPath('editor.png') })
  await page.getByRole('button', { name: 'Publish · Public' }).click()
  await expect(page.getByText('View', { exact: true })).toBeVisible()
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
    const save = (logo_id: string | null, favicon_id: string | null) =>
      page.request.put('/api/v1/settings', {
        headers,
        data: { ...site, logo_id, favicon_id },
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
      { state: 'favicon' },
    ])
    expect((await save(null, id)).ok()).toBe(true)
    expect((await request.get(url)).ok()).toBe(true)
    await home.reload()
    await expect(home.locator('.mast .logo img')).toHaveAttribute(
      'src',
      '/heron.svg'
    )
    await expect(home.locator('link[rel="icon"]')).toHaveAttribute('href', url)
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
  await expect(visitor.locator('.menuLinks a')).toHaveText(['Archive'])
  await expect(visitor.locator('.siteOptions a')).toHaveCount(0)
  await expect(visitor.locator('body')).not.toContainText('Unpublished changes')
  await visitor.screenshot({ path: testInfo.outputPath('mobile.png') })
  await visitor.close()
  await test.step('navigate headings and copy the original code', async () => {
    const reader = await page.context().newPage()
    await reader
      .context()
      .grantPermissions(['clipboard-write', 'clipboard-read'])
    const response = await reader.goto('/posts/a-first-entry')
    await expect(reader.locator('link[rel=canonical]')).toHaveAttribute(
      'href',
      origin + '/posts/a-first-entry'
    )
    await expect(reader.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      origin + image
    )
    const schema = JSON.parse(
      (await reader
        .locator('script[type="application/ld+json"]')
        .textContent()) ?? '{}'
    )
    expect(schema['@type']).toBe('BlogPosting')
    expect(schema.author.name).toBe('Editor')
    expect(response?.headers()['server-timing']).toContain('render_hit')
    const chapter = reader.getByRole('navigation', { name: 'On this page' })
    await expect(chapter.getByText('Introduction')).toHaveAttribute(
      'aria-current',
      'location'
    )
    const assets = await reader.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map(r => new URL(r.name).pathname)
        .filter(name => name.endsWith('.js'))
    )
    const scripts = [...new Set(assets)].map(name => ({
      name,
      bytes: gzipSync(readFileSync('dist/client' + name)).length,
    }))
    const inline = await reader.evaluate(
      html =>
        Array.from(new DOMParser().parseFromString(html, 'text/html').scripts)
          .filter(s => !s.src)
          .map(s => s.text)
          .join('\n'),
      await response!.text()
    )
    const total = scripts.reduce(
      (sum, file) => sum + file.bytes,
      gzipSync(inline).length
    )
    console.log('Article scripts (gzip bytes)', total, scripts)
    expect(scripts.length).toBeGreaterThan(0)
    expect(total).toBeLessThanOrEqual(100000)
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
    await reader.getByRole('button', { name: 'Search' }).click()
    await reader.getByRole('searchbox').fill('JOURNAL')
    await expect(reader.locator('.searchBox mark')).toHaveText('journal')
    await expect(reader.locator('.searchBox small')).not.toContainText('![')
    await expect(reader.locator('.searchBox small')).not.toContainText(
      '**published**'
    )
    await reader.screenshot({ path: testInfo.outputPath('search.png') })
    await reader.keyboard.press('ArrowDown')
    await expect(reader.locator('.searchBox a').first()).toBeFocused()
    await reader.keyboard.press('ArrowUp')
    await expect(reader.getByRole('searchbox')).toBeFocused()
    await reader.keyboard.press('Escape')
    await expect(reader.locator('.searchBox')).toBeHidden()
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
  expect(
    await (await request.get('/api/v1/search?locale=en&q=journal')).json()
  ).toEqual([])
  expect((await page.request.delete(imageApi, { headers })).status()).toBe(409)
  await test.step('protect HTML, old URLs and cached images until the reader unlocks the post', async () => {
    const id = randomUUID()
    const post = {
      ...draft,
      id,
      content_id: randomUUID(),
      version: 0,
      slug: 'locked',
      title: 'Sealed letter',
      description: 'Confidential summary',
      tags: 'SecretTag',
      markdown: 'Hidden passage ![Photo](' + image + ')',
    }
    expect(
      (await page.request.put('/api/v1/posts', { headers, data: post })).ok()
    ).toBeTruthy()
    const secret = randomUUID()
    const key = await deriveReaderKey(secret, randomUUID())
    const publish = (reader_key?: typeof key) =>
      page.request.post('/api/v1/posts/' + id + '/publish', {
        headers,
        data: { version: 1, visibility: 'password', reader_key },
      })
    expect((await publish()).status()).toBe(422)
    expect((await publish(key)).ok()).toBeTruthy()
    const reader = await browser.newPage({
      locale: 'en-US',
      viewport: { width: 390, height: 844 },
    })
    for (const url of ['/', '/archive']) {
      const response = await reader.goto(origin + url)
      const source = await response!.text()
      for (const value of [
        post.description,
        post.tags,
        'Hidden passage',
        image,
        key.salt,
        key.proof,
      ])
        expect(source).not.toContain(value)
      await expect(
        reader.getByRole('link', { name: /Sealed letter.*Password protected/ })
      ).toHaveAttribute('href', '/posts/locked')
    }
    for (const url of ['/feed.xml', '/atom.xml', '/tags', '/sitemap.xml']) {
      const response = await request.get(url)
      expect(response.ok()).toBe(true)
      const source = await response.text()
      for (const value of [post.title, post.tags, '/posts/locked'])
        expect(source).not.toContain(value)
    }
    expect(
      await (await request.get('/api/v1/search?locale=en&q=Sealed')).json()
    ).toEqual([])
    const [locked] = await Promise.all([
      reader.waitForResponse(origin + '/posts/locked'),
      reader.getByRole('link', { name: /Sealed letter/ }).click(),
    ])
    const html = await locked.text()
    for (const value of [post.title, 'Hidden passage', image, key.proof])
      expect(html).not.toContain(value)
    await expect(reader.locator('meta[name=robots]')).toHaveAttribute(
      'content',
      /noindex/
    )
    expect((await reader.request.get(origin + image)).status()).toBe(404)
    await reader.screenshot({ path: testInfo.outputPath('locked.png') })
    await reader.getByLabel('Reading password').fill('not correct')
    await reader.getByRole('button', { name: 'Read article' }).click()
    await expect(reader.getByRole('alert')).toContainText('Incorrect')
    await reader.getByLabel('Reading password').fill(secret)
    await reader.getByRole('button', { name: 'Read article' }).click()
    await expect(reader.locator('article')).toContainText('Hidden passage')
    expect((await reader.request.get(origin + image)).status()).toBe(200)
    const { site } = await (
      await page.request.get('/api/v1/auth/status')
    ).json()
    expect(
      (
        await page.request.put('/api/v1/settings', {
          headers,
          data: { ...site, post_pattern: '/journal/{year}/{slug}' },
        })
      ).ok()
    ).toBeTruthy()
    const updated = await publish()
    const { path } = await updated.json()
    expect(path).toMatch(/^\/journal\/\d{4}\/locked$/)
    const alias = await request.get('/posts/locked', { maxRedirects: 0 })
    expect(alias.status()).toBe(308)
    expect(new URL(alias.headers().location, origin).pathname).toBe(path)
    expect((await request.get('/sitemap.xml')).status()).toBe(200)
    expect(await (await request.get('/feed.xml')).text()).not.toContain(
      post.title
    )
    expect(
      (await publish(await deriveReaderKey(updatedKey, randomUUID()))).ok()
    ).toBeTruthy()
    expect((await reader.request.get(origin + image)).status()).toBe(404)
    await reader.goto(origin + path)
    await expect(reader.getByLabel('Reading password')).toBeVisible()
    await reader.close()
    await page.request.put('/api/v1/settings', { headers, data: site })
    const other = { ...post, id: randomUUID(), content_id: randomUUID() }
    await page.request.put('/api/v1/posts', { headers, data: other })
    expect(
      (
        await page.request.post('/api/v1/posts/' + other.id + '/publish', {
          headers,
          data: { version: 1, visibility: 'public' },
        })
      ).status()
    ).toBe(409)
  })
  await test.step('publish page navigation separately from draft listing changes', async () => {
    const id = randomUUID()
    const entry = {
      ...draft,
      id,
      content_id: randomUUID(),
      version: 0,
      kind: 'page',
      title: 'Family letters',
      slug: 'letters',
      markdown: 'Private correspondence',
      description: 'Family summary',
      tags: 'FamilyTag',
    }
    expect(
      (await page.request.put('/api/v1/posts', { headers, data: entry })).ok()
    ).toBe(true)
    const editor = await page.context().newPage()
    await editor.goto('/admin?tab=page&edit=' + id)
    await editor.getByLabel('Page settings').click()
    const listed = editor.getByLabel('List publicly')
    await expect(listed).toHaveCount(0)
    await editor.getByLabel('Visibility').selectOption('password')
    await expect(listed).toBeChecked()
    await editor.getByLabel('Reading password').fill(randomUUID())
    await editor.getByLabel('Close', { exact: true }).click()
    await editor
      .getByRole('button', { name: 'Publish · Password protected' })
      .click()
    await expect(editor.locator('.editStatus small')).toHaveText('Published')
    await editor.getByLabel('Page settings').click()
    await listed.uncheck()
    await editor.getByRole('button', { name: 'Save draft' }).click()
    await expect(editor.locator('.editStatus small')).toHaveText(
      'Changes saved, not published'
    )
    await editor.reload()
    await editor.getByLabel('Page settings').click()
    await expect(listed).not.toBeChecked()
    const reader = await browser.newPage()
    const response = await reader.goto(origin)
    const source = await response!.text()
    for (const value of [entry.description, entry.markdown, entry.tags])
      expect(source).not.toContain(value)
    const link = reader.getByRole('link', {
      name: /Family letters.*Password protected/,
    })
    await expect(link).toHaveAttribute('href', '/letters')
    await expect(reader.locator('a.post')).toHaveCount(1)
    await reader.screenshot({ path: testInfo.outputPath('listed.png') })
    await reader.setViewportSize({ width: 320, height: 640 })
    await reader.emulateMedia({ colorScheme: 'dark' })
    await reader.getByLabel('Navigation menu').click()
    await expect(link).toBeVisible()
    await reader.screenshot({
      path: testInfo.outputPath('listed-mobile.png'),
      animations: 'disabled',
    })
    await link.click()
    await expect(reader.getByLabel('Reading password')).toBeVisible()
    await editor.getByLabel('Close', { exact: true }).click()
    await editor
      .getByRole('button', { name: 'Publish changes · Password protected' })
      .click()
    await expect(editor.locator('.editStatus small')).toHaveText('Published')
    await reader.goto(origin)
    await expect(reader.locator('a[href="/letters"]')).toHaveCount(0)
    expect(await (await request.get('/archive')).text()).not.toContain(
      '/letters'
    )
    await reader.goto(origin + '/letters')
    await expect(reader.getByLabel('Reading password')).toBeVisible()
    await reader.close()
    await editor.close()
  })
  await test.step('open the dashboard from the footer with and without a session', async () => {
    const guest = await browser.newPage({ locale: 'en-US' })
    await guest.goto(origin)
    const admin = guest.getByRole('link', { name: 'Admin dashboard' })
    const footer = guest.locator('footer')
    await expect(footer).toContainText('© Editor · Built with InkHeron')
    await expect(
      footer.getByRole('link', { name: 'InkHeron' })
    ).toHaveAttribute('href', 'https://github.com/Sanjeever/inkheron')
    await footer.screenshot({ path: testInfo.outputPath('footer.png') })
    await guest.setViewportSize({ width: 320, height: 640 })
    await guest.emulateMedia({ colorScheme: 'dark' })
    await expect
      .poll(() => footer.evaluate(el => el.scrollWidth <= el.clientWidth))
      .toBe(true)
    await footer.screenshot({ path: testInfo.outputPath('footer-mobile.png') })
    await expect(admin).toHaveAttribute('href', '/admin')
    await expect(admin).toHaveAttribute('title', 'Admin dashboard')
    await expect(guest.getByRole('link', { name: 'RSS' })).toHaveAttribute(
      'href',
      '/feed.xml'
    )
    await admin.press('Enter')
    await expect(guest.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await guest.close()
    const owner = await page.context().newPage()
    await owner.goto('/archive')
    await owner.getByRole('link', { name: 'Admin dashboard' }).click()
    await expect(owner.getByRole('heading', { name: 'Posts' })).toBeVisible()
    await owner.close()
  })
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
    draft_visibility: 'public',
    draft_password_listed: 1,
    draft_publish_at: null,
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
  const documentHtml = await longResponse.text()
  expect(documentHtml.length).toBeGreaterThan(40000)
  if (!sample) expect(documentHtml.split('清晨的渡船').length - 1).toBe(1600)
  const searchUrl =
    '/api/v1/search?locale=zh-CN&q=' +
    encodeURIComponent(content.title.slice(0, 3))
  if (!sample) {
    for (const q of ['渡船', '江边的柳树']) {
      const matches = await (
        await request.get(
          '/api/v1/search?locale=zh-CN&q=' + encodeURIComponent(q)
        )
      ).json()
      expect(matches).toHaveLength(1)
      expect(matches[0].excerpt).toContain(q)
      expect(JSON.stringify(matches).length).toBeLessThan(600)
    }
  }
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
  expect(await (await request.get(searchUrl)).json()).toEqual([])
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
    await expect(reader.locator('footer')).toContainText('使用 InkHeron 构建')
    await expect(
      reader.getByRole('link', { name: '管理后台' })
    ).toHaveAttribute('href', '/admin')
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
  await page.getByRole('button', { name: 'Insert image', exact: true }).click()
  await page.getByRole('button', { name: 'sample.png' }).click()
  await expect(page.locator('.panel')).toContainText('History')
  await page.getByRole('button', { name: 'Use image' }).click()
  await expect(body).toBeFocused()
  await expect(body.locator('img.live-image')).toHaveAttribute('src', image)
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
    await page.getByLabel('Post settings').click()
    await page.getByLabel('Visibility').selectOption('private')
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
    await page.getByRole('button', { name: 'Save draft' }).click()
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
    await expect(page.locator('.localCopy pre')).toHaveText('Local changes')
    await page.getByText('Use server').click()
    await expect(page.locator('.localCopy')).toHaveCount(0)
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
    await expect(page.locator('.mediaName')).toHaveCount(1)
    await expect(page.locator('.mediaName')).toContainText('orphan.png')
    const asset = await page.locator('.mediaName').getAttribute('href')
    await page.screenshot({
      path: testInfo.outputPath('settings.png'),
      fullPage: true,
    })
    await page.getByRole('button', { name: '删除', exact: true }).click()
    await page.getByRole('button', { name: '永久删除' }).click()
    await expect(page.getByText('没有未引用的图片')).toBeVisible()
    expect((await page.request.get(asset!)).status()).toBe(404)
  })
  await test.step('paginate tied dates and replace a cached revision', async () => {
    const records: import('../src/shared/content').Draft[] = []
    for (let n = 0; n < 16; n++) {
      const item = {
        ...draft,
        title: 'Page ' + n,
        tags: 'Travel, 风景',
        slug: 'page-' + n,
        markdown: 'Initial sample',
        id: randomUUID(),
        content_id: randomUUID(),
        version: 0,
      }
      records.push(item)
      expect(
        (await page.request.put('/api/v1/posts', { headers, data: item })).ok()
      ).toBeTruthy()
      expect(
        (
          await page.request.post('/api/v1/posts/' + item.id + '/publish', {
            headers,
            data: { ...data, published_at: 1000 },
          })
        ).ok()
      ).toBeTruthy()
    }
    const reader = await page.context().newPage()
    await reader.goto('/')
    const links = reader.locator('a.post')
    await expect(links).toHaveCount(15)
    const titles = await links.locator('h3').allTextContents()
    expect(titles[0]).toBe('Sealed letter')
    await reader.getByText('Next page').click()
    await expect(links).toHaveCount(2)
    for (const title of await links.locator('h3').allTextContents())
      expect(titles).not.toContain(title)
    await reader.getByText('Previous page').click()
    await expect(links.locator('h3')).toHaveText(titles)
    await reader.goto('/tags')
    await reader.getByText('风景').click()
    await expect(links).toHaveCount(15)
    await reader.getByText('Next page').click()
    await expect(links).toHaveCount(1)
    await reader.getByText('Previous page').click()
    await expect(links).toHaveCount(15)
    const map = await (await request.get('/sitemap.xml?part=1')).text()
    expect(map).toContain(new URL(reader.url()).pathname)
    expect(map).toContain('/tags/' + Buffer.from('风景').toString('hex'))
    expect(map).not.toContain('/locked')
    await reader.close()
    const url = '/posts/page-0'
    expect(await (await request.get(url)).text()).toContain('Initial sample')
    const item = records[0]
    await page.request.put('/api/v1/posts', {
      headers,
      data: { ...item, markdown: 'Replacement body', version: 1 },
    })
    const publishUrl = '/api/v1/posts/' + item.id + '/publish'
    expect(
      (
        await page.request.post(publishUrl, {
          headers,
          data: { ...data, version: 2 },
        })
      ).ok()
    ).toBeTruthy()
    expect(await (await request.get(url)).text()).toContain('Replacement body')
    expect(
      (
        await page.request.post(publishUrl, {
          headers,
          data: { version: 2, visibility: 'unlisted' },
        })
      ).ok()
    ).toBeTruthy()
    expect((await request.get(url)).status()).toBe(200)
    expect(await (await request.get('/posts/page-1')).text()).not.toContain(
      'Page 0'
    )
    await test.step('moderate and reply without exposing pending comments', async () => {
      const api = '/api/v1/comments/' + records[1].id
      const guest = {
        name: 'Visitor',
        body: '<img src=x onerror=alert(1)>',
        parent_id: null,
      }
      expect((await request.post(api, { headers, data: guest })).status()).toBe(
        409
      )
      expect(
        (await request.get('/api/v1/moderation?filter=inbox')).status()
      ).toBe(401)
      await section(page, '设置')
      await page.locator('.siteTools').getByText('评论').click()
      await page.getByLabel('开启全站评论').click()
      await expect(page.getByLabel('开启全站评论')).toBeChecked()
      await expect(page.locator('#admin-nav a')).toHaveText([
        '文章',
        '页面',
        '媒体库',
        '评论',
        '设置',
      ])
      const visitor = await browser.newPage()
      await visitor.goto(origin + '/posts/page-1')
      await visitor.getByRole('button', { name: 'Write a comment' }).click()
      await visitor.getByLabel('Name', { exact: true }).fill(guest.name)
      await visitor.getByLabel('Comment', { exact: true }).fill(guest.body)
      await visitor.getByText('Submit comment').click()
      await expect(visitor.getByRole('status')).toContainText(
        'Awaiting moderation'
      )
      expect((await request.post(api, { headers, data: guest })).status()).toBe(
        409
      )
      expect(await (await request.get(api)).json()).toEqual([])
      await page.getByRole('button', { name: '全部', exact: true }).click()
      await page.getByText('本页全部已读').click()
      await expect(page.locator('.lineItem small')).not.toContainText('未读')
      await page.getByText('批准', { exact: true }).click()
      await page.getByText('回复', { exact: true }).click()
      await page.getByLabel('作者回复').fill('Thanks')
      await page.getByText('发布回复').click()
      await expect(page.getByLabel('作者回复')).toHaveCount(0)
      await visitor.reload()
      await expect(visitor.getByLabel('Name', { exact: true })).toBeHidden()
      await expect(visitor.locator('.discussion')).toContainText(guest.body)
      await expect(visitor.locator('.discussion img')).toHaveCount(0)
      await expect(visitor.getByText('Thanks')).toBeVisible()
      await visitor
        .locator('.lineItem')
        .filter({ hasText: 'Thanks' })
        .getByText('Reply', { exact: true })
        .click()
      await visitor.getByLabel('Name', { exact: true }).fill('Second visitor')
      await visitor.getByLabel('Comment', { exact: true }).fill('Follow up')
      await visitor.getByText('Submit comment').click()
      await expect(visitor.getByRole('status')).toContainText(
        'Awaiting moderation'
      )
      await page.getByRole('button', { name: '待审核', exact: true }).click()
      await page.getByText('标为垃圾').click()
      await page.getByRole('button', { name: '垃圾评论', exact: true }).click()
      await expect(page.locator('.lineItem')).toContainText('Follow up')
      page.once('dialog', d => d.accept())
      await page.getByText('删除', { exact: true }).click()
      await expect(page.locator('.lineItem')).toHaveCount(0)
      await visitor.close()
      for (const enabled of [false, true]) {
        expect(
          (
            await page.request.post('/api/v1/moderation', {
              headers,
              data: {
                action: 'configure',
                translation_id: records[1].id,
                enabled,
              },
            })
          ).ok()
        ).toBeTruthy()
        expect(await (await request.get(api)).json()).toHaveLength(
          enabled ? 2 : 0
        )
        expect(
          (await (await request.get('/posts/page-1')).text()).includes('Thanks')
        ).toBe(enabled)
      }
      await section(page, '设置')
    })
    expect(
      await (await request.get('/api/v1/search?locale=en&q=Replacement')).json()
    ).toEqual([])
  })
  await test.step('paginate posts and hide comments on private posts', async () => {
    await section(page, '文章')
    await expect(page.getByRole('button', { name: '下一页' })).toBeEnabled()
    await fitsScreen(page)
    await page.getByRole('checkbox').first().check()
    await page.getByRole('button', { name: /全选本页/ }).click()
    await fitsScreen(page)
    await page.getByRole('button', { name: '取消' }).click()
    const titles = page.locator('.entryTitle')
    const first = await titles.allTextContents()
    await page.getByRole('button', { name: '下一页' }).click()
    await expect
      .poll(async () =>
        (await titles.allTextContents()).some(t => first.includes(t))
      )
      .toBe(false)
    await expect(titles.first()).toBeVisible()
    await page.getByRole('button', { name: '上一页' }).click()
    await expect(titles).toHaveText(first)
    await section(page, '设置')
    const [record] = await (
      await page.request.get('/api/v1/posts?q=page-1&sort=title')
    ).json()
    expect(record.title).toBe('Page 1')
    const pub = '/api/v1/posts/' + record.id + '/publish'
    for (const visibility of ['private', 'public']) {
      expect(
        (
          await page.request.post(pub, {
            headers,
            data: { version: record.version, visibility },
          })
        ).ok()
      ).toBeTruthy()
      const visible = visibility === 'public'
      expect(
        await (await request.get('/api/v1/comments/' + record.id)).json()
      ).toHaveLength(visible ? 2 : 0)
    }
    await section(page, '设置')
  })
  const englishId =
    await test.step('preview a bilingual ZIP, retry one failed draft and prevent duplicates', async () => {
      const zip = new ZipWriter(new Uint8ArrayWriter(), {
        useWebWorkers: false,
      })
      await zip.add(
        'docs/en/posts/2020/01/02-bird.md',
        new TextReader(
          '---\ntitle: Birdwatching\ntags: [field]\ndate: 2020-01-02\n---\n![Bird](/bird.png)'
        )
      )
      await zip.add(
        'docs/posts/2020/01/02-bird.md',
        new TextReader('# 观鸟\n\n河边')
      )
      await zip.add(
        'docs/public/bird.png',
        new Uint8ArrayReader(await (await page.request.get(image)).body())
      )
      const file = {
        name: 'journal.zip',
        mimeType: 'application/zip',
        buffer: Buffer.from(await zip.close()),
      }
      await page.getByRole('link', { name: '数据', exact: true }).click()
      await page.getByRole('link', { name: '批量导入' }).click()
      const picker = page.locator('input[type=file]')
      const chooseFiles = page.waitForEvent('filechooser')
      await page.getByRole('button', { name: '选择文件' }).click()
      await (await chooseFiles).setFiles(file)
      await expect(page.getByText('导入草稿 · 2')).toBeVisible()
      await page.route(
        '**/api/v1/imports',
        route => route.fulfill({ status: 503, json: { error: 'server' } }),
        { times: 1 }
      )
      await page.getByText('导入草稿 · 2').click()
      await page.getByText('重试失败项 · 1').click()
      await expect(page.getByText(/草稿已保存/)).toHaveCount(2)
      const [en] = await (
        await page.request.get('/api/v1/posts?q=Birdwatching')
      ).json()
      expect(en.path).toBeNull()
      expect(en.translated).toBe(1)
      expect(en.draft_publish_at).toBe(Date.UTC(2020, 0, 2))
      const oldPath = '/en/posts/2020/01/02-bird'
      expect((await request.get(oldPath)).status()).toBe(404)
      const published = await page.request.post(
        '/api/v1/posts/' + en.id + '/publish',
        { headers, data: { visibility: 'public', version: en.version } }
      )
      expect(published.ok()).toBeTruthy()
      const redirect = await request.get(oldPath, { maxRedirects: 0 })
      expect(redirect.status()).toBe(308)
      expect(new URL(redirect.headers().location, origin).pathname).toBe(
        '/posts/02-bird'
      )
      const copy = await (
        await page.request.get('/api/v1/posts/' + en.id)
      ).json()
      expect(copy.markdown).toMatch(/!\[Bird\]\(\/media\//)
      await picker.setInputFiles(file)
      await expect(page.getByText('内容或地址冲突')).toHaveCount(2)
      const dataTransfer = await page.evaluateHandle(() => {
        const data = new DataTransfer()
        data.items.add(
          new File(['# Harbor\n\nFields'], 'harbor.md', {
            type: 'text/markdown',
          })
        )
        data.items.add(
          new File(['# Poem\n\n<figure>Line<br/>Line</figure>'], 'poem.md', {
            type: 'text/markdown',
          })
        )
        return data
      })
      await page
        .locator('.filePicker')
        .dispatchEvent('dragover', { dataTransfer })
      await expect(page.locator('.filePicker')).toHaveAttribute(
        'data-dragging',
        'true'
      )
      await page.locator('.filePicker').dispatchEvent('drop', { dataTransfer })
      await dataTransfer.dispose()
      await page.getByLabel(/导入后公开发布/).check()
      await expect(page.getByText(/含 HTML 或组件/)).toBeVisible()
      await page.getByText('导入 2 篇，发布 1 篇').click()
      await expect(page.getByText(/已提交发布/)).toBeVisible()
      expect((await request.get('/posts/harbor')).status()).toBe(200)
      await expect(
        page.locator('summary').filter({ hasText: 'poem.md' })
      ).toContainText('草稿已保存')
      expect((await request.get('/posts/poem')).status()).toBe(404)
      await section(page, '设置')
      return en.id as string
    })
  await test.step('preview site icons locally and publish them together', async () => {
    const logo = page.getByRole('img', { name: '站点 Logo' })
    const favicon = page.getByRole('img', { name: '浏览器图标' })
    await expect(logo).toHaveAttribute('src', '/heron.svg')
    await expect(favicon).toHaveAttribute('src', '/heron.svg')
    const file = {
      name: 'site.png',
      mimeType: 'image/png',
      buffer: await page.screenshot({
        clip: { x: 12, y: 8, width: 36, height: 72 },
      }),
    }
    await page
      .getByRole('group', { name: '站点 Logo' })
      .locator('input')
      .setInputFiles({
        ...file,
        buffer: Buffer.from('invalid'),
      })
    await expect(page.getByRole('alert')).toContainText('PNG')
    await expect(logo).toHaveAttribute('src', '/heron.svg')
    const choose = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: '上传 站点 Logo' }).press('Enter')
    await (await choose).setFiles(file)
    await expect(logo).toHaveAttribute('src', /^blob:/)
    await expect(logo).toHaveCSS('height', '32px')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page
      .getByRole('group', { name: '浏览器图标' })
      .locator('input')
      .setInputFiles({
        ...file,
        name: 'tab.png',
        buffer: await page.locator('.dashboard .logo img').screenshot(),
      })
    await expect(favicon).toHaveAttribute('src', /^blob:/)
    const status = async () =>
      (await (await page.request.get('/api/v1/auth/status')).json()).site
    expect(await status()).toMatchObject({ logo_id: null, favicon_id: null })
    const attribution = page.getByRole('checkbox', {
      name: '在页脚显示「使用 InkHeron 构建」',
    })
    await expect(attribution).toBeChecked()
    await attribution.press('Space')
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(
      page.getByRole('button', { name: '已保存', exact: true })
    ).toBeDisabled()
    const saved = await status()
    expect(saved.show_attribution).toBe(0)
    expect(
      (
        await page.request.put('/api/v1/settings', {
          headers,
          data: { ...saved, show_attribution: undefined },
        })
      ).ok()
    ).toBe(true)
    expect((await status()).show_attribution).toBe(0)
    expect(saved.logo_id).not.toBe(saved.favicon_id)
    await expect(logo).toHaveAttribute('src', '/media/' + saved.logo_id)
    await expect(favicon).toHaveAttribute('src', '/media/' + saved.favicon_id)
    await expect(page.locator('.dashboard .logo img')).toHaveAttribute(
      'src',
      '/heron.svg'
    )
    await fitsScreen(page)
    await page.screenshot({
      path: testInfo.outputPath('site-icons-mobile.png'),
    })
  })
  await test.step('export an encrypted ZIP and restore to an independent empty Worker', async () => {
    const archivePassword = randomUUID()
    const before = await (await page.request.get('/api/v1/backup')).json()
    expect(before.format).toBe('inkheron-1')
    expect(before.site.show_attribution).toBe(0)
    expect(before.features).toMatchObject({
      comments: 2,
    })
    expect((await request.get('/api/v1/backup')).status()).toBe(401)
    expect(
      (
        await page.request.post('/api/v1/backup/' + randomUUID() + '/commit', {
          headers,
          data: {},
        })
      ).status()
    ).toBe(409)
    await page.getByRole('link', { name: '数据', exact: true }).click()
    const portable = page.getByRole('button', { name: '导出 Markdown 和图片' })
    await portable.click()
    await expect(page.getByText(/ZIP 未加密/)).toBeVisible()
    const exported = page.waitForEvent('download')
    await portable.click()
    const archive = new ZipReader(
      new Uint8ArrayReader(readFileSync(await (await exported).path())),
      { useWebWorkers: false }
    )
    const files = await archive.getEntries()
    const translations = files.filter(file =>
      file.filename.startsWith('articles/02-bird-')
    )
    expect(translations).toHaveLength(2)
    const bird = translations.find(
      file => file.filename === 'articles/02-bird-' + englishId + '.md'
    )
    if (!bird || bird.directory) throw new Error('Missing exported post')
    const text = await bird.getData(new TextWriter())
    expect(text).toContain('title: Birdwatching')
    expect(text).toContain('draft: true')
    const imageRef = /!\[Bird\]\(\.\.\/(media\/[\w-]+\.png)\)/.exec(text)
    expect(files.some(file => file.filename === imageRef?.[1])).toBe(true)
    expect(files.some(file => file.filename === 'manifest.json')).toBe(false)
    await archive.close()
    await page.getByRole('button', { name: '导出备份' }).click()
    await page.getByLabel('备份密码', { exact: true }).fill(archivePassword)
    await page.getByLabel('确认备份密码').fill(archivePassword)
    const download = page.waitForEvent('download', { timeout: 30000 })
    await page.getByRole('button', { name: '导出备份' }).click()
    const zip = await download
    const buffer = readFileSync(await zip.path())
    expect(buffer.includes(Buffer.from('Hidden passage'))).toBe(false)
    const target = 'http://127.0.0.1:8798'
    const destination = await browser.newPage({ locale: 'en-US' })
    destination.on('pageerror', error => console.error(error.message))
    destination.on('response', res => {
      if (res.status() >= 400 && res.url().includes('/api/v1/backup'))
        console.error(res.status(), res.url().split('?')[0])
    })
    await destination.goto(target + '/admin')
    const newPassword = randomUUID()
    await destination.getByLabel('Setup key').fill(process.env.TEST_SETUP_KEY!)
    await destination.getByLabel('Site name').fill('Destination')
    await destination.getByLabel('Author').fill('Other')
    await destination.getByLabel('Username').fill('restorer')
    await destination.getByLabel('Password', { exact: true }).fill(newPassword)
    await destination.getByLabel('Confirm password').fill(newPassword)
    await destination.getByRole('button', { name: 'Create blog' }).click()
    await expect(
      destination.getByRole('button', { name: 'Write post', exact: true })
    ).toBeVisible()
    const staged = before.media.find((m: { id: string }) =>
      image.endsWith(m.id)
    )
    const query = new URLSearchParams({
      id: staged.id,
      name: staged.name,
      owner: staged.owner,
      created_at: String(staged.created_at),
    })
    const temporary = await destination.request.put(
      target + '/api/v1/backup/' + randomUUID() + '/media?' + query,
      {
        headers: { Origin: target, 'Content-Type': staged.mime },
        data: await (await page.request.get(image)).body(),
      }
    )
    expect(temporary.status()).toBe(200)
    await section(destination, 'Settings')
    await destination.getByRole('link', { name: 'Data' }).click()
    await destination
      .getByRole('button', { name: 'Clear incomplete restores' })
      .click()
    await destination.getByRole('button', { name: 'Confirm cleanup' }).click()
    await expect(destination.getByText('Confirm cleanup')).toHaveCount(0)
    expect(
      await (
        await destination.request.get(target + '/api/v1/backup/pending')
      ).json()
    ).toEqual([])
    await destination.reload()
    await expect(
      destination.getByRole('link', { name: 'Data' })
    ).toHaveAttribute('aria-current', 'page')
    await destination.getByRole('button', { name: 'Restore backup' }).click()
    await destination.screenshot({
      path: testInfo.outputPath('restore.png'),
      fullPage: true,
    })
    await destination.getByLabel('Backup file').setInputFiles({
      name: zip.suggestedFilename(),
      mimeType: 'application/zip',
      buffer,
    })
    await destination.getByLabel('Backup password').fill(randomUUID())
    await destination.getByRole('button', { name: 'Restore backup' }).click()
    await expect(destination.getByRole('alert')).toContainText('Cannot read')
    await destination.getByLabel('Backup password').fill(archivePassword)
    await destination.getByRole('button', { name: 'Restore backup' }).click()
    await expect(
      destination.getByText('Restored', { exact: true })
    ).toBeVisible({ timeout: 30000 })
    await destination
      .getByRole('link', { name: 'Account', exact: true })
      .click()
    await expect(
      destination.getByText('restorer', { exact: true })
    ).toBeVisible()
    const after = await (
      await destination.request.get(target + '/api/v1/backup')
    ).json()
    expect(after).toEqual(before)
    {
      const path = '/api/v1/backup/records?offset=0&kind=comments'
      expect(
        await (await destination.request.get(target + path)).json()
      ).toEqual(await (await page.request.get(path)).json())
    }
    expect(
      await (await destination.request.get(target + '/posts/page-1')).text()
    ).toContain('Page 1')
    await destination.getByRole('link', { name: 'Site', exact: true }).click()
    await expect(destination.getByLabel('Site name')).toHaveValue('Journal')
    const draftCopy = await (
      await destination.request.get(target + '/api/v1/posts/' + entry.id)
    ).json()
    expect(draftCopy.markdown).toBe('Unpublished changes')
    const [offline] = await (
      await destination.request.get(target + '/api/v1/posts?q=Offline')
    ).json()
    const restored = await (
      await destination.request.get(target + '/api/v1/posts/' + offline.id)
    ).json()
    expect(restored.draft_visibility).toBe('private')
    expect(restored.draft_publish_at).toBeNull()
    expect(
      (
        await (
          await destination.request.get(
            target + '/api/v1/search?locale=en&q=Initial'
          )
        ).json()
      ).length
    ).toBe(15)
    const visitor = await browser.newPage({ locale: 'en-US' })
    await visitor.goto(target + '/posts/locked')
    const logoUrl = '/media/' + before.site.logo_id
    const faviconUrl = '/media/' + before.site.favicon_id
    await expect(visitor.locator('.logo img')).toHaveAttribute('src', logoUrl)
    await expect(visitor.locator('.logo img')).toHaveCSS('height', '28px')
    await expect(visitor.locator('link[rel="icon"]')).toHaveAttribute(
      'href',
      faviconUrl
    )
    expect((await visitor.request.get(target + faviconUrl)).ok()).toBe(true)
    expect(
      await visitor
        .locator('.logo img')
        .evaluate((img: HTMLImageElement) => img.naturalWidth)
    ).toBeGreaterThan(0)
    await visitor.getByLabel('Reading password').fill(updatedKey)
    await visitor.getByRole('button', { name: 'Read article' }).click()
    await expect(visitor.locator('article')).toContainText('Hidden passage')
    await expect(visitor.locator('footer')).toHaveText('© Editor')
    await expect(visitor.locator('footer a[href*="github.com"]')).toHaveCount(0)
    expect((await visitor.request.get(target + image)).status()).toBe(200)
    await destination.screenshot({
      path: testInfo.outputPath('site-icons.png'),
    })
    const credit = destination.getByRole('checkbox', {
      name: 'Show “Built with InkHeron” in the footer',
    })
    await expect(credit).not.toBeChecked()
    await credit.check()
    await destination
      .getByRole('button', { name: 'Restore default Site logo' })
      .click()
    await expect(
      destination.getByRole('img', { name: 'Site logo' })
    ).toHaveAttribute('src', '/heron.svg')
    await destination.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
      destination.getByRole('button', { name: 'Saved', exact: true })
    ).toBeDisabled()
    expect((await visitor.request.get(target + logoUrl)).status()).toBe(404)
    expect((await visitor.request.get(target + faviconUrl)).ok()).toBe(true)
    const replace = destination.waitForEvent('filechooser')
    await destination.getByRole('button', { name: 'Replace Favicon' }).click()
    await (
      await replace
    ).setFiles({
      name: 'new.png',
      mimeType: 'image/png',
      buffer: await destination.locator('.dashboard .logo img').screenshot(),
    })
    await destination.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
      destination.getByRole('button', { name: 'Saved', exact: true })
    ).toBeDisabled()
    expect((await visitor.request.get(target + faviconUrl)).status()).toBe(404)
    await visitor.reload()
    await expect(visitor.locator('footer')).toContainText('Built with InkHeron')
    await expect(visitor.locator('.logo img')).toHaveAttribute(
      'src',
      '/heron.svg'
    )
    await expect(visitor.locator('link[rel="icon"]')).toHaveAttribute(
      'href',
      /^\/media\//
    )
    await visitor.close()
    await destination.close()
  })
  await test.step('revoke another session, change and recover a password', async () => {
    const other = await browser.newPage({ locale: 'en-US' })
    await other.goto(origin + '/admin')
    await other.getByLabel('Username').fill('writer')
    await other.getByLabel('Password', { exact: true }).fill(password)
    await other.getByRole('button', { name: 'Sign in' }).click()
    await expect(
      other.getByRole('button', { name: 'Write post', exact: true })
    ).toBeVisible()
    await page.reload()
    await expect(
      page.getByRole('heading', { level: 1, name: '设置' })
    ).toBeVisible()
    await page.getByRole('link', { name: '账户', exact: true }).click()
    await page.getByRole('button', { name: '退出其他设备' }).click()
    await expect(page.getByText('退出其他设备')).toHaveCount(0)
    expect((await other.request.get(origin + '/api/v1/posts')).status()).toBe(
      401
    )
    const changed = randomUUID()
    await page.getByRole('button', { name: '修改密码' }).click()
    await page.getByLabel('当前密码').fill(password)
    await page.getByLabel('新密码').fill(changed)
    await page.getByLabel('确认密码').fill(changed)
    await page.getByRole('button', { name: '修改密码' }).click()
    await page.getByLabel('用户名').fill('writer')
    await page.getByLabel('密码', { exact: true }).fill(changed)
    await page.getByRole('button', { name: '登录' }).click()
    await page.getByRole('button', { name: '生成恢复码' }).click()
    await page.getByLabel('当前密码').fill(changed)
    await page.getByRole('button', { name: '生成恢复码' }).click()
    const code = await page.getByLabel('一次性恢复码').inputValue()
    await page.getByRole('button', { name: '已保存', exact: true }).click()
    await other.reload()
    await other.getByRole('button', { name: 'Use recovery code' }).click()
    await other.getByLabel('Username').fill('writer')
    await other.getByLabel('Recovery code').fill(code)
    const recovered = randomUUID()
    await other.getByLabel('New password').fill(recovered)
    await other.getByLabel('Confirm password').fill(recovered)
    await other.getByRole('button', { name: 'Reset password' }).click()
    await expect(
      other.getByRole('button', { name: 'Write post', exact: true })
    ).toBeVisible()
    expect((await page.request.get('/api/v1/posts')).status()).toBe(401)
    expect(
      (await (await other.request.get(origin + '/api/v1/auth/account')).json())
        .has_code
    ).toBe(0)
    await other.close()
  })
})
