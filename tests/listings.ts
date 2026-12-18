import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { makeDraft } from '../src/shared/content'
import { section, fitsScreen } from './site'

export async function checkListings(
  page: Page,
  request: import('@playwright/test').APIRequestContext,
  testInfo: TestInfo
) {
  const draft = makeDraft('en')
  const headers = { Origin: new URL(page.url()).origin }
  const data = { version: 1, visibility: 'public' }
  await test.step('paginate tied dates and replace a cached revision', async () => {
    const records: import('../src/shared/content').Draft[] = []
    for (let n = 0; n < 16; n++) {
      const item = {
        ...draft,
        title: 'Page ' + n,
        description: n === 1 ? 'Notes from the coast' : '',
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
            data: {
              ...data,
              published_at: n === 1 ? Date.UTC(2020, 6) : Date.UTC(2018, 6),
            },
          })
        ).ok()
      ).toBeTruthy()
    }
    const reader = await page.context().newPage()
    await reader.goto('/')
    const links = reader.locator('a.post')
    await expect(links).toHaveCount(15)
    await expect(links.first().getByRole('heading', { level: 2 })).toHaveText(
      'Page 1'
    )
    const cover = links.locator('img')
    await expect(cover).toBeVisible()
    await expect
      .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0)
    await expect(
      reader.getByRole('link', { name: 'Full archive' })
    ).toHaveAttribute('href', '/archive')
    await expect(links.locator('p')).toHaveText(['Notes from the coast'])
    await expect(reader.locator('#year-2020 time')).toContainText('2020')
    const revised = await page.request.put('/api/v1/posts', {
      headers,
      data: { ...records[1], description: 'Unpublished edits', version: 1 },
    })
    expect(revised.ok()).toBeTruthy()
    await reader.reload()
    await expect(links.locator('p')).toHaveText(['Notes from the coast'])
    await expect(reader.locator('main')).not.toContainText('Unpublished edits')
    const headings = links.getByRole('heading')
    await expect(headings).toHaveCount(15)
    const titles = await headings.allTextContents()
    expect(titles.every(title => title.startsWith('Page '))).toBe(true)
    await reader.getByText('Next page').click()
    await expect(links).toHaveCount(1)
    await expect(cover).toHaveCount(0)
    await expect(headings).toHaveCount(1)
    expect(titles).not.toContain(await headings.innerText())
    await reader.getByText('Previous page').click()
    await expect(headings).toHaveText(titles)
    const archive = await reader.goto('/archive')
    expect((await archive!.text()).split('Page 15')).toHaveLength(2)
    await expect(reader).toHaveTitle('Archive · Journal')
    await expect(reader.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Archive · Journal'
    )
    await expect(links).toHaveCount(16)
    await expect(reader.locator('#archive')).not.toContainText(
      'Notes from the coast'
    )
    await expect(reader.locator('.archive__years a')).toHaveText([
      '2020 (1)',
      '2018 (15)',
    ])
    await reader.getByRole('link', { name: '2018 (15)' }).click()
    await expect(reader).toHaveURL(/#year-2018$/)
    await expect(reader.locator('#year-2018')).toBeInViewport()
    await expect(reader.getByText('A first entry')).toHaveCount(0)
    await reader.screenshot({ path: testInfo.outputPath('archive.png') })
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
    expect(map).not.toContain('/posts/a-first-entry')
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
    await section(page, '设置')
    expect(
      await (await request.get('/api/v1/search?locale=en&q=Replacement')).json()
    ).toEqual([])
  })
  await test.step('paginate posts and check access after changing visibility', async () => {
    await section(page, '文章')
    await expect(page.getByRole('button', { name: '下一页' })).toBeEnabled()
    await fitsScreen(page)
    await page.getByRole('checkbox').first().check()
    await page.getByRole('button', { name: /全选本页/ }).click()
    await fitsScreen(page)
    await page.getByRole('button', { name: '取消' }).click()
    const titles = page.locator('.entry__title')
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
      expect((await request.get('/posts/page-1')).status()).toBe(
        visible ? 200 : 404
      )
    }
    await section(page, '设置')
  })
}
