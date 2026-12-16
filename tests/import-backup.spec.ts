import { expect, test } from '@playwright/test'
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
import { makeDraft } from '../src/shared/content'
import { installSite, section, fitsScreen } from './site'
import { checkListings } from './listings'
test.use({ baseURL: 'http://127.0.0.1:8803' })

test('import bilingual articles and restore content and media to an empty site', async ({
  page,
  browser,
  request,
}, testInfo) => {
  await installSite(page)
  const origin = new URL(page.url()).origin
  const headers = { Origin: origin }
  const entry = {
    ...makeDraft('en'),
    title: 'A first entry',
    markdown: 'Original',
  }
  const save = async (data: unknown) =>
    expect(
      (await page.request.put('/api/v1/posts', { headers, data })).ok()
    ).toBe(true)
  await save(entry)
  const upload = await page.request.post(
    '/api/v1/media?owner=' + entry.id + '&name=sample.png',
    {
      headers: { ...headers, 'Content-Type': 'image/png' },
      data: await page.screenshot(),
    }
  )
  expect(upload.status()).toBe(201)
  const { url: image } = await upload.json()
  await save({ ...entry, version: 1, markdown: '![sample](' + image + ')' })
  const endpoint = '/api/v1/posts/' + entry.id
  expect(
    (
      await page.request.post(endpoint + '/publish', {
        headers,
        data: { version: 2, visibility: 'public' },
      })
    ).ok()
  ).toBe(true)
  await save({ ...entry, version: 2, markdown: 'Unpublished changes' })
  expect(
    (await page.request.post(endpoint + '/withdraw', { headers })).ok()
  ).toBe(true)
  await save({
    ...makeDraft('en'),
    title: 'Offline entry',
    markdown: 'Hidden passage',
    draft_visibility: 'private',
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark' })

  await page.getByRole('button', { name: 'Switch language' }).click()
  await expect(page.getByRole('heading', { name: '文章' })).toBeVisible()
  await section(page, '设置')
  await expect(page.getByLabel('站点名称')).toHaveValue('Journal')
  await checkListings(page, request, testInfo)
  const englishId =
    await test.step('preview a bilingual ZIP, retry one failed draft and prevent duplicates', async () => {
      const zip = new ZipWriter(new Uint8ArrayWriter(), {
        useWebWorkers: false,
      })
      await zip.add(
        'docs/en/posts/2020/01/02-bird.md',
        new TextReader(
          '---\ntitle: Birdwatching\ntags: [field]\ndate: 2020-01-02\n---\n![Bird](/bird.png#width=320 "Bird")'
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
      await expect(page.locator('.imports [role=status]')).toContainText(
        '图片 1 张 · 双语配对 1 组 · 发布后跳转 2 条'
      )
      await page.locator('summary').filter({ hasText: 'Birdwatching' }).click()
      await expect(
        page.getByText('/en/posts/2020/01/02-bird → /posts/02-bird')
      ).toBeVisible()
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
        .locator('.file-picker')
        .dispatchEvent('dragover', { dataTransfer })
      await expect(page.locator('.file-picker')).toHaveAttribute(
        'data-dragging',
        'true'
      )
      await page.locator('.file-picker').dispatchEvent('drop', { dataTransfer })
      await dataTransfer.dispose()
      await page.getByLabel(/导入后公开发布/).check()
      await expect(page.locator('.imports [role=status]')).toContainText(
        '需检查排版 1 篇'
      )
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
  await test.step('preview one logo for the header and browser tab', async () => {
    const logo = page.getByRole('img', { name: '站点 Logo 与浏览器图标' })
    await expect(
      page.getByRole('group', { name: '浏览器图标', exact: true })
    ).toHaveCount(0)
    await expect(logo).toHaveAttribute('src', '/heron.svg')
    const file = {
      name: 'site.png',
      mimeType: 'image/png',
      buffer: await page.screenshot({
        clip: { x: 12, y: 8, width: 36, height: 72 },
      }),
    }
    await page
      .getByRole('group', { name: '站点 Logo 与浏览器图标' })
      .locator('input')
      .setInputFiles({
        ...file,
        buffer: Buffer.from('invalid'),
      })
    await expect(page.getByRole('alert')).toContainText('PNG')
    await expect(logo).toHaveAttribute('src', '/heron.svg')
    const choose = page.waitForEvent('filechooser')
    await page
      .getByRole('button', { name: '上传 站点 Logo 与浏览器图标' })
      .press('Enter')
    await (await choose).setFiles(file)
    await expect(logo).toHaveAttribute('src', /^blob:/)
    await expect(logo).toHaveCSS('height', '32px')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.getByText('首页与页脚').click()
    await page.getByLabel('首页简介').fill('Field notes')
    await page.getByLabel('页脚文字').fill('Made by Editor')
    await page
      .getByRole('group', { name: '作者头像' })
      .locator('input')
      .setInputFiles({ ...file, name: 'profile.png' })
    const status = async () =>
      (await (await page.request.get('/api/v1/auth/status')).json()).site
    expect(await status()).toMatchObject({ logo_id: null, avatar_id: null })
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
    expect(saved.logo_id).not.toBe(saved.avatar_id)
    await expect(logo).toHaveAttribute('src', '/media/' + saved.logo_id)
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
      comments: 0,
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
    const portable = page.getByRole('button', { name: '导出文稿和图片' })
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
    const imageRef =
      /!\[Bird\]\(\.\.\/(media\/[\w-]+\.png)#width=320 "Bird"\)/.exec(text)
    expect(files.some(file => file.filename === imageRef?.[1])).toBe(true)
    expect(files.some(file => file.filename === 'manifest.json')).toBe(false)
    await archive.close()
    await page.getByRole('button', { name: '下载加密备份' }).click()
    await page.getByLabel('备份密码', { exact: true }).fill(archivePassword)
    await page.getByLabel('确认备份密码').fill(archivePassword)
    const download = page.waitForEvent('download', { timeout: 30000 })
    await page.getByRole('button', { name: '下载加密备份' }).click()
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
    await visitor.goto(target + '/')
    await expect(visitor.locator('.byline')).toContainText('Field notes')
    await expect(visitor.locator('.byline img')).toHaveAttribute(
      'src',
      '/media/' + before.site.avatar_id
    )
    expect(
      (
        await visitor.request.get(target + '/media/' + before.site.avatar_id)
      ).ok()
    ).toBe(true)
    await expect(visitor.locator('footer')).toContainText('Made by Editor')
    await visitor.goto(target + '/posts/page-1')
    const logoUrl = '/media/' + before.site.logo_id
    await expect(visitor.locator('.logo img')).toHaveAttribute('src', logoUrl)
    await expect(visitor.locator('.logo img')).toHaveCSS('height', '26px')
    await expect(visitor.locator('link[rel="icon"]')).toHaveAttribute(
      'href',
      logoUrl
    )
    expect((await visitor.request.get(target + logoUrl)).ok()).toBe(true)
    expect(
      await visitor
        .locator('.logo img')
        .evaluate((img: HTMLImageElement) => img.naturalWidth)
    ).toBeGreaterThan(0)
    await expect(visitor.locator('footer')).toContainText('Made by Editor')
    await expect(visitor.locator('footer a[href*="github.com"]')).toHaveCount(0)
    expect((await visitor.request.get(target + image)).status()).toBe(404)
    await destination.screenshot({
      path: testInfo.outputPath('site-icons.png'),
    })
    const credit = destination.getByRole('checkbox', {
      name: 'Show “Built with InkHeron” in the footer',
    })
    await expect(credit).not.toBeChecked()
    await credit.check()
    await destination
      .getByRole('button', { name: 'Restore default Site logo and favicon' })
      .click()
    await expect(
      destination.getByRole('img', { name: 'Site logo and favicon' })
    ).toHaveAttribute('src', '/heron.svg')
    await destination.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
      destination.getByRole('button', { name: 'Saved', exact: true })
    ).toBeDisabled()
    expect((await visitor.request.get(target + logoUrl)).status()).toBe(404)
    await visitor.reload()
    await expect(visitor.locator('footer')).toContainText('Built with InkHeron')
    await expect(visitor.locator('.logo img')).toHaveAttribute(
      'src',
      '/heron.svg'
    )
    await expect(visitor.locator('link[rel="icon"]')).toHaveAttribute(
      'href',
      '/heron.svg'
    )
    await visitor.close()
    await destination.close()
  })
})
