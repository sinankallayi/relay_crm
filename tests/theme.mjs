import assert from 'node:assert/strict'
import { start, url, waitForRoute } from './browser.mjs'

const { browser, context, page, runtimeErrors } = await start()
const key = 'relay-theme'
const toggle = (tab, target) =>
  tab.getByRole('button', { name: 'Switch to ' + target + ' theme', exact: true })
const radio = (name) => page.getByRole('radio', { name, exact: true })

async function expectTheme(tab, expected) {
  await tab.locator('html[data-theme="' + expected + '"]').waitFor({ state: 'attached' })
  await toggle(tab, expected === 'light' ? 'dark' : 'light').waitFor()
  assert.equal(
    await tab.evaluate(() => getComputedStyle(document.documentElement).colorScheme),
    expected,
  )
  assert.equal(await tab.locator('meta[name="color-scheme"]').count(), 1)
  assert.equal(await tab.locator('meta[name="color-scheme"]').getAttribute('content'), expected)
  assert.equal(await tab.locator('meta[name="theme-color"]').count(), 1)
  assert.equal(
    await tab.locator('meta[name="theme-color"]').getAttribute('content'),
    expected === 'light' ? '#eef0f3' : '#16110f',
  )
}

// Keep the HTML and CSS, but withhold Next's client bundles so hydration cannot
// correct a flash of the default theme before the assertion runs.
async function checkBeforeHydration() {
  const cold = await browser.newContext({
    serviceWorkers: 'block',
    colorScheme: 'light',
    storageState: {
      cookies: [],
      origins: [{ origin: new URL(url).origin, localStorage: [{ name: key, value: 'dark' }] }],
    },
  })
  try {
    const shell = await cold.newPage()
    let withheld = 0
    await shell.route('**/_next/static/**/*.js*', (route) => {
      withheld++
      return route.fulfill({ contentType: 'application/javascript', body: '' })
    })
    await shell.goto(new URL('/settings/', url).href)
    assert(withheld > 0, 'The test must intercept the Next.js client bundles')
    assert.equal(await shell.locator('html').getAttribute('data-theme'), 'dark')
    assert.equal(await shell.locator('meta[name="color-scheme"]').count(), 1)
    assert.equal(await shell.locator('meta[name="color-scheme"]').getAttribute('content'), 'dark')
    assert.equal(await shell.locator('meta[name="theme-color"]').count(), 1)
    assert.equal(await shell.locator('meta[name="theme-color"]').getAttribute('content'), '#16110f')
    assert.equal(
      await shell.evaluate(() => getComputedStyle(document.documentElement).colorScheme),
      'dark',
    )
  } finally {
    await cold.close()
  }
}

try {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.evaluate((name) => localStorage.removeItem(name), key)
  await page.reload()
  await waitForRoute(page, 'Dashboard')
  await expectTheme(page, 'light')
  const light = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)

  await toggle(page, 'dark').press('Enter')
  await expectTheme(page, 'dark')
  await page.waitForFunction(
    (previous) => getComputedStyle(document.documentElement).backgroundColor !== previous,
    light,
  )
  assert.equal(await page.evaluate((name) => localStorage.getItem(name), key), 'dark')
  await page.reload()
  await waitForRoute(page, 'Dashboard')
  await expectTheme(page, 'dark')
  await checkBeforeHydration()
  console.log('Light default, keyboard toggle, reload and saved theme before hydration passed')

  await page.locator('aside').getByRole('button', { name: 'Settings' }).click()
  await waitForRoute(page, 'Settings')
  await expectTheme(page, 'dark')
  assert(await radio('Dark').isChecked())
  await page.getByLabel('Full name', { exact: true }).fill('Unsubmitted change')
  await radio('Light').press('Space')
  await expectTheme(page, 'light')
  assert(await radio('Light').isChecked())
  assert.equal(await page.getByLabel('Full name', { exact: true }).inputValue(), 'Unsubmitted change')
  assert.equal(await page.evaluate((name) => localStorage.getItem(name), key), 'light')

  // Render an unauthenticated tab in the same browser context to test cross-tab theme sync with login.
  const login = await context.newPage()
  await login.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }),
    }),
  )
  await login.setViewportSize({ width: 320, height: 750 })
  await login.goto(url)
  await login.getByRole('heading', { name: 'Sign in to Relay' }).waitFor()
  await expectTheme(login, 'light')
  await toggle(login, 'dark').click()
  await expectTheme(login, 'dark')
  await page.bringToFront()
  await expectTheme(page, 'dark')
  assert(await radio('Dark').isChecked())
  await page.setViewportSize({ width: 390, height: 844 })
  await toggle(page, 'light').click()
  await login.bringToFront()
  await expectTheme(login, 'light')
  await login.close()
  console.log('Settings, mobile sign-in and two-way cross-tab synchronization passed')

  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await toggle(page, 'dark').click()
  await page.reload()
  await waitForRoute(page, 'Settings')
  await expectTheme(page, 'dark')
  console.log('Saved appearance survives reload')

  await page.evaluate((name) => localStorage.setItem(name, 'invalid'), key)
  await page.reload()
  await waitForRoute(page, 'Settings')
  await expectTheme(page, 'light')
  assert(await radio('Light').isChecked())

  await page.goto(new URL('/404.html', url).href)
  await page.getByRole('heading', { name: 'Page not found' }).waitFor()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light')
  assert.equal(await page.locator('meta[name="color-scheme"]').count(), 1)
  assert.equal(await page.locator('meta[name="theme-color"]').count(), 1)
  const backLink = page.getByRole('link', { name: 'Go to dashboard' })
  assert.equal(await backLink.evaluate((el) => getComputedStyle(el).textDecorationLine), 'none')
  await backLink.click()
  await waitForRoute(page, 'Dashboard')

  assert.deepEqual(runtimeErrors, [], 'Unexpected runtime or hydration errors')
  console.log(
    'Invalid stored value falls back to light, 404 route verified. No runtime or hydration errors.',
  )
} finally {
  await browser.close()
}
