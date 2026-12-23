import assert from 'node:assert/strict'
import { start, url, snap, waitForRoute, loginWithOtp, attachApiMock } from './browser.mjs'

const { browser, page: p, runtimeErrors, backendState } = await start('arun@relay.in')
const overflow = []
const btn = (name, root = p) => root.getByRole('button', { name, exact: true })
const click = (name, root) => btn(name, root).first().click()
const dialog = p.getByRole('dialog')
const field = (name) => dialog.getByLabel(name, { exact: true })
const visit = async (name) => {
  await p.locator('aside .navItem').filter({ hasText: name }).first().click()
  await waitForRoute(p, name)
}

async function signOutCurrent(tab = p) {
  await tab.setViewportSize({ width: 1440, height: 930 })
  await tab.getByRole('button', { name: /account menu$/ }).click()
  await click('Log out', tab)
  await click('Log out', tab.getByRole('dialog'))
  await tab.getByRole('heading', { name: 'Sign in to Relay' }).waitFor()
}

async function inspect(prefix) {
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
  // 1. Verify Super Admin guards: no Switch role, no Help & support, /help/ redirects to Dashboard
  assert.equal(await p.getByRole('button', { name: 'Switch role' }).count(), 0)
  assert.equal(await p.locator('aside .navItem').filter({ hasText: 'Help & support' }).count(), 0)
  await p.goto(new URL('/help/', url).href)
  await waitForRoute(p, 'Dashboard')

  // 2. Super Admin responsive layout across all pages
  for (const name of ['Dashboard', 'Firms', 'Reports', 'Activity', 'Settings']) {
    await visit(name)
    await inspect('admin-' + name)
  }

  // 3. Super Admin Notifications via /api/v1/admin/notifications
  await p.getByRole('button', { name: 'Notifications' }).click()
  await dialog.getByText('Created a firm').first().waitFor()
  await click('Mark all as read', dialog)
  await dialog.waitFor({ state: 'hidden' })
  console.log('Super Admin notifications verified')

  // 4. Super Admin Firms CRUD, Seat Capacity Guard & Suspension
  await visit('Firms')
  await click('Add firm')
  await field('Firm name *').fill('Sample Enterprise')
  await field('Contact name *').fill('Ritu Sharma')
  await field('Account email *').fill('ritu@sample.in')
  await dialog.locator('input[type=number]').last().fill('1')
  await click('Create firm', dialog)
  await dialog.getByRole('heading', { name: 'Sample Enterprise' }).waitFor()
  await click('Close dialog', dialog)

  // Ctrl+K Global Search queries /api/v1/admin/firms
  await p.keyboard.press('Control+k')
  await dialog.getByRole('searchbox').fill('Nexa')
  await dialog.locator('.picker').filter({ hasText: 'Nexa Solutions' }).click()
  await dialog.getByRole('heading', { name: 'Nexa Solutions' }).waitFor()
  await click('Edit firm', dialog)
  // Seat guard: Nexa Solutions has 1 active Manager, reducing to 0 must block
  assert.equal(await dialog.locator('input[type=number]').first().getAttribute('min'), '1')
  await click('Cancel', dialog)

  // Safe Email Change with OTP verification in Settings
  await visit('Settings')
  await p.getByLabel('Email', { exact: true }).fill('arun.new@relay.in')
  await click('Save changes')
  await dialog.getByRole('heading', { name: 'Verify new email' }).waitFor()
  for (let i = 0; i < 6; i++) {
    await dialog.getByLabel(`Digit ${i + 1} of 6`).fill('654321'[i])
  }
  await click('Verify email', dialog)
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await p.getByLabel('Email', { exact: true }).inputValue(), 'arun.new@relay.in')
  console.log('Safe email change with OTP verified')

  // 5. Concurrent session conflict (409 SESSION_ALREADY_ACTIVE) & forceReplace flow from another device
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 930 } })
  await attachApiMock(ctx2, backendState)
  const tab2 = await ctx2.newPage()
  await tab2.goto(url)
  await tab2.getByRole('heading', { name: 'Sign in to Relay' }).waitFor()
  await tab2.getByLabel('Work email').fill('unknown@relay.in')
  await click('Continue with email', tab2)
  await tab2.getByText(/No Relay account/).waitFor()

  await tab2.getByLabel('Work email').fill('meera@bluepeak.in')
  await click('Continue with email', tab2)
  await tab2.getByText(/Access to this firm is suspended/).waitFor()

  await tab2.getByLabel('Work email').fill('arun.new@relay.in')
  await click('Continue with email', tab2)
  await tab2.getByRole('heading', { name: 'Check your email' }).waitFor()
  for (let i = 0; i < 6; i++) await tab2.getByLabel(`Digit ${i + 1} of 6`).fill('0')
  await click('Verify & sign in', tab2)
  await tab2.getByText(/Invalid verification code/).waitFor()

  for (let i = 0; i < 6; i++) await tab2.getByLabel(`Digit ${i + 1} of 6`).fill('654321'[i])
  await click('Verify & sign in', tab2)
  await tab2.getByText(/Already logged in/).waitFor()
  await click('Replace other session & sign in', tab2)
  await waitForRoute(tab2, 'Dashboard')
  await signOutCurrent(tab2)
  await ctx2.close()
  console.log('OTP validation, suspended firm block, and concurrent session replacement verified')

  // 6. Super Admin creates Yara Hyper Market (3 Managers, 3 Sales Executives), then Firm -> Manager -> Sales Executive full flow
  await p.reload()
  await p.getByRole('heading', { name: 'Sign in to Relay' }).waitFor()
  await loginWithOtp(p, 'arun.new@relay.in')
  await visit('Firms')
  await click('Add firm')
  await field('Firm name *').fill('Yara Hyper Market')
  await field('Contact name *').fill('Yara Owner')
  await field('Account email *').fill('sinukallayi149@gmail.com')
  await dialog.locator('input[type=number]').first().fill('3')
  await dialog.locator('input[type=number]').last().fill('3')
  await click('Create firm', dialog)
  await dialog.getByRole('heading', { name: 'Yara Hyper Market' }).waitFor()
  await dialog.getByText('₹21,000').waitFor()
  await click('Close dialog', dialog)
  await signOutCurrent(p)

  // Firm Admin logs in with sinukallayi149@gmail.com -> creates Branches -> adds Manager & Sales Executive under Branch -> creates Lead + Follow-up
  await loginWithOtp(p, 'sinukallayi149@gmail.com')
  await visit('Branches')
  await click('Add branch')
  await field('Branch name *').fill('Calicut Branch')
  await field('City / Location *').fill('Kozhikode')
  await field('Branch phone').fill('+91 98765 00001')
  await click('Create branch', dialog)
  await dialog.getByRole('heading', { name: 'Calicut Branch' }).waitFor()
  await click('Close dialog', dialog)

  await click('Add branch')
  await field('Branch name *').fill('Kochi Branch')
  await field('City / Location *').fill('Ernakulam')
  await click('Create branch', dialog)
  await dialog.getByRole('heading', { name: 'Kochi Branch' }).waitFor()
  await click('Close dialog', dialog)
  await inspect('firm-Branches')

  await visit('Team')
  await p.getByText('0 / 3').first().waitFor()
  await click('Add member')
  await dialog.getByLabel('Role', { exact: true }).selectOption('Manager')
  await field('Full name *').fill('Nadia Manager')
  await field('Work email *').fill('nadia@yara.in')
  await dialog
    .getByLabel('Branch', { exact: true })
    .selectOption({ label: 'Calicut Branch · Kozhikode' })
  await click('Add member', dialog)
  await p.locator('.teamTable').getByText('Nadia Manager').waitFor()
  await p
    .locator('.teamTable')
    .getByText(/Calicut Branch/)
    .waitFor()
  await p.getByText('1 / 3').first().waitFor()

  await click('Add member')
  await dialog.getByLabel('Role', { exact: true }).selectOption('Sales Executive')
  await field('Full name *').fill('Zaid Executive')
  await field('Work email *').fill('zaid@yara.in')
  await dialog.getByLabel('Reports to', { exact: true }).selectOption({ label: 'Nadia Manager' })
  await click('Add member', dialog)
  await p.locator('.teamTable').getByText('Zaid Executive').waitFor()

  await visit('Leads')
  await click('Add lead')
  assert.equal(await dialog.getByLabel('Assigned to', { exact: true }).count(), 0)
  await field('Full name *').fill('Alia Customer')
  await field('Phone number *').fill('9876543210')
  await dialog
    .getByLabel('Branch', { exact: true })
    .selectOption({ label: 'Calicut Branch · Kozhikode' })
  await field('Schedule a follow-up').check()
  await click('Add lead', dialog)
  await p.getByText('Alia Customer').first().waitFor()

  // Firm Admin reassigns lead to Nadia Manager via Edit lead
  await p.getByText('Alia Customer').first().click()
  await click('Edit lead', dialog)
  await dialog
    .getByLabel('Assigned to', { exact: true })
    .selectOption({ label: 'Nadia Manager · Manager' })
  await click('Save changes', dialog)
  await click('Close dialog', dialog)

  // Verify branch-wise filter on Leads, Dashboard & Reports
  await p.getByLabel('Branch', { exact: true }).selectOption({ label: 'Kochi Branch' })
  await p.getByText('No matching leads').waitFor()
  await p.getByLabel('Branch', { exact: true }).selectOption({ label: 'Calicut Branch' })
  await p.getByText('Alia Customer').first().waitFor()
  await visit('Dashboard')
  await inspect('firm-Dashboard')
  await visit('Reports')
  await p.getByText('Performance by branch').waitFor()
  await signOutCurrent(p)

  // Manager logs in -> sees team (read-only) -> reassigns lead to direct report Zaid Executive
  await loginWithOtp(p, 'nadia@yara.in')
  await visit('Team')
  assert.equal(await btn('Add member').count(), 0)
  await p.getByText('Zaid Executive').waitFor()
  await visit('Leads')
  await p.getByText('Alia Customer').first().click()
  await click('Edit lead', dialog)
  await dialog
    .getByLabel('Assigned to', { exact: true })
    .selectOption({ label: 'Zaid Executive · Sales Executive' })
  await click('Save changes', dialog)
  await click('Close dialog', dialog)
  await signOutCurrent(p)

  // Sales Executive logs in -> restricted from /team/ -> completes follow-up & converts lead
  await loginWithOtp(p, 'zaid@yara.in')
  await p.goto(new URL('/team/', url).href)
  await waitForRoute(p, 'Dashboard')
  assert.equal(await p.locator('aside .navItem').filter({ hasText: 'Team' }).count(), 0)
  await visit('Follow-ups')
  await p.locator('.tabs button').filter({ hasText: 'Upcoming' }).click()
  assert.equal(
    await p.getByRole('link', { name: 'Phone call Alia Customer' }).getAttribute('href'),
    'tel:9876543210',
  )
  assert.equal(
    await p.getByRole('link', { name: 'WhatsApp Alia Customer' }).getAttribute('href'),
    'https://wa.me/919876543210',
  )
  assert.equal(
    await p.getByRole('link', { name: 'Meet Alia Customer' }).getAttribute('href'),
    'https://meet.google.com/new',
  )
  assert.equal(await p.getByRole('button', { name: 'Email Alia Customer' }).count(), 1)
  await click('Complete')
  await dialog.getByLabel('Lead status', { exact: true }).selectOption('Converted')
  await click('Complete follow-up', dialog)
  await p.getByText('No follow-ups here').waitFor()
  await visit('Leads')
  await p.getByText('Converted', { exact: true }).last().waitFor()
  console.log('Full Yara Hyper Market Firm -> Manager -> Sales Executive production flow verified')

  // 7. Super Admin Firm Suspension immediately revokes firm session
  await signOutCurrent(p)
  await loginWithOtp(p, 'arun.new@relay.in')
  await visit('Firms')
  await p.getByText('Yara Hyper Market').first().click()
  await click('Suspend access', dialog)
  await click('Suspend', dialog)
  await visit('Activity')
  await p.locator('.timeline').getByText('Suspended a firm').first().waitFor()
  await signOutCurrent(p)
  await p.getByLabel('Work email').fill('sinukallayi149@gmail.com')
  await click('Continue with email')
  await p.getByText(/Access to this firm is suspended/).waitFor()
  console.log('Firm suspension and platform activity log verified')

  assert.deepEqual(overflow, [], 'Unexpected horizontal page overflow')
  assert.deepEqual(runtimeErrors, [], 'Unexpected runtime or hydration errors')
} catch (e) {
  console.error((await p.locator('body').innerText()).slice(-750))
  await snap(p, 'failure', 1360).catch((error) => console.error('Screenshot failed', error.message))
  throw e
} finally {
  await browser.close()
}
