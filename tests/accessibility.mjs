import assert from 'node:assert/strict'
import { start, url, waitForRoute, attachApiMock } from './browser.mjs'
const { browser, page, runtimeErrors, backendState } = await start('aarav@nexa.in')
try {
  const violationsByPage = []
  async function analyze(theme, name, target = page) {
    assert.equal(await target.locator('html').getAttribute('data-theme'), theme)
    if (!(await target.evaluate(() => !!window.axe))) {
      await target.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    }
    const result = await target.evaluate(async () => {
      await document.fonts.ready
      const transitions = document
        .getAnimations()
        .filter(
          (animation) =>
            animation.playState === 'running' && animation.effect?.getComputedTiming().endTime < 1000,
        )
      await Promise.allSettled(transitions.map((animation) => animation.finished))
      const { violations } = await window.axe.run({
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })
      return violations.map((v) => [
        v.id,
        v.nodes.length,
        v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary]),
      ])
    })
    if (result.length) violationsByPage.push({ theme, name, result })
    console.log(theme, name, result.length ? JSON.stringify(result) : 'passed')
  }
  const dialog = page.getByRole('dialog')
  async function scanDialog(theme, name) {
    await dialog.waitFor()
    await analyze(theme, name)
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
  }
  async function navigate(name, mobile = false) {
    const nav = page.locator(mobile ? '.bottomNav' : 'aside')
    await nav.getByRole('button', { name: new RegExp('^' + name) }).click()
    await waitForRoute(page, name)
  }

  // Create one lead with email & follow-up so chart tooltip, lead details, and follow-up row direct actions are scanned
  await page.getByRole('button', { name: 'Add lead', exact: true }).click()
  await dialog.getByLabel('Full name *', { exact: true }).fill('Aditya Sharma')
  await dialog.getByLabel('Phone number *', { exact: true }).fill('9876543210')
  await dialog.getByLabel('Email', { exact: true }).fill('aditya@example.com')
  await dialog.getByLabel('Schedule a follow-up').check()
  await dialog.getByRole('button', { name: 'Add lead', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })

  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await page.setViewportSize({ width: 1440, height: 950 })
      await navigate('Dashboard')
      await page.getByRole('button', { name: 'Switch to dark theme', exact: true }).click()
      await page.locator('html[data-theme="dark"]').waitFor({ state: 'attached' })
    }
    await analyze(theme, 'Dashboard')
    const plot = page.getByRole('group', { name: /Lead trend chart/ })
    await plot.hover()
    await plot.locator('.tip').waitFor()
    await analyze(theme, 'Chart tooltip')
    await page.mouse.move(0, 0)
    await plot.locator('.tip').waitFor({ state: 'hidden' })

    await page.keyboard.press('Control+k')
    await dialog.getByRole('searchbox').fill('Aditya Sharma')
    await dialog.getByText('Aditya Sharma').first().waitFor()
    await dialog.getByRole('searchbox').press('Enter')
    await dialog.getByRole('heading', { name: 'Lead details' }).waitFor()
    await scanDialog(theme, 'Keyboard search and lead details')
    await page.getByRole('button', { name: 'Add lead', exact: true }).click()
    await scanDialog(theme, 'Lead form')

    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
    await attachApiMock(adminCtx, backendState)
    const adminTab = await adminCtx.newPage()
    await adminTab.addInitScript((t) => localStorage.setItem('relay-theme', t), theme)
    await adminTab.goto(url)
    await adminTab.getByRole('heading', { name: 'Sign in to Relay' }).waitFor()
    await analyze(theme, 'Sign in email step', adminTab)
    await adminTab.getByLabel('Work email').fill('arun@relay.in')
    await adminTab.getByRole('button', { name: 'Continue with email' }).click()
    await adminTab.getByRole('heading', { name: 'Check your email' }).waitFor()
    await analyze(theme, 'Sign in OTP verification', adminTab)
    for (let i = 0; i < 6; i++) {
      await adminTab.getByLabel(`Digit ${i + 1} of 6`).fill('654321'[i])
    }
    await adminTab.getByRole('button', { name: 'Verify & sign in' }).click()
    await waitForRoute(adminTab, 'Dashboard')
    await analyze(theme, 'Super Admin Dashboard', adminTab)
    await adminTab.locator('aside').getByRole('button', { name: 'Firms' }).click()
    await waitForRoute(adminTab, 'Firms')
    await analyze(theme, 'Super Admin Firms', adminTab)
    await adminTab.locator('aside').getByRole('button', { name: 'Reports' }).click()
    await waitForRoute(adminTab, 'Reports')
    await analyze(theme, 'Super Admin Subscription Report', adminTab)
    await adminTab.getByRole('button', { name: /account menu$/ }).click()
    await adminTab.getByRole('button', { name: 'Log out', exact: true }).click()
    await adminTab.getByRole('dialog').getByRole('button', { name: 'Log out', exact: true }).click()
    await adminCtx.close()

    await navigate('Branches')
    await analyze(theme, 'Branches')
    await page.getByRole('button', { name: 'Add branch', exact: true }).first().click()
    await scanDialog(theme, 'Branch form')

    await navigate('Settings')
    await analyze(theme, 'Settings')
    await navigate('Dashboard')
    await page.setViewportSize({ width: 390, height: 844 })
    await analyze(theme, 'Mobile dashboard')
    for (const name of ['Leads', 'Follow-ups', 'Team']) {
      await navigate(name, true)
      if (name === 'Follow-ups') {
        await page.locator('.tabs button').filter({ hasText: /^All/ }).click()
        await page.locator('.followRow').first().waitFor()
      }
      await analyze(theme, 'Mobile ' + name)
    }
    await page.locator('.bottomNav').getByRole('button', { name: 'More' }).click()
    await page.locator('.drawer aside').waitFor()
    await analyze(theme, 'Mobile navigation drawer')
    await page.keyboard.press('Escape')
    await page.locator('.shell:not(.drawer)').waitFor()
  }
  assert.deepEqual(runtimeErrors, [], 'Unexpected runtime or hydration errors')
  if (violationsByPage.length) process.exitCode = 1
} finally {
  await browser.close()
}
