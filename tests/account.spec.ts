import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { installSite, section, fitsScreen } from './site'
test.use({ baseURL: 'http://127.0.0.1:8800' })
test('install the site, navigate the dashboard and recover the account', async ({
  page,
  browser,
  request,
}, testInfo) => {
  expect((await request.get('/api/v1/posts')).status()).toBe(401)
  const { password, newPost } = await installSite(page)
  const origin = new URL(page.url()).origin
  await expect(page.locator('.entry-tools__filters')).toHaveCount(0)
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
    await page.getByRole('link', { name: 'Advanced' }).click()
    if (process.env.WORKERS_CI_COMMIT_SHA)
      await expect(page.locator('.settings__body code')).toHaveText(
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
    const thumbnail = page.getByRole('button', { name: 'screen.png' })
    await thumbnail.press('Enter')
    await page.getByRole('button', { name: 'Collapse' }).press('Enter')
    await expect(thumbnail).toBeFocused()
    await thumbnail.press('Enter')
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
  await page.getByRole('button', { name: 'Switch language' }).click()
  await expect(page.getByRole('heading', { name: '文章' })).toBeVisible()
  await section(page, '设置')
  await expect(page.getByLabel('站点名称')).toHaveValue('Journal')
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
