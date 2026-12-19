import assert from 'node:assert/strict'
import { start, waitForRoute } from './browser.mjs'
const { browser, page, runtimeErrors } = await start()
try {
  const violationsByPage = []
  async function analyze(theme, name) {
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme)
    if (!(await page.evaluate(() => !!window.axe))) {
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    }
    const result = await page.evaluate(async () => {
      await document.fonts.ready
      // Let short transitions settle without waiting on ambient looping effects.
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
    await page.getByRole('heading', { name, level: 1, exact: true }).waitFor()
  }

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
    await page.getByRole('button', { name: 'Switch role', exact: true }).click()
    await scanDialog(theme, 'Role picker')

    await navigate('Settings')
    await analyze(theme, 'Settings')
    await navigate('Dashboard')
    await page.setViewportSize({ width: 390, height: 844 })
    await analyze(theme, 'Mobile dashboard')
    for (const name of ['Leads', 'Follow-ups', 'Team']) {
      await navigate(name, true)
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
