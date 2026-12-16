import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fromMarkdown } from '../src/client/files'
import { installSite } from './site'
test.use({ baseURL: 'http://127.0.0.1:8802' })
test('read a long article, change access and resume reading', async ({
  page,
  browser,
  request,
}, testInfo) => {
  await installSite(page)
  const origin = new URL(page.url()).origin
  const headers = { Origin: origin }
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
  if (!sample) {
    expect(documentHtml.split('清晨的渡船').length - 1).toBe(1600)
    expect(documentHtml).not.toMatch(/href="[^"]*katex[^"]*\.css"/)
  }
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
  if (!sample) {
    const short = '/api/v1/search?locale=zh-CN&q=' + encodeURIComponent('渡船')
    expect(await (await request.get(short)).json()).toEqual([])
  }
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
    await expect(reader.locator('.reading-menu__size output')).toHaveText(
      '19px'
    )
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
    await expect(reader.locator('.reading-menu__size output')).toHaveText(
      '17px'
    )
    await reader.getByRole('button', { name: '重置' }).click()
    await expect(article).toHaveCSS('font-size', '16px')
    expect(
      await reader.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390)
    await reader.close()
  })
})
