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
  await expect(page.locator('.entry__state')).toHaveText(['Draft'])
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
    const links = reader.locator('.mast__links a')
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
        .locator('.editor-panel details button')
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
  const preview = page.locator('.editor__sheet[data-mode=preview] article')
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
  await expect(page.locator('.editor__sheet[data-mode=preview]')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320
  )
  await preview.locator('.captioned img').scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('sample-mobile.png') })
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.locator('.editor .editor__title').scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('sample.png') })
  await page.getByRole('button', { name: 'Resume editing' }).click()
  const visual = page.locator('.visual')
  await expect(visual).toBeVisible()
  await expect(visual.locator('.expression--math-inline .katex')).toHaveCount(2)
  await expect(
    visual.locator('.expression--math-block .katex-display')
  ).toBeVisible()
  await expect(visual.locator('img.diagram')).toBeVisible()
  await test.step('edit and reopen the illustrated post in visual mode', async () => {
    const apply = page.getByRole('button', { name: 'Apply', exact: true })
    await visual.locator('.expression--math-inline').first().press('Enter')
    await page.getByLabel('LaTeX').fill('r = 9')
    await apply.click()
    await visual.locator('.expression--math-block').click()
    await page.getByLabel('LaTeX').fill('V = 81\\pi')
    await apply.click()
    await visual.locator('.expression--math-block').scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath('visual-math.png') })
    await visual.locator('img.diagram').click()
    await page
      .getByLabel('Mermaid')
      .fill('graph TD\n  A[Morning] --> B[Evening]')
    await apply.click()
    await expect(visual.locator('img.diagram')).toHaveAttribute(
      'alt',
      /Evening/
    )
    await visual.locator('.tip p').click()
    await page.keyboard.press('End')
    await page.keyboard.type(' Note.')
    await visual.locator('summary').click()
    await page.keyboard.press('End')
    await page.keyboard.type(' (units)')
    await visual.locator('details p').click()
    await page.keyboard.press('End')
    await page.keyboard.type(' Updated.')
    await visual.locator('td').first().click()
    await page.getByRole('button', { name: 'Table', exact: true }).click()
    await expect(page.getByLabel('Column 2 alignment')).toHaveValue('---:')
    await page.getByLabel('Column 1 alignment').selectOption(':---:')
    await page.getByRole('button', { name: 'Update table' }).click()
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('button', { name: 'Source', exact: true }).click()
    const source = page.locator('.cm-content')
    await expect(source).toContainText('$r = 9$')
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('button', { name: 'Visual editor' }).click()
    // 自动同步在最后一次修改 5 秒后才发起，等待服务端确认后再重载。
    await expect(page.getByText('Draft saved', { exact: true })).toBeVisible({
      timeout: 10000,
    })
    await page.reload()
    await expect(visual.locator('.tip')).toContainText('Note.')
    await expect(visual.locator('summary')).toContainText('(units)')
    await expect(visual.locator('details p')).toContainText('Updated.')
    await expect(visual.locator('td').first()).toHaveCSS('text-align', 'center')
    await expect(visual.locator('td').nth(1)).toHaveCSS('text-align', 'right')
    await expect(
      visual.locator('.expression--math-block annotation')
    ).toHaveText('V = 81\\pi')
    await expect(visual.locator('img.diagram')).toHaveAttribute(
      'alt',
      /Evening/
    )
    await visual.locator('img.diagram').scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath('visual-diagram.png') })
    await page.locator('.editor .editor__title').scrollIntoViewIfNeeded()
  })
  expect(
    await page.evaluate(() => localStorage.getItem('inkheron.editor'))
  ).not.toBe('write')
  await page.setViewportSize({ width: 320, height: 640 })
  await expect(page.locator('.editor-toolbar > span')).toHaveText('EN')
  await expect(page.getByLabel('Insert image')).toBeInViewport({ ratio: 1 })
  await page.getByLabel('More formatting').click()
  await expect(
    page.getByRole('button', { name: 'Table', exact: true })
  ).toBeInViewport()
  await page.keyboard.press('Escape')
  await page.screenshot({ path: testInfo.outputPath('narrow-editor.png') })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320
  )
  await expect(page.getByRole('button', { name: 'Publish' })).toBeInViewport({
    ratio: 1,
  })
  for (const text of ['窗边的第一场雨', '窗边的第一场雨'.repeat(4)]) {
    await title.fill(text)
    expect(await title.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(
      0
    )
  }
  await test.step('keep typing while the previous draft is being saved', async () => {
    await page.route(
      '**/api/v1/posts',
      async route => {
        await title.fill('Rain at the window, revised')
        await route.continue()
      },
      { times: 1 }
    )
    await page.keyboard.press('ControlOrMeta+s')
    const status = page.locator('.editor header small')
    await expect(status).toHaveText('Saved on this device')
    await page.keyboard.press('ControlOrMeta+s')
    await expect(status).toHaveText('Draft saved')
    await page.reload()
    await expect(title).toHaveValue('Rain at the window, revised')
    await expect(page.getByText('Unsynced draft found')).toHaveCount(0)
  })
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
    const typography = (el: Element) => {
      const { fontFamily, lineHeight } = getComputedStyle(el)
      return { fontFamily, lineHeight }
    }
    const previewStyle = await preview.evaluate(typography)
    await page.getByRole('button', { name: 'Resume editing' }).click()
    await expect(visual.locator('.tip')).toContainText('最后一次读数')
    expect(await visual.evaluate(typography)).toEqual(previewStyle)
    await expect(visual.locator('summary')).toContainText('为什么要除以 10')
    await expect(visual.locator('img.diagram')).toBeVisible()
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await expect(
      page.getByRole('button', { name: 'Load sample post' })
    ).toHaveCount(0)
    await page.keyboard.press('Escape')
    await page.route(
      '**/api/v1/posts/*/publish',
      async route => {
        await title.fill('窗边的第二场雨')
        await route.continue()
      },
      { times: 1 }
    )
    await page.getByRole('button', { name: 'Publish · Public' }).click()
    const link = page.getByRole('link', { name: 'View', exact: true })
    await expect(link).toBeVisible()
    await expect(title).toHaveValue('窗边的第二场雨')
    await page.keyboard.press('ControlOrMeta+s')
    await expect(page.locator('.editor header small')).toHaveText(
      'Changes saved, not published'
    )
    await page.setViewportSize({ width: 390, height: 640 })
    const workers: string[] = []
    page.on('worker', worker => workers.push(worker.url()))
    await page.goto((await link.getAttribute('href'))!)
    await expect(page.locator('h1')).toHaveText('窗边的第一场雨')
    await expect(page.locator('article .prose__copy').first()).toBeVisible()
    expect(workers).toHaveLength(0)
    await page
      .locator('article .language-mermaid')
      .first()
      .scrollIntoViewIfNeeded()
    await expect(page.locator('article img.diagram')).toBeVisible()
    expect(workers).toHaveLength(1)
    await expect(page.locator('article .katex-display')).toBeVisible()
    await expect(page.locator('article .katex').first()).toHaveCSS(
      'font-family',
      /KaTeX_Main/
    )
    await expect(page.locator('article .captioned img')).toHaveJSProperty(
      'naturalWidth',
      960
    )
    await expect(
      page.locator('article pre .hljs-keyword').first()
    ).toBeVisible()
    const code = page.locator('article pre > code').first()
    const copy = page.locator('article .prose__copy').first()
    await code.scrollIntoViewIfNeeded()
    const before = await copy.boundingBox()
    await code.evaluate(el => el.scrollBy(80, 0))
    expect(await code.evaluate(el => el.scrollLeft)).toBeGreaterThan(0)
    expect((await copy.boundingBox())!.x).toBe(before!.x)
    await page.locator('article summary').click()
    await expect(page.locator('article details p')).toContainText('1 毫升')
  })
  await test.step('follow the active heading inside a scrolling desktop outline', async () => {
    await page.setViewportSize({ width: 1280, height: 160 })
    const outline = page.locator('.toc__sidebar nav')
    const headings = page.locator('article :is(h2, h3)')
    for (const heading of [headings.last(), headings.first()]) {
      await heading.evaluate(el => el.scrollIntoView())
      const current = outline.locator('[aria-current]')
      await expect(current).toHaveText(await heading.innerText())
      await expect(current).toBeInViewport({ ratio: 0.95 })
      await expect(heading).toBeInViewport()
    }
  })
  await test.step('keep the published title and date readable across screen sizes', async () => {
    await page.goto('/zh-CN/')
    const story = page.getByRole('link', {
      name: '窗边的第一场雨',
      exact: true,
    })
    await expect(
      story.getByText('观察笔记 · 雨', { exact: true })
    ).toBeVisible()
    await expect(story.locator('p')).toContainText('一场小雨')
    const layout = () =>
      story.evaluate(el => {
        const date = el.querySelector('time')!.getBoundingClientRect()
        const title = el.querySelector('h2')!.getBoundingClientRect()
        const cover = el.querySelector('img')!.getBoundingClientRect()
        return {
          dateAboveTitle: date.bottom <= title.top,
          coverAboveDate: cover.bottom <= date.top,
          coverBesideTitle: title.right <= cover.left,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
        }
      })
    await page.setViewportSize({ width: 320, height: 640 })
    expect(await layout()).toMatchObject({
      dateAboveTitle: true,
      coverAboveDate: true,
      overflow: false,
    })
    await page.setViewportSize({ width: 1280, height: 850 })
    expect(await layout()).toMatchObject({
      dateAboveTitle: true,
      coverBesideTitle: true,
      overflow: false,
    })
    await page.screenshot({ path: testInfo.outputPath('home-zh.png') })
    const published = await story.locator('time').getAttribute('datetime')
    await story.click()
    await expect(page.locator('.byline time')).toHaveAttribute(
      'datetime',
      published!
    )
    await expect(page.locator('.toc__sidebar nav')).toBeVisible()
    await page.screenshot({
      path: testInfo.outputPath('article-zh.png'),
      animations: 'disabled',
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(page.locator('.toc__inline summary')).toBeVisible()
    await page.screenshot({
      path: testInfo.outputPath('article-zh-dark.png'),
      animations: 'disabled',
    })
  })
})
