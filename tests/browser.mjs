import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

export const url = process.env.RELAY_URL || 'http://127.0.0.1:4180/'

const ALLOWED_PAGES = {
  'Super Admin': ['Dashboard', 'Firms', 'Reports', 'Activity', 'Settings'],
  Firm: [
    'Dashboard',
    'Leads',
    'Follow-ups',
    'Team',
    'Branches',
    'Reports',
    'Activity',
    'Settings',
    'Help & support',
  ],
  Manager: [
    'Dashboard',
    'Leads',
    'Follow-ups',
    'Team',
    'Reports',
    'Activity',
    'Settings',
    'Help & support',
  ],
  'Sales Executive': [
    'Dashboard',
    'Leads',
    'Follow-ups',
    'Reports',
    'Activity',
    'Settings',
    'Help & support',
  ],
}

export function createTestBackendState() {
  const firms = [
    {
      id: 'firm-1',
      name: 'Nexa Solutions',
      active: true,
      managerSeats: 2,
      salesSeats: 5,
      createdAt: '2026-08-15T10:00:00Z',
    },
    {
      id: 'firm-2',
      name: 'Bluepeak Media',
      active: false,
      managerSeats: 1,
      salesSeats: 4,
      createdAt: '2026-09-02T10:00:00Z',
    },
  ]
  const users = [
    {
      id: 'sa-1',
      firmId: null,
      role: 'Super Admin',
      name: 'Arun Kumar',
      email: 'arun@relay.in',
      managerId: null,
      active: true,
      remindersEnabled: true,
      notificationsSeenAt: 0,
    },
    {
      id: 'u-firm-1',
      firmId: 'firm-1',
      role: 'Firm',
      name: 'Aarav Mehta',
      email: 'aarav@nexa.in',
      managerId: null,
      active: true,
      remindersEnabled: true,
      notificationsSeenAt: 0,
    },
    {
      id: 'u-mgr-1',
      firmId: 'firm-1',
      role: 'Manager',
      name: 'Priya Nair',
      email: 'priya@nexa.in',
      managerId: null,
      active: true,
      remindersEnabled: true,
      notificationsSeenAt: 0,
    },
    {
      id: 'u-rep-1',
      firmId: 'firm-1',
      role: 'Sales Executive',
      name: 'Rohan Sharma',
      email: 'rohan@nexa.in',
      managerId: 'u-mgr-1',
      active: true,
      remindersEnabled: true,
      notificationsSeenAt: 0,
    },
    {
      id: 'u-firm-2',
      firmId: 'firm-2',
      role: 'Firm',
      name: 'Meera Joshi',
      email: 'meera@bluepeak.in',
      managerId: null,
      active: true,
      remindersEnabled: true,
      notificationsSeenAt: 0,
    },
  ]
  const events = [
    {
      id: 'ev-1',
      firmId: null,
      actor: { id: 'sa-1', name: 'Arun Kumar' },
      action: 'Created a firm',
      note: 'Nexa Solutions',
      createdAt: new Date(Date.now() - 3600000).toISOString(),
    },
  ]
  return {
    firms,
    branches: [],
    users,
    leads: [],
    events,
    otps: new Map(),
    emailChanges: new Map(),
    sessions: new Map(), // token -> userId
    activeUserSession: new Map(), // userId -> token
    seq: 10,
  }
}

export async function attachApiMock(context, state = createTestBackendState()) {
  const serializeFirm = (f) => {
    const managersUsed = state.users.filter(
      (u) => u.firmId === f.id && u.role === 'Manager' && u.active,
    ).length
    const salesUsed = state.users.filter(
      (u) => u.firmId === f.id && u.role === 'Sales Executive' && u.active,
    ).length
    const owner = state.users.find((u) => u.firmId === f.id && u.role === 'Firm')
    return {
      id: f.id,
      name: f.name,
      active: f.active,
      createdAt: f.createdAt,
      managerSeats: f.managerSeats,
      salesSeats: f.salesSeats,
      managers: { used: managersUsed, purchased: f.managerSeats, disabled: f.managerSeats === 0 },
      salesExecutives: { used: salesUsed, purchased: f.salesSeats },
      monthlyPlanInr: f.managerSeats * 5000 + f.salesSeats * 2000,
      owner: owner ? { id: owner.id, name: owner.name, email: owner.email } : undefined,
    }
  }

  await context.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const u = new URL(req.url())
    const path = u.pathname.replace(/^.*\/api\/v1/, '')
    const method = req.method()
    const body = req.postDataJSON?.() || {}

    const respond = (status, data, extraHeaders = {}) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: extraHeaders,
        body: JSON.stringify(data),
      })

    const err = (status, code, message) => respond(status, { error: { code, message } })

    const cookies = (req.headers().cookie || '')
      .split(';')
      .map((c) => c.trim().split('='))
      .reduce((acc, [k, v]) => (k ? { ...acc, [k]: v } : acc), {})
    const authHeader = req.headers().authorization || ''
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
    const token = bearer || cookies.relay_access_token || ''

    const currentUser = () => {
      if (!token || !state.sessions.has(token)) return null
      const uid = state.sessions.get(token)
      if (state.activeUserSession.get(uid) !== token) return null
      return state.users.find((x) => x.id === uid) || null
    }

    // AUTH ROUTES
    if (path === '/auth/otp/request' && method === 'POST') {
      const email = String(body.email || '')
        .trim()
        .toLowerCase()
      if (!/^\S+@\S+\.\S+$/.test(email)) return err(400, 'INVALID_EMAIL', 'Enter a valid email address.')
      const account = state.users.find((x) => x.email.toLowerCase() === email)
      if (!account)
        return err(404, 'ACCOUNT_NOT_FOUND', 'No Relay account was found for this email address.')
      const firm = account.firmId ? state.firms.find((f) => f.id === account.firmId) : null
      if (account.role !== 'Super Admin' && !firm?.active)
        return err(403, 'FIRM_SUSPENDED', 'Access to this firm is suspended.')
      if (!account.active) return err(403, 'ACCOUNT_INACTIVE', 'This account is inactive.')
      state.otps.set(email, { code: '654321', attempts: 0 })
      return respond(200, { email, resendCooldownSeconds: 30, expiresInSeconds: 300 })
    }

    if (path === '/auth/otp/resend' && method === 'POST') {
      const email = String(body.email || '')
        .trim()
        .toLowerCase()
      state.otps.set(email, { code: '654321', attempts: 0 })
      return respond(200, { email, resendCooldownSeconds: 30, expiresInSeconds: 300 })
    }

    if (path === '/auth/otp/verify' && method === 'POST') {
      const email = String(body.email || '')
        .trim()
        .toLowerCase()
      const otp = String(body.otp || '')
      const challenge = state.otps.get(email)
      if (!challenge || challenge.code !== otp) {
        if (challenge) {
          challenge.attempts++
          if (challenge.attempts > 5) {
            state.otps.delete(email)
            return err(429, 'OTP_MAX_ATTEMPTS', 'Too many attempts. Request a new code.')
          }
        }
        return err(401, 'INVALID_OTP', 'Invalid verification code. Check the code and try again.')
      }
      const account = state.users.find((x) => x.email.toLowerCase() === email)
      if (!account) return err(404, 'ACCOUNT_NOT_FOUND', 'Account not found.')
      const firm = account.firmId ? state.firms.find((f) => f.id === account.firmId) : null
      if (account.role !== 'Super Admin' && !firm?.active)
        return err(403, 'FIRM_SUSPENDED', 'Access to this firm is suspended.')
      if (!account.active) return err(403, 'ACCOUNT_INACTIVE', 'This account is inactive.')

      const existingToken = state.activeUserSession.get(account.id)
      if (existingToken && !body.forceReplace) {
        return err(
          409,
          'SESSION_ALREADY_ACTIVE',
          'Already logged in on another session. Replace it to sign in here.',
        )
      }
      if (existingToken) state.sessions.delete(existingToken)

      state.otps.delete(email)
      const newToken = 'tok-' + ++state.seq
      state.sessions.set(newToken, account.id)
      state.activeUserSession.set(account.id, newToken)

      return respond(
        200,
        {
          user: account,
          firm: firm ? serializeFirm(firm) : null,
          role: account.role,
          permissions: ['account:profile:update'],
          allowedPages: ALLOWED_PAGES[account.role],
          accessToken: newToken,
          refreshToken: 'ref-' + newToken,
          expiresIn: 900,
        },
        {
          'Set-Cookie': `relay_access_token=${newToken}; Path=/; HttpOnly; SameSite=Lax`,
        },
      )
    }

    if (path === '/auth/refresh' && method === 'POST') {
      const user = currentUser()
      if (!user) return err(401, 'UNAUTHORIZED', 'Session expired.')
      return respond(200, { accessToken: token })
    }

    if (path === '/auth/logout' && method === 'POST') {
      const user = currentUser()
      if (user) state.activeUserSession.delete(user.id)
      if (token) state.sessions.delete(token)
      return respond(
        200,
        { ok: true },
        { 'Set-Cookie': 'relay_access_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax' },
      )
    }

    if (path === '/auth/me' && method === 'GET') {
      const user = currentUser()
      if (!user) return err(401, 'UNAUTHORIZED', 'Authentication required.')
      const firm = user.firmId ? state.firms.find((f) => f.id === user.firmId) : null
      if (user.role !== 'Super Admin' && !firm?.active)
        return err(403, 'FIRM_SUSPENDED', 'Access to this firm is suspended.')
      if (!user.active) return err(403, 'ACCOUNT_INACTIVE', 'This account is inactive.')
      return respond(200, {
        user,
        firm: firm ? serializeFirm(firm) : null,
        role: user.role,
        permissions: ['account:profile:update'],
        allowedPages: ALLOWED_PAGES[user.role],
      })
    }

    // AUTHENTICATED ROUTES BELOW
    const user = currentUser()
    if (!user) return err(401, 'UNAUTHORIZED', 'Authentication required.')
    const userFirm = user.firmId ? state.firms.find((f) => f.id === user.firmId) : null
    if (user.role !== 'Super Admin' && !userFirm?.active)
      return err(403, 'FIRM_SUSPENDED', 'Access to this firm is suspended.')
    if (!user.active) return err(403, 'ACCOUNT_INACTIVE', 'This account is inactive.')

    // PROFILE ROUTES
    if (path === '/users/me' && method === 'PATCH') {
      const nextName = String(body.name || user.name).trim()
      if (typeof body.remindersEnabled === 'boolean') user.remindersEnabled = body.remindersEnabled
      user.name = nextName
      if (body.email && body.email.toLowerCase() !== user.email.toLowerCase()) {
        const pendingEmail = body.email.toLowerCase().trim()
        if (state.users.some((x) => x.id !== user.id && x.email.toLowerCase() === pendingEmail)) {
          return err(409, 'EMAIL_TAKEN', 'That email is already in use.')
        }
        state.emailChanges.set(user.id, { email: pendingEmail, otp: '654321' })
        return respond(200, { user, emailChangePending: true, pendingEmail })
      }
      if (user.role === 'Super Admin') {
        state.events.unshift({
          id: 'ev-' + ++state.seq,
          firmId: null,
          actor: { id: user.id, name: user.name },
          action: 'Updated profile',
          note: user.name,
          createdAt: new Date().toISOString(),
        })
      }
      return respond(200, { user, emailChangePending: false })
    }

    if (path === '/users/me/verify-email-change' && method === 'POST') {
      const pending = state.emailChanges.get(user.id)
      if (!pending || pending.email !== body.email || pending.otp !== body.otp) {
        return err(400, 'INVALID_OTP', 'Invalid verification code.')
      }
      user.email = pending.email
      state.emailChanges.delete(user.id)
      return respond(200, { user })
    }

    // TENANT TEAM ROUTES
    if (path.startsWith('/crm/team')) {
      if (user.role === 'Super Admin' || user.role === 'Sales Executive')
        return err(403, 'FORBIDDEN', 'Insufficient permissions.')
      const firm = userFirm
      if (path === '/crm/team' && method === 'GET') {
        const members = state.users.filter(
          (x) =>
            x.firmId === firm.id &&
            (user.role === 'Firm' || x.id === user.id || x.managerId === user.id),
        )
        return respond(200, { members, firm: serializeFirm(firm) })
      }
      if (user.role !== 'Firm') return err(403, 'FORBIDDEN', 'Only Firm Admins can manage seats.')
      if (path === '/crm/team' && method === 'POST') {
        const role = body.role
        if (role === 'Manager' && firm.managerSeats === 0)
          return err(422, 'MANAGER_LAYER_DISABLED', 'Manager layer is disabled for your plan.')
        const activeCount = state.users.filter(
          (x) => x.firmId === firm.id && x.role === role && x.active,
        ).length
        const limit = role === 'Manager' ? firm.managerSeats : firm.salesSeats
        if (activeCount >= limit)
          return err(422, 'SEAT_LIMIT_REACHED', 'All purchased seats for this role are in use.')
        if (state.users.some((x) => x.email.toLowerCase() === body.email.toLowerCase()))
          return err(409, 'EMAIL_TAKEN', 'This email is already in use.')
        const created = {
          id: 'u-' + ++state.seq,
          firmId: firm.id,
          role,
          name: body.name,
          email: body.email.toLowerCase(),
          managerId: body.managerId || null,
          branchId: body.branchId || null,
          active: true,
          remindersEnabled: true,
          notificationsSeenAt: 0,
        }
        state.users.push(created)
        return respond(201, { member: created })
      }
      const memberMatch = path.match(/^\/crm\/team\/([^/]+)$/)
      if (memberMatch && method === 'PATCH') {
        const member = state.users.find((x) => x.id === memberMatch[1] && x.firmId === firm.id)
        if (!member) return err(404, 'NOT_FOUND', 'Member not found.')
        if (
          body.email &&
          state.users.some(
            (x) => x.id !== member.id && x.email.toLowerCase() === body.email.toLowerCase(),
          )
        ) {
          return err(409, 'EMAIL_TAKEN', 'This email is already in use.')
        }
        member.name = String(body.name || member.name).trim()
        member.email = String(body.email || member.email)
          .trim()
          .toLowerCase()
        if (member.role === 'Sales Executive') member.managerId = body.managerId || null
        if ('branchId' in body) member.branchId = body.branchId || null
        return respond(200, { member })
      }
      const accessMatch = path.match(/^\/crm\/team\/([^/]+)\/access$/)
      if (accessMatch && method === 'PATCH') {
        const member = state.users.find((x) => x.id === accessMatch[1] && x.firmId === firm.id)
        if (!member) return err(404, 'NOT_FOUND', 'Member not found.')
        if (body.active && !member.active) {
          const activeCount = state.users.filter(
            (x) => x.firmId === firm.id && x.role === member.role && x.active,
          ).length
          const limit = member.role === 'Manager' ? firm.managerSeats : firm.salesSeats
          if (activeCount >= limit)
            return err(422, 'SEAT_LIMIT_REACHED', 'All purchased seats for this role are in use.')
        }
        member.active = Boolean(body.active)
        if (!member.active) {
          state.activeUserSession.delete(member.id)
          const firmOwner = state.users.find((x) => x.firmId === firm.id && x.role === 'Firm')
          for (const l of state.leads) {
            if (l.firmId === firm.id && l.ownerId === member.id && firmOwner) l.ownerId = firmOwner.id
          }
          if (member.role === 'Manager') {
            for (const uRow of state.users) {
              if (uRow.firmId === firm.id && uRow.managerId === member.id) uRow.managerId = null
            }
          }
        }
        return respond(200, { member })
      }
    }

    // TENANT CRM BRANCHES
    if (path.startsWith('/crm/branches')) {
      if (user.role === 'Super Admin') return err(403, 'FORBIDDEN', 'Tenant CRM access only.')
      if (path === '/crm/branches' && method === 'GET') {
        const items = state.branches.filter((b) => b.firmId === user.firmId)
        return respond(200, { items })
      }
      if (user.role !== 'Firm') return err(403, 'FORBIDDEN', 'Only Firm Admins can manage branches.')
      if (path === '/crm/branches' && method === 'POST') {
        if (
          state.branches.some(
            (b) => b.firmId === user.firmId && b.name.toLowerCase() === body.name.trim().toLowerCase(),
          )
        ) {
          return err(409, 'BRANCH_NAME_TAKEN', 'A branch with this name already exists.')
        }
        const branch = {
          id: 'br-' + ++state.seq,
          firmId: user.firmId,
          name: body.name.trim(),
          city: (body.city || '').trim(),
          phone: (body.phone || '').trim(),
          address: (body.address || '').trim(),
          active: true,
          createdAt: new Date().toISOString(),
        }
        state.branches.unshift(branch)
        return respond(201, { branch })
      }
      const brAccessMatch = path.match(/^\/crm\/branches\/([^/]+)\/access$/)
      if (brAccessMatch && method === 'PATCH') {
        const branch = state.branches.find((b) => b.id === brAccessMatch[1] && b.firmId === user.firmId)
        if (!branch) return err(404, 'NOT_FOUND', 'Branch not found.')
        branch.active = Boolean(body.active)
        return respond(200, { branch })
      }
      const brMatch = path.match(/^\/crm\/branches\/([^/]+)$/)
      if (brMatch && method === 'PATCH') {
        const branch = state.branches.find((b) => b.id === brMatch[1] && b.firmId === user.firmId)
        if (!branch) return err(404, 'NOT_FOUND', 'Branch not found.')
        branch.name = body.name.trim()
        branch.city = (body.city || '').trim()
        branch.phone = (body.phone || '').trim()
        branch.address = (body.address || '').trim()
        return respond(200, { branch })
      }
    }

    // TENANT CRM LEADS, ACTIVITY & NOTIFICATIONS
    if (
      path.startsWith('/crm/leads') ||
      path === '/crm/activity' ||
      path.startsWith('/crm/notifications')
    ) {
      if (user.role === 'Super Admin') return err(403, 'FORBIDDEN', 'Tenant CRM access only.')
      const allowedOwnerIds = () => {
        if (user.role === 'Firm') {
          return new Set(state.users.filter((x) => x.firmId === user.firmId).map((x) => x.id))
        }
        if (user.role === 'Manager') {
          return new Set(
            state.users
              .filter((x) => x.firmId === user.firmId && (x.id === user.id || x.managerId === user.id))
              .map((x) => x.id),
          )
        }
        return new Set([user.id])
      }

      if (path === '/crm/leads' && method === 'GET') {
        const owners = allowedOwnerIds()
        const items = state.leads.filter((l) => l.firmId === user.firmId && owners.has(l.ownerId))
        return respond(200, { items })
      }

      if (path === '/crm/leads' && method === 'POST') {
        const owners = allowedOwnerIds()
        const ownerId = body.ownerId && owners.has(body.ownerId) ? body.ownerId : user.id
        const digits = String(body.phone || '')
          .replace(/\D/g, '')
          .slice(-10)
        if (
          state.leads.some(
            (l) => l.firmId === user.firmId && l.phone.replace(/\D/g, '').slice(-10) === digits,
          )
        ) {
          return err(409, 'DUPLICATE_LEAD_PHONE', 'A lead with this phone number already exists.')
        }
        const closed = body.stage === 'Converted' || body.stage === 'Lost'
        const created = {
          id: 'lead-' + ++state.seq,
          firmId: user.firmId,
          branchId: body.branchId || null,
          name: body.name,
          company: body.company || '',
          phone: body.phone,
          email: body.email || '',
          source: body.source || 'Website',
          stage: body.stage || 'New',
          ownerId,
          notes: body.notes || '',
          created: new Date().toISOString().slice(0, 10),
          due: closed ? '' : body.due || '',
          time: body.time || '10:00',
          channel: body.channel || 'Phone call',
          reminder: body.reminder ?? 15,
        }
        state.leads.unshift(created)
        state.events.unshift({
          id: 'ev-' + ++state.seq,
          firmId: user.firmId,
          leadId: created.id,
          actor: { id: user.id, name: user.name },
          action: 'Added a lead',
          note: created.name,
          createdAt: new Date().toISOString(),
        })
        return respond(201, { lead: created })
      }

      const leadActMatch = path.match(/^\/crm\/leads\/([^/]+)\/activity$/)
      if (leadActMatch && method === 'POST') {
        const owners = allowedOwnerIds()
        const lead = state.leads.find(
          (l) => l.id === leadActMatch[1] && l.firmId === user.firmId && owners.has(l.ownerId),
        )
        if (!lead) return err(404, 'NOT_FOUND', 'Lead not found.')
        lead.stage = body.stage || lead.stage
        const closed = lead.stage === 'Converted' || lead.stage === 'Lost'
        if (body.nextFollowUp && !closed) {
          lead.due = body.nextFollowUp.due
          lead.time = body.nextFollowUp.time
          lead.channel = body.nextFollowUp.channel
          lead.reminder = body.nextFollowUp.reminder
        } else if (body.completeFollowUp || closed) {
          lead.due = ''
        }
        const action = body.completeFollowUp
          ? 'Completed a follow-up'
          : body.channel === 'WhatsApp'
            ? 'Sent a WhatsApp message'
            : 'Logged activity'
        const event = {
          id: 'ev-' + ++state.seq,
          firmId: user.firmId,
          leadId: lead.id,
          actor: { id: user.id, name: user.name },
          action,
          note: lead.name + ' · ' + (body.note || lead.stage),
          createdAt: new Date().toISOString(),
        }
        state.events.unshift(event)
        return respond(200, { lead, event })
      }

      const leadMatch = path.match(/^\/crm\/leads\/([^/]+)$/)
      if (leadMatch && method === 'PATCH') {
        const owners = allowedOwnerIds()
        const lead = state.leads.find(
          (l) => l.id === leadMatch[1] && l.firmId === user.firmId && owners.has(l.ownerId),
        )
        if (!lead) return err(404, 'NOT_FOUND', 'Lead not found.')
        if (body.ownerId && !owners.has(body.ownerId))
          return err(403, 'FORBIDDEN', 'Cannot assign lead outside your team.')
        Object.assign(lead, {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.company !== undefined ? { company: body.company } : {}),
          ...(body.phone !== undefined ? { phone: body.phone } : {}),
          ...(body.email !== undefined ? { email: body.email } : {}),
          ...(body.source !== undefined ? { source: body.source } : {}),
          ...(body.stage !== undefined ? { stage: body.stage } : {}),
          ...(body.ownerId !== undefined ? { ownerId: body.ownerId } : {}),
          ...(body.branchId !== undefined ? { branchId: body.branchId || null } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
          ...(body.due !== undefined ? { due: body.due || '' } : {}),
          ...(body.time !== undefined ? { time: body.time } : {}),
          ...(body.channel !== undefined ? { channel: body.channel } : {}),
          ...(body.reminder !== undefined ? { reminder: body.reminder } : {}),
        })
        if (lead.stage === 'Converted' || lead.stage === 'Lost') lead.due = ''
        state.events.unshift({
          id: 'ev-' + ++state.seq,
          firmId: user.firmId,
          leadId: lead.id,
          actor: { id: user.id, name: user.name },
          action: 'Updated a lead',
          note: lead.name,
          createdAt: new Date().toISOString(),
        })
        return respond(200, { lead })
      }

      if (path === '/crm/activity' && method === 'GET') {
        const owners = allowedOwnerIds()
        const leadIds = new Set(
          state.leads.filter((l) => l.firmId === user.firmId && owners.has(l.ownerId)).map((l) => l.id),
        )
        const items = state.events.filter(
          (e) => e.firmId === user.firmId && (e.leadId ? leadIds.has(e.leadId) : owners.has(e.actor.id)),
        )
        return respond(200, { items })
      }

      if (path === '/crm/notifications' && method === 'GET') {
        const owners = allowedOwnerIds()
        const recent = state.events
          .filter((e) => e.firmId === user.firmId && e.actor.id !== user.id && owners.has(e.actor.id))
          .slice(0, 5)
        const latest = recent[0] ? new Date(recent[0].createdAt).getTime() : 0
        return respond(200, {
          unread: latest > (user.notificationsSeenAt || 0),
          recentEvents: recent,
        })
      }

      if (path === '/crm/notifications/read' && method === 'POST') {
        user.notificationsSeenAt = Date.now()
        return respond(200, { ok: true })
      }
    }

    // SUPER ADMIN ROUTES
    if (path.startsWith('/admin/')) {
      if (user.role !== 'Super Admin') return err(403, 'FORBIDDEN', 'Super Admin access required.')

      const filterFirms = () => {
        const q = (u.searchParams.get('query') || '').toLowerCase()
        const st = u.searchParams.get('status') || ''
        return state.firms.filter(
          (f) => (!st || f.active === (st === 'Active')) && (!q || f.name.toLowerCase().includes(q)),
        )
      }

      const calcMetrics = (list) => {
        const active = list.filter((f) => f.active)
        return {
          totalFirms: list.length,
          activeFirms: active.length,
          purchasedSeats: active.reduce((s, f) => s + f.managerSeats + f.salesSeats, 0),
          monthlyRevenueInr: active.reduce((s, f) => s + f.managerSeats * 5000 + f.salesSeats * 2000, 0),
        }
      }

      if (path === '/admin/overview' && method === 'GET') {
        return respond(200, {
          metrics: calcMetrics(state.firms),
          recentFirms: state.firms.slice(0, 6).map(serializeFirm),
        })
      }

      if (path === '/admin/firms/export.csv' && method === 'GET') {
        const list = filterFirms()
        const csv = [
          'Firm,Status,Manager seats,Executive seats,Monthly plan (INR)',
          ...list.map(
            (f) =>
              `"${f.name}","${f.active ? 'Active' : 'Suspended'}","${f.managerSeats}","${f.salesSeats}","${f.managerSeats * 5000 + f.salesSeats * 2000}"`,
          ),
        ].join('\r\n')
        return route.fulfill({
          status: 200,
          contentType: 'text/csv;charset=utf-8',
          headers: { 'Content-Disposition': 'attachment; filename="relay-subscriptions.csv"' },
          body: '\ufeff' + csv,
        })
      }

      if (path === '/admin/firms' && method === 'GET') {
        const list = filterFirms().map(serializeFirm)
        const page = Number(u.searchParams.get('page') || 1)
        const limit = Number(u.searchParams.get('limit') || 20)
        return respond(200, {
          items: list.slice((page - 1) * limit, page * limit),
          total: list.length,
          page,
          pageSize: limit,
        })
      }

      if (path === '/admin/firms' && method === 'POST') {
        if (state.firms.some((f) => f.name.toLowerCase() === body.name.trim().toLowerCase()))
          return err(409, 'FIRM_NAME_TAKEN', 'That firm name is already in use.')
        if (state.users.some((x) => x.email.toLowerCase() === body.accountEmail.trim().toLowerCase()))
          return err(409, 'EMAIL_TAKEN', 'That email is already in use.')
        const firm = {
          id: 'firm-' + ++state.seq,
          name: body.name.trim(),
          active: true,
          managerSeats: Number(body.managerSeats),
          salesSeats: Number(body.salesSeats),
          createdAt: new Date().toISOString(),
        }
        state.firms.unshift(firm)
        state.users.push({
          id: 'u-' + ++state.seq,
          firmId: firm.id,
          role: 'Firm',
          name: body.contactName.trim(),
          email: body.accountEmail.trim().toLowerCase(),
          managerId: null,
          active: true,
          remindersEnabled: true,
          notificationsSeenAt: 0,
        })
        state.events.unshift({
          id: 'ev-' + ++state.seq,
          firmId: null,
          actor: { id: user.id, name: user.name },
          action: 'Created a firm',
          note: firm.name,
          createdAt: new Date().toISOString(),
        })
        return respond(201, { firm: serializeFirm(firm) })
      }

      const firmAccessMatch = path.match(/^\/admin\/firms\/([^/]+)\/access$/)
      if (firmAccessMatch && method === 'PATCH') {
        const firm = state.firms.find((f) => f.id === firmAccessMatch[1])
        if (!firm) return err(404, 'NOT_FOUND', 'Firm not found.')
        firm.active = Boolean(body.active)
        if (!firm.active) {
          for (const uRow of state.users.filter((x) => x.firmId === firm.id)) {
            const tok = state.activeUserSession.get(uRow.id)
            if (tok) state.sessions.delete(tok)
            state.activeUserSession.delete(uRow.id)
          }
        }
        state.events.unshift({
          id: 'ev-' + ++state.seq,
          firmId: null,
          actor: { id: user.id, name: user.name },
          action: firm.active ? 'Restored a firm' : 'Suspended a firm',
          note: firm.name,
          createdAt: new Date().toISOString(),
        })
        return respond(200, { firm: serializeFirm(firm) })
      }

      const firmMatch = path.match(/^\/admin\/firms\/([^/]+)$/)
      if (firmMatch && method === 'GET') {
        const firm = state.firms.find((f) => f.id === firmMatch[1])
        if (!firm) return err(404, 'NOT_FOUND', 'Firm not found.')
        return respond(200, serializeFirm(firm))
      }

      if (firmMatch && method === 'PATCH') {
        const firm = state.firms.find((f) => f.id === firmMatch[1])
        if (!firm) return err(404, 'NOT_FOUND', 'Firm not found.')
        const mgrUsed = state.users.filter(
          (x) => x.firmId === firm.id && x.role === 'Manager' && x.active,
        ).length
        const salesUsed = state.users.filter(
          (x) => x.firmId === firm.id && x.role === 'Sales Executive' && x.active,
        ).length
        if (Number(body.managerSeats) < mgrUsed || Number(body.salesSeats) < Math.max(1, salesUsed)) {
          return err(
            422,
            'CAPACITY_BELOW_ACTIVE_USERS',
            'Capacity cannot be lower than the number of active users.',
          )
        }
        firm.name = body.name.trim()
        firm.managerSeats = Number(body.managerSeats)
        firm.salesSeats = Number(body.salesSeats)
        const owner = state.users.find((x) => x.firmId === firm.id && x.role === 'Firm')
        if (owner) {
          owner.name = body.contactName.trim()
          owner.email = body.accountEmail.trim().toLowerCase()
        }
        state.events.unshift({
          id: 'ev-' + ++state.seq,
          firmId: null,
          actor: { id: user.id, name: user.name },
          action: 'Updated a firm',
          note: firm.name,
          createdAt: new Date().toISOString(),
        })
        return respond(200, { firm: serializeFirm(firm) })
      }

      if (path === '/admin/reports/subscriptions' && method === 'GET') {
        const list = filterFirms()
        const metrics = calcMetrics(list)
        const active = list.filter((f) => f.active)
        const mgrCount = active.reduce((s, f) => s + f.managerSeats, 0)
        const salesCount = active.reduce((s, f) => s + f.salesSeats, 0)
        const rev = metrics.monthlyRevenueInr || 1
        return respond(200, {
          metrics,
          breakdown: [
            {
              label: 'Managers',
              seatCount: mgrCount,
              unitPriceInr: 5000,
              subtotalInr: mgrCount * 5000,
              sharePercent: (100 * mgrCount * 5000) / rev,
            },
            {
              label: 'Sales Executives',
              seatCount: salesCount,
              unitPriceInr: 2000,
              subtotalInr: salesCount * 2000,
              sharePercent: (100 * salesCount * 2000) / rev,
            },
          ],
          firms: list.map(serializeFirm),
        })
      }

      if (path === '/admin/activity' && method === 'GET') {
        const q = (u.searchParams.get('query') || '').toLowerCase()
        const act = u.searchParams.get('action') || ''
        const page = Number(u.searchParams.get('page') || 1)
        const limit = Number(u.searchParams.get('limit') || 10)
        const filtered = state.events.filter(
          (e) =>
            (!act || e.action === act) &&
            (!q || (e.action + ' ' + e.note + ' ' + e.actor.name).toLowerCase().includes(q)),
        )
        return respond(200, {
          items: filtered.slice((page - 1) * limit, page * limit),
          actionTypes: [...new Set(state.events.map((e) => e.action))],
          total: filtered.length,
          page,
          pageSize: limit,
        })
      }

      if (path === '/admin/notifications' && method === 'GET') {
        const latest = state.events[0] ? new Date(state.events[0].createdAt).getTime() : 0
        return respond(200, {
          unread: latest > (user.notificationsSeenAt || 0),
          recentEvents: state.events.slice(0, 5),
        })
      }

      if (path === '/admin/notifications/read' && method === 'POST') {
        user.notificationsSeenAt = Date.now()
        return respond(200, { ok: true })
      }
    }

    return err(404, 'NOT_FOUND', 'Endpoint not found: ' + path)
  })

  return state
}

export async function waitForRoute(page, name) {
  const pathname = name === 'Dashboard' ? '/' : '/' + name.toLowerCase() + '/'
  await page.waitForURL((location) => {
    const p = location.pathname.endsWith('/') ? location.pathname : location.pathname + '/'
    return p === pathname && !location.hash
  })
  await page.locator('aside .navItem[aria-current="page"]').filter({ hasText: name }).waitFor({
    state: 'attached',
  })
  await page.locator('main h1').waitFor()
}

export async function loginWithOtp(page, email, otp = '654321') {
  await page.getByRole('heading', { name: 'Sign in to Relay' }).waitFor()
  await page.getByLabel('Work email').fill(email)
  await page.getByRole('button', { name: 'Continue with email' }).click()
  await page.getByRole('heading', { name: 'Check your email' }).waitFor()
  const digits = otp.split('')
  for (let i = 0; i < 6; i++) {
    await page.getByLabel(`Digit ${i + 1} of 6`).fill(digits[i])
  }
  await page.getByRole('button', { name: 'Verify & sign in' }).click()
  await waitForRoute(page, 'Dashboard')
}

export async function start(initialEmail = 'aarav@nexa.in') {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: true,
  })
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } })
  context.setDefaultTimeout(12000)
  const backendState = await attachApiMock(context)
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
    if (initialEmail) {
      await loginWithOtp(page, initialEmail)
    }
    await page.evaluate(() => document.fonts.ready.then(() => true))
    return { browser, context, page, runtimeErrors, backendState }
  } catch (error) {
    await browser.close()
    throw error
  }
}

export async function snap(page, name, width, height = 950) {
  mkdirSync('test-output', { recursive: true })
  await page.bringToFront()
  await page.setViewportSize({ width, height })
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  await page.screenshot({ path: 'test-output/' + name + '.png', animations: 'disabled' })
}
