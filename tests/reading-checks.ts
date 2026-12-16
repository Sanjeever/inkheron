import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

export async function checkPublishedArticle(
  page: Page,
  image: string,
  testInfo: TestInfo
) {
  const origin = new URL(page.url()).origin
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
        .filter(name => /\.(js|css)$/.test(name))
    )
    const files = [...new Set(assets)]
    const styles = files.filter(name => name.endsWith('.css'))
    const css = styles
      .map(name => readFileSync('dist/client' + name, 'utf8'))
      .join('\n')
    expect(css).toContain('.reader')
    expect(css).not.toContain('.dashboard')
    expect(css).not.toContain('.editor-panel')
    expect(css).not.toContain('.field-sizing-content')
    expect(css).not.toContain('.cm-editor')
    const scripts = files
      .filter(name => name.endsWith('.js'))
      .map(name => ({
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
    await expect(reader.locator('.toc__inline')).not.toHaveAttribute('open')
    await reader.getByRole('button', { name: 'Search' }).click()
    await reader.getByRole('searchbox').fill('JOURNAL')
    await expect(reader.locator('.search-dialog mark')).toHaveText('journal')
    await expect(reader.locator('.search-dialog small')).not.toContainText('![')
    await expect(reader.locator('.search-dialog small')).not.toContainText(
      '**published**'
    )
    await reader.screenshot({ path: testInfo.outputPath('search.png') })
    await reader.keyboard.press('ArrowDown')
    await expect(reader.locator('.search-dialog a').first()).toBeFocused()
    await reader.keyboard.press('ArrowUp')
    await expect(reader.getByRole('searchbox')).toBeFocused()
    await reader.keyboard.press('Escape')
    await expect(reader.locator('.search-dialog')).toBeHidden()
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
}
