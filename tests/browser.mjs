import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
export const url = process.env.RELAY_URL || 'http://127.0.0.1:4180/'

// Check the router and rendered workspace independently. During a Next transition
// the previous page can still have a visible heading after navigation starts.
export async function waitForRoute(page, name) {
  const pathname = name === 'Dashboard' ? '/' : '/' + name.toLowerCase() + '/'
  await page.waitForURL((location) => location.pathname === pathname && !location.hash)
  await page.locator('aside .navItem[aria-current="page"]').filter({ hasText: name }).waitFor({
    state: 'attached',
  })
  await page.locator('main h1').waitFor()
}

export async function start() {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: true,
  })
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } })
  context.setDefaultTimeout(12000)
  const runtimeErrors = []
  context.on('page', (tab) => {
    tab.on('pageerror', (error) => runtimeErrors.push(error.message))
    tab.on('console', (msg) => {
      if (msg.type() !== 'error') return
      console.error('Console:', msg.text().slice(0, 300))
      if (/hydrat|Minified React error/i.test(msg.text())) runtimeErrors.push(msg.text())
    })
  })
  const page = await context.newPage()
  try {
    await page.goto(url, { timeout: 20000 })
    await waitForRoute(page, 'Dashboard')
    await page.evaluate(() => document.fonts.ready.then(() => true))
    return { browser, context, page, runtimeErrors }
  } catch (error) {
    await browser.close()
    throw error
  }
}
export async function snap(page, name, width, height = 950) {
  mkdirSync('test-output', { recursive: true })
  await page.bringToFront()
  await page.setViewportSize({ width, height })
  // Let fixed navigation and its backdrop update after a viewport change.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  await page.screenshot({ path: 'test-output/' + name + '.png', animations: 'disabled' })
}
