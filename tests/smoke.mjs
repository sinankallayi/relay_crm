import assert from 'node:assert/strict'
import { start, url, snap, waitForRoute } from './browser.mjs'
const { browser, context, page: p, runtimeErrors } = await start()
const overflow = []
const btn = (name, root = p) => root.getByRole('button', { name, exact: true })
const click = (name, root) => btn(name, root).first().click()
const dialog = p.getByRole('dialog')
const field = (name) => dialog.getByLabel(name, { exact: true })
const select = (name, value) => field(name).selectOption(value)
const visit = async (name) => {
  await p.locator('aside .navItem').filter({ hasText: name }).first().click()
  await waitForRoute(p, name)
}
async function role(name, firm, account) {
  await click('Switch role')
  await click(name, dialog)
  if (firm) await select('Firm', firm)
  if (account) await select('Demo account', account)
  await click('Switch role', dialog)
  await dialog.waitFor({ state: 'hidden' })
  await waitForRoute(p, 'Dashboard')
}

async function verifyLeadFilters() {
  await waitForRoute(p, 'Leads')
  const current = new URL(p.url())
  assert.equal(current.searchParams.get('stage'), 'New')
  assert.equal(current.searchParams.get('period'), '30')
  assert.equal(await p.getByLabel('Status', { exact: true }).inputValue(), 'New')
  assert.equal(await p.getByLabel('Lead creation date', { exact: true }).inputValue(), '30')
}
async function inspect(prefix) {
  if (['firm-Dashboard', 'manager', 'sales', 'admin-Dashboard'].includes(prefix)) {
    await click('Switch to dark theme')
    await p.locator('html[data-theme="dark"]').waitFor({ state: 'attached' })
    await click('Switch to light theme')
    await p.locator('html[data-theme="light"]').waitFor({ state: 'attached' })
  }
  for (const [w, h] of [
    [1440, 960],
    [1280, 800],
    [1024, 768],
    [768, 1000],
    [390, 844],
    [320, 750],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    const result = await p.evaluate(() => {
      const over = document.documentElement.scrollWidth - innerWidth
      const bad = [
        ...document.querySelectorAll(
          '.tableWrap,.card,.metrics,.followRow,.modalInside,.capacity,.tabs,.actions,.metricLabel',
        ),
      ]
        .filter((el) => el.scrollWidth > el.clientWidth + 3)
        .map((el) => el.className + ':' + (el.scrollWidth - el.clientWidth))
      return { over, bad }
    })
    if (result.over || result.bad.length) console.log('Layout', prefix, w, result)
    if (result.over > 1) overflow.push(prefix + ' at ' + w)
    if ([1440, 390].includes(w) && process.env.RELAY_SCREENSHOTS !== '0') {
      await snap(p, prefix + w, w, h)
    }
  }
  await p.setViewportSize({ width: 1440, height: 930 })
}
try {
  await btn('Add lead').waitFor()
  await p.waitForFunction(() => !!navigator.serviceWorker?.controller, undefined, { timeout: 20000 })
  const second = await context.newPage()
  await second.goto(url)
  await second.getByText(/Already logged in/).waitFor({ timeout: 7000 })
  console.log('Duplicate session blocked')
  await click('Sales Executive', second)
  await second.getByLabel('Demo account').selectOption('f0u3')
  await click('Sign in', second)
  await waitForRoute(second, 'Dashboard')
  await p.bringToFront()
  for (const [n, page] of [
    'Dashboard',
    'Leads',
    'Follow-ups',
    'Team',
    'Reports',
    'Activity',
    'Settings',
    'Help',
  ].entries()) {
    if (n) await visit(page)
    await inspect('firm-' + page)
  }
  await visit('Dashboard')
  await p.getByLabel('Date range').selectOption('7')
  await p.getByLabel('Date range').selectOption('30')
  await p.getByLabel('Chart interval').selectOption('Weekly')
  await click('Breakdown options')
  await click('Lead status')
  await p.locator('.sliceList button').filter({ hasText: 'New' }).click()
  await verifyLeadFilters()
  await visit('Follow-ups')
  await p.goBack()
  await verifyLeadFilters()
  await p.reload()
  await verifyLeadFilters()
  console.log('Lead filters survived browser history and reload')
  await click('Add lead')
  await field('Full name *').fill('Alia Demo')
  await field('Phone number *').fill('123')
  await click('Add lead', dialog)
  await dialog.getByText(/valid phone/).waitFor()
  await field('Phone number *').fill('9991123456')
  await select('Assigned to', 'f0u3')
  await field('Schedule a follow-up').check()
  await snap(p, 'new-lead', 390, 844)
  await click('Add lead', dialog)
  await p.setViewportSize({ width: 1440, height: 940 })
  await p.getByRole('status').filter({ hasText: 'Lead added' }).waitFor()
  await second.bringToFront()
  await second.getByText('Alia Demo').first().waitFor({ timeout: 10000 })
  await second.close()
  console.log('Cross-window update received')
  await p.keyboard.press('Control+k')
  await dialog.getByRole('searchbox').fill('Alia Demo')
  await dialog.locator('.picker').first().click()
  await dialog.getByText('Lead details').waitFor()
  await snap(p, 'details', 390, 844)
  await p.setViewportSize({ width: 1440, height: 930 })
  await click('Close dialog', dialog)
  await role('Manager', 'f0', 'f0u1')
  await inspect('manager')
  for (const page of ['Leads', 'Follow-ups', 'Team', 'Reports', 'Activity', 'Settings', 'Help']) {
    await visit(page)
    await inspect('manager-' + page)
  }
  await visit('Team')
  assert.equal(await btn('Add member').count(), 0)
  await visit('Leads')
  await p.getByRole('searchbox').fill('Alia Demo')
  await p.getByText('Alia Demo').first().click()
  await click('Edit lead', dialog)
  assert.equal(await field('Assigned to').locator('option[value=f0u4]').count(), 0)
  await select('Assigned to', 'f0u5')
  await click('Save changes', dialog)
  await click('Close dialog', dialog)
  await role('Sales Executive', 'f0', 'f0u3')
  await p.goto(new URL('/team/', url).href)
  await waitForRoute(p, 'Dashboard')
  assert.equal(await p.locator('aside .navItem').filter({ hasText: 'Team' }).count(), 0)
  console.log('Sales executive redirected away from a direct link to the team page')
  await visit('Leads')
  await p.getByRole('searchbox').fill('Alia Demo')
  await p.getByText('No matching leads').waitFor()
  await role('Sales Executive', 'f0', 'f0u5')
  await inspect('sales')
  for (const page of ['Leads', 'Follow-ups', 'Reports', 'Activity', 'Settings', 'Help']) {
    await visit(page)
    await inspect('sales-' + page)
  }
  await visit('Follow-ups')
  await p.locator('.tabs button').filter({ hasText: 'Upcoming' }).click()
  await p.getByRole('searchbox').fill('Alia Demo')
  await click('Complete')
  await select('Lead status', 'Converted')
  await click('Complete follow-up', dialog)
  await p.getByText('No follow-ups here').waitFor()
  await visit('Leads')
  await p.getByRole('searchbox').fill('Alia Demo')
  await p.getByText('Converted', { exact: true }).last().waitFor()
  await p.getByText('Alia Demo').first().click()
  await click('WhatsApp', dialog)
  await field('Message').fill('Thank you for your time')
  await click('Send demo message', dialog)
  console.log('Lead validation, scheduling, restricted reassignment, sales access and conversion passed')
  await role('Super Admin')
  for (const name of ['Dashboard', 'Firms', 'Reports', 'Activity', 'Settings', 'Help']) {
    await visit(name)
    await inspect('admin-' + name)
  }
  await visit('Firms')
  await click('Add firm')
  await field('Firm name *').fill('Sample Enterprise')
  await field('Contact name *').fill('Ritu Demo')
  await field('Account email *').fill('ritu@sample.example')
  await dialog.locator('input[type=number]').last().fill('1')
  await click('Create firm', dialog)
  await click('Close dialog', dialog)
  const newId = await p.evaluate(() => JSON.parse(localStorage.getItem('relay.crm.v1')).firms[0].id)
  await role('Firm', newId)
  await p.getByText('No recent leads').waitFor()
  await visit('Team')
  await click('Add member')
  await select('Role', 'Manager')
  assert(await btn('Add member', dialog).isDisabled())
  await select('Role', 'Sales Executive')
  await field('Full name *').fill('Test Executive')
  await field('Work email *').fill('test@sample.example')
  await click('Add member', dialog)
  await click('Add member')
  assert(await btn('Add member', dialog).isDisabled())
  await click('Close dialog', dialog)
  await role('Super Admin')
  await p.getByText('Sample Enterprise').first().click()
  await click('Suspend access', dialog)
  await click('Suspend', dialog)
  await click('Switch role')
  await click('Firm', dialog)
  await select('Firm', newId)
  assert(await btn('Switch role', dialog).isDisabled())
  await click('Close dialog', dialog)
  console.log('Firm creation, firm isolation, optional managers, seat limit and suspension passed')
  await p.getByRole('button', { name: /account menu$/ }).click()
  await click('Log out')
  await click('Log out', dialog)
  await click('Firm')
  await p.getByLabel('Firm', { exact: true }).selectOption('f0')
  await click('Sign in')
  await waitForRoute(p, 'Dashboard')
  await context.setOffline(true)
  await p.reload()
  await waitForRoute(p, 'Dashboard')
  await visit('Leads')
  await p.reload()
  await waitForRoute(p, 'Leads')
  await p.getByRole('searchbox').fill('Alia Demo')
  await p
    .locator('.leadTable tbody tr')
    .filter({ hasText: 'Alia Demo' })
    .getByText('Converted')
    .waitFor()
  console.log('Sign out, sign in, offline navigation and offline reload passed')
  assert.deepEqual(overflow, [], 'Unexpected horizontal page overflow')
  assert.deepEqual(runtimeErrors, [], 'Unexpected runtime or hydration errors')
} catch (e) {
  console.error((await p.locator('body').innerText()).slice(-750))
  await snap(p, 'failure', 1360).catch((error) => console.error('Screenshot failed', error.message))
  throw e
} finally {
  await browser.close()
}
