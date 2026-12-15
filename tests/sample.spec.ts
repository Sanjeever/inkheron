import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { makeDraft } from '../src/shared/content'

const origin = 'http://127.0.0.1:8799'
test.use({ baseURL: origin })
test('install a bilingual journal and clean up without losing edits or reused images', async ({
  page,
  request,
}) => {
  const password = randomUUID()
  const headers = { Origin: origin }
  const api = page.request
  const get = async (path: string) => {
    const result = await api.get('/api/v1/' + path)
    expect(result.ok()).toBe(true)
    return result.json()
  }
  expect((await request.delete('/api/v1/sample', { headers })).status()).toBe(
    401
  )
  await page.goto('/admin')
  const choice = page.getByLabel('Publish the bilingual sample blog')
  await expect(choice).not.toBeChecked()
  await choice.check()
  await expect(page.getByLabel('Site name')).toHaveValue(
    'Letters from Migratory Birds'
  )
  await page.getByLabel('Setup key').fill(process.env.TEST_SETUP_KEY!)
  await page.getByLabel('Username').fill('writer')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create blog' }).click()
  await expect(page.locator('.dashboard')).toBeVisible({ timeout: 20000 })
  for (const [key, title] of [
    ['private', 'Private'],
    ['password', 'Password protected'],
    ['unlisted', 'Unlisted'],
    ['public', 'Public'],
    ['draft', 'Author only'],
  ]) {
    await page.getByLabel('Filter', { exact: true }).selectOption(key)
    await expect(page.locator('.entryAccess').first()).toHaveText(title)
  }
  const before = await get('backup')
  expect(before.drafts).toHaveLength(90)
  expect(before.features).toMatchObject({
    showcases: 36,
    comments: 4,
    comments_enabled: 0,
    analytics: 0,
  })
  expect(before.media).toHaveLength(15)
  await page.getByLabel('Filter', { exact: true }).selectOption('en')
  await test.step('open a post from its metadata and keep View available on a phone', async () => {
    const viewport = page.viewportSize()!
    await page.setViewportSize({ width: 320, height: 640 })
    const row = page.getByRole('button', {
      name: 'What an Egret Wrote in Water',
    })
    await row.getByText('Modified').click()
    const view = page.getByRole('link', { name: 'View', exact: true })
    await expect(view).toBeInViewport()
    await expect(view).toHaveAttribute('href', '/posts/egret')
    await page.screenshot({ path: test.info().outputPath('editor-phone.png') })
    await expect(page.getByRole('button', { name: 'Publish' })).toBeInViewport({
      ratio: 1,
    })
    await page.setViewportSize(viewport)
  })
  await page.getByLabel('Post settings').click()
  await test.step('edit series without republishing or changing the draft', async () => {
    const [post] = await get('posts?q=egret&filter=en&kind=post')
    const picker = page.getByRole('dialog')
    await page.getByText('River Notes · #4').click()
    await expect(picker.getByText('河流手记')).toHaveCount(0)
    await picker.getByText('Remove from series').click()
    await page.locator('.panel').getByText('Add to series').click()
    await picker.getByText('New series').click()
    await picker.getByLabel('Series name').fill('Field notes')
    await picker.getByRole('button', { name: 'Add to series' }).click()
    await page.getByText('Field notes · #1').click()
    await picker.getByText('River Notes', { exact: true }).click()
    await picker.getByRole('button', { name: 'Move to series' }).click()
    await page.getByText('River Notes · #4').click()
    await picker.getByRole('spinbutton').fill('7')
    await picker.getByText('Save order').click()
    await expect(page.getByText('River Notes · #7')).toBeVisible()
    expect(await get('posts/' + post.id)).toMatchObject({
      tags: post.tags,
      version: post.version,
      series_name: 'River Notes',
      position: 7,
    })
    expect(await (await request.get('/posts/egret')).text()).toContain(
      'River Notes'
    )
  })
  const diff = page.getByRole('dialog')
  const history = page.getByText(/Revision history/)
  const versions = page.locator('.panel details button')
  const unified = diff.getByRole('button', { name: 'Unified viewer' })
  const split = diff.getByRole('button', { name: 'Side-by-side viewer' })
  await test.step('compare the live draft with the last publication in context', async () => {
    await page.keyboard.press('Escape')
    await page.locator('.cm-content').press('Control+Home')
    await page.keyboard.insertText('Field notes\n')
    await page.getByLabel('Post settings').click()
    await history.click()
    await versions.first().click()
    await expect(diff.locator('article')).toContainText(
      'The first thing a white egret'
    )
    await expect(diff.locator('.revisionLines')).toHaveCount(0)
    await diff.getByRole('button', { name: 'Show changes' }).click()
    await expect(diff.getByText('v2 → Current draft')).toBeVisible()
    await expect(diff.locator('ins').first()).toContainText('Field notes')
    const context = diff.locator('.revisionLine').nth(1)
    await expect(context.locator('span')).toHaveText(['1', '2', ''])
    await expect(context).toContainText('The first thing a white egret')
    await expect(diff.getByText(/lines omitted/)).toBeVisible()
    await expect(diff.getByText('## Forty minutes')).toHaveCount(0)
    await expect(diff.locator('ins').last()).toContainText('Postscript.')
    await expect(diff.locator('.revisionStats')).toContainText('+3−0')
    const collapse = diff.getByRole('button', {
      name: 'Collapse unchanged sections',
    })
    await expect(collapse).toHaveAttribute('aria-pressed', 'true')
    await expect(unified).toHaveAttribute('aria-pressed', 'true')
    await expect(diff.locator('.revisionTools button')).toHaveText(['', '', ''])
    await collapse.press('Space')
    await expect(diff.getByText('## Forty minutes')).toBeVisible()
    await expect(diff.getByText(/lines omitted/)).toHaveCount(0)
    await split.click()
    await expect(split).toHaveAttribute('aria-pressed', 'true')
    await expect(collapse).toHaveAttribute('aria-pressed', 'false')
    await expect(diff.getByText('## Forty minutes')).toHaveCount(2)
    const top = diff.locator('.revisionRow').first()
    await expect(top.locator('.revisionBlank:first-child')).toHaveCount(1)
    await expect(top.locator('ins')).toContainText('Field notes')
    await expect(diff.locator('.revisionRow').nth(1).locator('pre')).toHaveText(
      [/The first thing a white egret/, /The first thing a white egret/]
    )
    await collapse.click()
    await expect(diff.getByText('## Forty minutes')).toHaveCount(0)
    const viewport = page.viewportSize()!
    await page.setViewportSize({ width: 320, height: 640 })
    await page.emulateMedia({ colorScheme: 'dark' })
    const lines = diff.locator('.revisionLines')
    expect(await lines.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
    await unified.click()
    await expect(collapse).toHaveAttribute('aria-pressed', 'true')
    expect(await lines.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
    await expect(
      diff.getByRole('button', { name: 'Load v2 into draft' })
    ).toBeInViewport({ ratio: 1 })
    await diff.getByRole('button', { name: 'Cancel' }).click()
    await page.setViewportSize(viewport)
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.locator('.cm-content')).toContainText('Field notes')
  })
  const first = versions.last()
  await first.click()
  await diff.getByRole('button', { name: 'Show changes' }).click()
  await expect(diff.getByText('v1 → Current draft')).toBeVisible()
  await expect(diff.locator('del').first()).toContainText(
    'The Flats in December'
  )
  await expect(diff.locator('ins').first()).toContainText('What an Egret')
  await expect(diff.locator('del')).toContainText(['Fog. One egret'])
  await expect(diff.locator('ins')).toContainText(['Postscript. Two of them'])
  await split.click()
  await expect(diff.locator('.revisionPair del')).toContainText(
    'The Flats in December'
  )
  await expect(diff.locator('.revisionPair ins')).toContainText('What an Egret')
  await page.keyboard.press('Escape')
  await expect(first).toBeVisible()
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'What an Egret Wrote in Water'
  )
  await first.click()
  await expect(
    diff.getByRole('heading', { name: 'The Flats in December' })
  ).toBeVisible()
  await diff.getByRole('button', { name: 'Load v1 into draft' }).click()
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'The Flats in December'
  )
  await page.getByLabel('Post settings').click()
  await history.click()
  await first.click()
  await expect(diff.getByText('This matches the current draft.')).toBeVisible()
  await expect(
    diff.getByRole('button', { name: 'Load v1 into draft' })
  ).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.getByLabel('Back', { exact: true }).click()
  await expect(page.locator('.dashboard')).toBeVisible()
  await page.goto('/zh-CN/~projects')
  await expect(
    page.getByRole('link', { name: '阅读手记' }).nth(2)
  ).toHaveAttribute('href', origin + '/zh-CN/posts/refrain')
  await page.goto('/posts/refrain')
  const code = await page
    .locator('article code.language-typescript')
    .innerText()
  expect(code.split('\n').filter(line => line.trim())).toHaveLength(17)
  await page.goto('/')
  await test.step('keep the chosen theme and follow system changes on demand', async () => {
    const theme = page.getByRole('combobox', { name: 'Theme' })
    const background = () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(theme).toHaveValue('system')
    const light = await background()
    await theme.selectOption('dark')
    const dark = await background()
    expect(dark).not.toBe(light)
    await page.reload()
    await expect(theme).toHaveValue('dark')
    expect(await background()).toBe(dark)
    await page.emulateMedia({ colorScheme: 'dark' })
    await theme.selectOption('light')
    expect(await background()).toBe(light)
    await theme.selectOption('system')
    expect(await background()).toBe(dark)
    await page.emulateMedia({ colorScheme: 'light' })
    expect(await background()).toBe(light)
  })
  await test.step('open the first search match from the keyboard', async () => {
    await page.keyboard.press('Control+k')
    const search = page.getByRole('searchbox')
    await expect(search).toBeFocused()
    await search.fill('egret')
    const first = page.locator('.searchResults a').first()
    await expect(first).toHaveAttribute('href', '/posts/egret')
    await search.press('ArrowDown')
    await expect(first).toBeFocused()
    await page.keyboard.press('Control+k')
    await expect(search).toBeFocused()
    await search.fill('rain')
    await expect(first).toHaveAttribute('href', '/posts/rain')
    const poem = page.locator('.searchResults a[href="/posts/refrain"] small')
    await expect(poem).toContainText(
      'At the ferry I wait for last night’s rain'
    )
    await expect(poem).not.toContainText('>')
    const river = page.locator('.searchResults a[href="/posts/river"] small')
    await expect(river).toContainText('April rain')
    await expect(river).not.toContainText('North Creek')
    await search.press('Enter')
    await expect(page).toHaveURL(origin + '/posts/rain')
  })
  await page.goto('/')
  const nav = page.locator('.mast nav a:not(.icon)')
  const order = await nav.allTextContents()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  const firstLink = await nav.first().boundingBox()
  for (const path of [
    '/now',
    '/books',
    '/about',
    '/archive',
    '/series',
    '/~albums',
  ]) {
    await page.locator(`.mast nav a[href="${path}"]`).click()
    await expect(nav).toHaveText(order)
    await page.evaluate(() => document.fonts.ready.then(() => true))
    expect((await nav.first().boundingBox())?.x).toBe(firstLink?.x)
    await expect(
      page.locator('.mast nav a[aria-current=page]')
    ).toHaveAttribute('href', path)
  }
  await page.setViewportSize({ width: 320, height: 640 })
  const covers = page.locator('.albums img')
  await expect(covers.first()).toBeVisible()
  await expect(covers.nth(1)).toBeVisible()
  const firstCover = await covers.first().boundingBox()
  expect(firstCover?.width).toBe(firstCover?.height)
  expect((await covers.nth(1).boundingBox())?.y).toBe(firstCover?.y)
  await page.goto('/archive')
  const menu = page.getByRole('button', { name: 'Navigation menu' })
  // 主题控件在页头完成客户端挂载后启用，此时菜单可以接收按键。
  await expect(page.locator('.mast .themePicker select')).toBeEnabled()
  await expect(nav.first()).toBeHidden()
  await menu.press('Enter')
  await page.keyboard.press('Tab')
  await expect(nav.first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await expect(nav.first()).toBeHidden()
  await menu.click()
  await expect(page.getByRole('link', { name: '简体中文' })).toBeInViewport()
  await page.setViewportSize({ width: 1280, height: 850 })
  await expect(page.getByRole('link', { name: '简体中文' })).toHaveAttribute(
    'href',
    '/zh-CN/archive'
  )
  await page.goto('/')
  await expect(page.locator('.post')).toHaveCount(15)
  const lead = page.locator('.post.lead')
  await expect(lead).toHaveAttribute('href', '/posts/egret')
  await expect(lead.locator('img')).toBeVisible()
  await expect(lead.locator('p')).toContainText('forty minutes')
  await page.getByRole('link', { name: 'Next page' }).click()
  await expect(page.locator('.post')).toHaveCount(3)
  await expect(lead).toHaveCount(0)
  await page.goto('/posts/rain')
  await expect(page.locator('article img.diagram')).toBeVisible()
  await expect(page.locator('article .katex')).toHaveCount(3)
  await page.evaluate(() => document.fonts.ready.then(() => true))
  const formula = page.locator('article .katex-display')
  const viewport = page.viewportSize()!
  for (const width of [320, viewport.width]) {
    await page.setViewportSize({ ...viewport, width })
    expect(
      await formula.evaluate(el => [
        el.scrollWidth - el.clientWidth,
        el.scrollHeight - el.clientHeight,
      ])
    ).toEqual([0, 0])
  }
  await expect(page.locator('article table')).toBeVisible()
  await expect(page.locator('article .hljs-keyword').first()).toBeVisible()
  await page.locator('article summary').click()
  await expect(page.locator('article details p')).toBeVisible()
  await page.getByRole('link', { name: '简体中文' }).click()
  await expect(page).toHaveURL(origin + '/zh-CN/posts/rain')
  await expect(
    page.locator('article a[href="/zh-CN/posts/chair"]')
  ).toBeVisible()
  await page.goto('/posts/2036')
  await page.getByLabel('Reading password').fill('river-2036')
  await page.getByRole('button', { name: 'Read article' }).click()
  await expect(page.locator('article')).toContainText('camphor')
  expect((await request.get('/posts/dreams')).status()).toBe(404)
  expect((await request.get('/posts/spring')).status()).toBe(404)
  await page.goto('/posts/digitising-tapes')
  await expect(page).toHaveURL(origin + '/posts/chair')
  const picture = page.getByRole('button', { name: /Enlarge image/ }).first()
  await picture.press('Enter')
  const viewer = page.getByRole('dialog', { name: 'Image preview' })
  await expect(viewer.getByRole('button', { name: 'Close' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(picture).toBeFocused()
  const image = await page.locator('article img').getAttribute('src')
  expect((await request.get(image!)).ok()).toBe(true)
  const [entry] = await get('posts?q=egret&filter=en&kind=post')
  const original = await get('posts/' + entry.id)
  expect(original.title).toBe('The Flats in December')
  const own = {
    ...makeDraft('en'),
    title: 'My entry',
    markdown: '![Tape](' + image + ')',
  }
  for (const data of [{ ...original, title: 'My edited title' }, own]) {
    expect((await api.put('/api/v1/posts', { headers, data })).ok()).toBe(true)
  }
  await test.step('create a series and move a post from the directory', async () => {
    await page.goto('/admin?tab=groups')
    await page.getByRole('button', { name: 'New series' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Series name').fill('Observations')
    await dialog.getByLabel('Search post titles').fill('My entry')
    await dialog.getByRole('button', { name: /My entry/ }).click()
    await dialog.getByText('Create and add').click()
    const row = page.locator('.seriesItem').filter({ hasText: 'Observations' })
    await expect(row.locator('.seriesChoice')).toContainText('My entry')
    await row.getByText('Add post').click()
    await dialog.getByLabel('Search post titles').fill('My edited title')
    await dialog.getByRole('button', { name: /My edited title/ }).click()
    await dialog.getByText('Move to series').click()
    await expect(row.locator('.seriesChoice')).toHaveCount(2)
    await expect(row.locator('.seriesChoice').last()).toContainText('#2')
    expect(await get('posts/' + entry.id)).toMatchObject({
      series_name: 'Observations',
      position: 2,
    })
    const reader = await page.context().newPage()
    await reader.goto('/series')
    await reader.getByText('Observations').click()
    await expect(reader.locator('a.post h3')).toHaveText([
      'What an Egret Wrote in Water',
    ])
    await reader.close()
    await row.locator('.seriesChoice').first().click()
    await dialog.getByText('Remove from series').click()
    await expect(row.locator('.seriesChoice')).toHaveCount(1)
    expect((await get('posts/' + own.id)).series_name).toBeNull()
    await page.setViewportSize({ width: 320, height: 700 })
    await row.getByText('Add post').click()
    const search = dialog.getByLabel('Search post titles')
    await search.fill('My entry')
    await dialog.getByRole('button', { name: /My entry/ }).click()
    const add = dialog.getByRole('button', { name: 'Add', exact: true })
    await expect(add).toBeInViewport({ ratio: 1 })
    await add.click()
    await expect(row.locator('.seriesChoice')).toHaveCount(2)
    expect(await get('posts/' + own.id)).toMatchObject({
      series_name: 'Observations',
      position: 3,
    })
    await page.setViewportSize({ width: 1280, height: 850 })
  })
  await page.goto('/admin?tab=settings')
  const remove = page.getByRole('button', { name: 'Remove sample content' })
  page.once('dialog', dialog => dialog.accept())
  await remove.click()
  await expect(remove).toHaveCount(0)
  const after = await get('backup')
  expect(after.drafts).toHaveLength(2)
  expect(after.media).toHaveLength(3)
  expect(after.features).toMatchObject({
    comments: 0,
    showcases: 0,
    extensions: 0,
  })
  expect((await get('posts/' + entry.id)).title).toBe('My edited title')
  expect((await get('posts/' + own.id)).markdown).toBe(own.markdown)
  expect((await api.get(image!)).ok()).toBe(true)
  expect((await request.get(image!)).status()).toBe(404)
  expect((await request.get('/posts/chair')).status()).toBe(404)
})
