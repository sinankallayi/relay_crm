import {
  channels,
  day,
  sources,
  stages,
  type Branch,
  type Entry,
  type Firm,
  type Lead,
  type Page,
  type Role,
  type User,
} from './model'

const API_BASE = (process.env.NEXT_PUBLIC_API_PROXY_PATH || '/api/v1').replace(/\/$/, '')
const ACCESS_TOKEN_KEY = 'relay.token.access'
const REFRESH_TOKEN_KEY = 'relay.token.refresh'

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

let memoryAccessToken = ''
let memoryRefreshToken = ''
let revocationHandler: ((code: string, message: string) => void) | null = null

export function onSessionRevoked(handler: ((code: string, message: string) => void) | null) {
  revocationHandler = handler
}

function readStoredToken(key: string): string {
  if (typeof window === 'undefined') return ''
  try {
    return sessionStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

function getAccessToken(): string {
  return memoryAccessToken || readStoredToken(ACCESS_TOKEN_KEY)
}

function getRefreshToken(): string {
  return memoryRefreshToken || readStoredToken(REFRESH_TOKEN_KEY)
}

export function storeTokens(accessToken?: string | null, refreshToken?: string | null) {
  if (typeof accessToken === 'string') {
    memoryAccessToken = accessToken
    try {
      if (accessToken) sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
      else sessionStorage.removeItem(ACCESS_TOKEN_KEY)
    } catch {}
  }
  if (typeof refreshToken === 'string') {
    memoryRefreshToken = refreshToken
    try {
      if (refreshToken) sessionStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
      else sessionStorage.removeItem(REFRESH_TOKEN_KEY)
    } catch {}
  }
}

export function clearTokens() {
  memoryAccessToken = ''
  memoryRefreshToken = ''
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY)
    sessionStorage.removeItem(REFRESH_TOKEN_KEY)
  } catch {}
}

type JsonMap = Record<string, unknown>
const isRecord = (v: unknown): v is JsonMap => typeof v === 'object' && v !== null && !Array.isArray(v)

export function normalizeUser(raw: unknown): User {
  const r = isRecord(raw) ? raw : {}
  const avatar = r.avatarUrl ?? r.avatar_url
  const reminders = r.remindersEnabled ?? r.reminders_enabled ?? r.reminders
  const firmId = String(r.firmId ?? r.firm_id ?? r.firm ?? '')
  const id = String(r.id ?? '')
  const serverBranch = String(r.branchId ?? r.branch_id ?? r.branch ?? '')
  const mgrObj = isRecord(r.manager) ? r.manager : null
  const mgrNameRaw = r.managerName ?? r.manager_name ?? mgrObj?.name
  return {
    id,
    firm: firmId,
    branch: serverBranch || undefined,
    name: String(r.name ?? ''),
    email: String(r.email ?? ''),
    role: (r.role as Role) || 'Sales Executive',
    manager: String(r.managerId ?? r.manager_id ?? (mgrObj ? mgrObj.id : r.manager) ?? ''),
    managerName: typeof mgrNameRaw === 'string' && mgrNameRaw ? mgrNameRaw : undefined,
    active: r.active !== false,
    photo: typeof r.photo === 'number' ? r.photo : undefined,
    avatarUrl: typeof avatar === 'string' && avatar ? avatar : undefined,
    reminders: reminders !== false,
  }
}

export function normalizeBranch(raw: unknown): Branch {
  const r = isRecord(raw) ? raw : {}
  const createdRaw = String(r.created ?? r.createdAt ?? r.created_at ?? day())
  return {
    id: String(r.id ?? ''),
    firm: String(r.firmId ?? r.firm_id ?? r.firm ?? ''),
    name: String(r.name ?? ''),
    city: String(r.city ?? r.location ?? ''),
    phone: String(r.phone ?? ''),
    address: String(r.address ?? ''),
    active: r.active !== false,
    created: createdRaw.slice(0, 10),
  }
}

export function normalizeFirm(raw: unknown): Firm {
  const r = isRecord(raw) ? raw : {}
  const mgrObj = isRecord(r.managers) ? r.managers : null
  const salesObj = isRecord(r.salesExecutives)
    ? r.salesExecutives
    : isRecord(r.sales_executives)
      ? r.sales_executives
      : isRecord(r.sales)
        ? r.sales
        : null

  const managers = Number(
    mgrObj?.purchased ??
      r.managerSeats ??
      r.manager_seats ??
      (typeof r.managers === 'number' ? r.managers : 0),
  )
  const sales = Number(
    salesObj?.purchased ?? r.salesSeats ?? r.sales_seats ?? (typeof r.sales === 'number' ? r.sales : 0),
  )
  const mgrUsedRaw =
    mgrObj?.used ?? r.managersUsed ?? r.managers_used ?? r.activeManagers ?? r.active_managers
  const salesUsedRaw =
    salesObj?.used ??
    r.salesUsed ??
    r.sales_used ??
    r.salesExecutivesUsed ??
    r.activeSales ??
    r.active_sales
  const monthlyRaw = r.monthlyPlanInr ?? r.monthly_plan_inr ?? r.cost
  const createdRaw = String(r.created ?? r.createdAt ?? r.created_at ?? day())
  const ownerRaw = isRecord(r.owner)
    ? normalizeUser({ ...r.owner, role: 'Firm', firmId: r.id })
    : undefined

  return {
    id: String(r.id ?? ''),
    name: String(r.name ?? ''),
    active: r.active !== false,
    managers: Number.isFinite(managers) ? managers : 0,
    sales: Number.isFinite(sales) ? sales : 0,
    created: createdRaw.slice(0, 10),
    managersUsed: mgrUsedRaw !== undefined && mgrUsedRaw !== null ? Number(mgrUsedRaw) : undefined,
    salesUsed: salesUsedRaw !== undefined && salesUsedRaw !== null ? Number(salesUsedRaw) : undefined,
    monthlyPlanInr: monthlyRaw !== undefined && monthlyRaw !== null ? Number(monthlyRaw) : undefined,
    owner: ownerRaw?.id ? ownerRaw : undefined,
  }
}

export function normalizeLead(raw: unknown): Lead {
  const r = isRecord(raw) ? raw : {}
  const createdRaw = String(r.created ?? r.createdAt ?? r.created_at ?? day())
  const dueRaw = r.due ?? r.dueDate ?? r.due_date ?? ''
  const timeRaw = r.time ?? r.dueTime ?? r.due_time ?? '10:00'
  const reminderRaw = r.reminder ?? r.reminderMinutes ?? r.reminder_minutes
  const id = String(r.id ?? '')
  const firmId = String(r.firmId ?? r.firm_id ?? r.firm ?? '')
  const serverBranch = String(r.branchId ?? r.branch_id ?? r.branch ?? '')
  return {
    id,
    firm: firmId,
    branch: serverBranch || undefined,
    name: String(r.name ?? ''),
    company: String(r.company ?? ''),
    phone: String(r.phone ?? ''),
    email: String(r.email ?? ''),
    source: String(r.source || sources[0]),
    owner: String(r.ownerId ?? r.owner_id ?? r.owner ?? ''),
    stage: String(r.stage || stages[0]),
    notes: String(r.notes ?? ''),
    created: createdRaw.slice(0, 10),
    due: dueRaw ? String(dueRaw).slice(0, 10) : '',
    time: timeRaw ? String(timeRaw).slice(0, 5) : '10:00',
    channel: String(r.channel || channels[0]),
    reminder: reminderRaw !== undefined && reminderRaw !== null ? Number(reminderRaw) : 15,
  }
}

export function normalizeEvent(raw: unknown): Entry {
  const r = isRecord(raw) ? raw : {}
  const actorObj = isRecord(r.actor) ? r.actor : null
  const actorNameRaw = actorObj?.name ?? r.actorName ?? r.actor_name
  const ts =
    typeof r.at === 'number'
      ? r.at
      : new Date(String(r.createdAt ?? r.created_at ?? Date.now())).getTime()
  const leadRaw = r.leadId ?? r.lead_id ?? r.lead
  const branchRaw = r.branchId ?? r.branch_id ?? r.branch
  return {
    id: String(r.id ?? ''),
    firm: String(r.firmId ?? r.firm_id ?? r.firm ?? ''),
    branch: branchRaw ? String(branchRaw) : undefined,
    actor: actorObj ? String(actorObj.id ?? '') : String(r.actorId ?? r.actor_id ?? r.actor ?? ''),
    actorName: typeof actorNameRaw === 'string' && actorNameRaw ? actorNameRaw : undefined,
    lead: leadRaw ? String(leadRaw) : undefined,
    action: String(r.action ?? ''),
    note: String(r.note ?? ''),
    at: Number.isFinite(ts) ? ts : Date.now(),
  }
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  try {
    const body = await res.json()
    if (isRecord(body) && isRecord(body.error)) {
      return new ApiError(
        res.status,
        String(body.error.code || 'API_ERROR'),
        String(body.error.message || 'Request failed.'),
      )
    }
    if (isRecord(body) && typeof body.message === 'string') {
      return new ApiError(res.status, String(body.code || 'API_ERROR'), body.message)
    }
  } catch {}
  return new ApiError(res.status, 'HTTP_' + res.status, 'Request failed (' + res.status + ').')
}

let inflightRefresh: Promise<{ ok: boolean; error?: ApiError }> | null = null

async function tryRefreshTokens(): Promise<{ ok: boolean; error?: ApiError }> {
  if (inflightRefresh) return inflightRefresh
  inflightRefresh = (async () => {
    try {
      const rt = getRefreshToken()
      const res = await fetch(API_BASE + '/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rt ? { refreshToken: rt } : {}),
      })
      if (!res.ok) {
        const refreshErr = await parseErrorResponse(res)
        clearTokens()
        return { ok: false, error: refreshErr }
      }
      const data = await res.json().catch(() => ({}))
      if (isRecord(data)) {
        storeTokens(
          typeof data.accessToken === 'string' ? data.accessToken : undefined,
          typeof data.refreshToken === 'string' ? data.refreshToken : undefined,
        )
      }
      return { ok: true }
    } catch {
      return { ok: false }
    } finally {
      inflightRefresh = null
    }
  })()
  return inflightRefresh
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | boolean | undefined>
  skipRefresh?: boolean
  suppressRevoke?: boolean
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const params = new URLSearchParams()
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== '') params.set(k, String(v))
    }
  }
  const qs = params.toString()
  return API_BASE + path + (qs ? '?' + qs : '')
}

async function apiRequest<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, skipRefresh = false, suppressRevoke = false } = options
  const url = buildUrl(path, query)

  const execute = async () => {
    const headers: Record<string, string> = {}
    const token = getAccessToken()
    if (token) headers.Authorization = 'Bearer ' + token
    if (body !== undefined) headers['Content-Type'] = 'application/json'

    return fetch(url, {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  }

  let res: Response
  try {
    res = await execute()
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Unable to reach Relay server. Check your connection and try again.',
    )
  }

  let refreshRevocation: ApiError | undefined
  if (res.status === 401 && !skipRefresh) {
    const refreshed = await tryRefreshTokens()
    if (refreshed.ok) {
      try {
        res = await execute()
      } catch {
        throw new ApiError(
          0,
          'NETWORK_ERROR',
          'Unable to reach Relay server. Check your connection and try again.',
        )
      }
    } else if (
      refreshed.error &&
      (refreshed.error.code === 'FIRM_SUSPENDED' || refreshed.error.code === 'ACCOUNT_INACTIVE')
    ) {
      refreshRevocation = refreshed.error
    }
  }

  if (!res.ok) {
    const err = refreshRevocation || (await parseErrorResponse(res))
    if (
      !suppressRevoke &&
      (err.code === 'FIRM_SUSPENDED' ||
        err.code === 'ACCOUNT_INACTIVE' ||
        (res.status === 401 && !skipRefresh))
    ) {
      clearTokens()
      revocationHandler?.(err.code, err.message)
    }
    throw err
  }

  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export interface SessionPayload {
  user: User
  firm: Firm | null
  role: Role
  permissions: string[]
  allowedPages: Page[]
}

function parseSessionPayload(raw: unknown): SessionPayload {
  const r = isRecord(raw) ? raw : {}
  if (typeof r.accessToken === 'string' || typeof r.refreshToken === 'string') {
    storeTokens(
      typeof r.accessToken === 'string' ? r.accessToken : undefined,
      typeof r.refreshToken === 'string' ? r.refreshToken : undefined,
    )
  }
  const user = normalizeUser(r.user)
  const firm = isRecord(r.firm) && r.firm.id ? normalizeFirm(r.firm) : null
  if (firm && !user.firm) user.firm = firm.id
  const permissions = Array.isArray(r.permissions) ? r.permissions.map(String) : []
  const allowedPages = Array.isArray(r.allowedPages) ? (r.allowedPages as Page[]) : []
  return {
    user,
    firm,
    role: (r.role as Role) || user.role,
    permissions,
    allowedPages,
  }
}

// 1. Auth & Session
export async function requestOtp(email: string) {
  return apiRequest<{ email: string; resendCooldownSeconds?: number; expiresInSeconds?: number }>(
    '/auth/otp/request',
    {
      method: 'POST',
      body: { email },
      skipRefresh: true,
      suppressRevoke: true,
    },
  )
}

export async function resendOtp(email: string) {
  return apiRequest<{ email: string; resendCooldownSeconds?: number; expiresInSeconds?: number }>(
    '/auth/otp/resend',
    {
      method: 'POST',
      body: { email },
      skipRefresh: true,
      suppressRevoke: true,
    },
  )
}

export async function verifyOtp(
  email: string,
  otp: string,
  forceReplace?: boolean,
): Promise<SessionPayload> {
  const raw = await apiRequest('/auth/otp/verify', {
    method: 'POST',
    body: forceReplace ? { email, otp, forceReplace: true } : { email, otp },
    skipRefresh: true,
    suppressRevoke: true,
  })
  return parseSessionPayload(raw)
}

export async function fetchMe(): Promise<SessionPayload> {
  const raw = await apiRequest('/auth/me', { suppressRevoke: true })
  return parseSessionPayload(raw)
}

export async function logoutSession(): Promise<void> {
  try {
    await apiRequest('/auth/logout', { method: 'POST', skipRefresh: true, suppressRevoke: true })
  } finally {
    clearTokens()
  }
}

// 2. Super Admin
export interface AdminMetrics {
  totalFirms: number
  activeFirms: number
  purchasedSeats: number
  monthlyRevenueInr: number
}

function parseAdminMetrics(raw: unknown, fallbackFirms: Firm[] = []): AdminMetrics {
  const r = isRecord(raw) ? raw : {}
  const active = fallbackFirms.filter((f) => f.active)
  return {
    totalFirms: Number(r.totalFirms ?? r.total_firms ?? fallbackFirms.length),
    activeFirms: Number(r.activeFirms ?? r.active_firms ?? active.length),
    purchasedSeats: Number(
      r.purchasedSeats ?? r.purchased_seats ?? active.reduce((sum, f) => sum + f.managers + f.sales, 0),
    ),
    monthlyRevenueInr: Number(
      r.monthlyRevenueInr ??
        r.monthly_revenue_inr ??
        active.reduce(
          (sum, f) =>
            sum +
            (typeof f.monthlyPlanInr === 'number'
              ? f.monthlyPlanInr
              : f.managers * 5000 + f.sales * 2000),
          0,
        ),
    ),
  }
}

export async function fetchAdminOverview(): Promise<{ metrics: AdminMetrics; recentFirms: Firm[] }> {
  const raw = await apiRequest('/admin/overview')
  const r = isRecord(raw) ? raw : {}
  const list = Array.isArray(r.recentFirms) ? r.recentFirms : Array.isArray(r.firms) ? r.firms : []
  const recentFirms = list.map(normalizeFirm)
  const metrics = parseAdminMetrics(isRecord(r.metrics) ? r.metrics : r, recentFirms)
  return { metrics, recentFirms }
}

export async function fetchAdminFirms(params: {
  query?: string
  status?: string
  page?: number
  limit?: number
}): Promise<{ items: Firm[]; total: number; page: number; pageSize: number }> {
  const raw = await apiRequest('/admin/firms', { query: params })
  if (Array.isArray(raw)) {
    const items = raw.map(normalizeFirm)
    return { items, total: items.length, page: 1, pageSize: items.length || 20 }
  }
  const r = isRecord(raw) ? raw : {}
  const list = Array.isArray(r.items)
    ? r.items
    : Array.isArray(r.firms)
      ? r.firms
      : Array.isArray(r.data)
        ? r.data
        : []
  const items = list.map(normalizeFirm)
  return {
    items,
    total: Number(r.total ?? items.length),
    page: Number(r.page ?? params.page ?? 1),
    pageSize: Number(r.pageSize ?? r.limit ?? params.limit ?? 20),
  }
}

export async function fetchAdminFirm(firmId: string): Promise<Firm> {
  const raw = await apiRequest('/admin/firms/' + encodeURIComponent(firmId))
  const r = isRecord(raw) ? raw : {}
  const base = isRecord(r.firm) ? { ...r.firm, owner: r.owner ?? r.firm.owner } : r
  return normalizeFirm(base)
}

export interface UpsertFirmInput {
  name: string
  contactName: string
  accountEmail: string
  managerSeats: number
  salesSeats: number
}

export async function createAdminFirm(input: UpsertFirmInput): Promise<Firm> {
  const raw = await apiRequest('/admin/firms', { method: 'POST', body: input })
  const r = isRecord(raw) ? raw : {}
  const base = isRecord(r.firm) ? { ...r.firm, owner: r.owner ?? r.firm.owner } : r
  return normalizeFirm(base)
}

export async function updateAdminFirm(firmId: string, input: UpsertFirmInput): Promise<Firm> {
  const raw = await apiRequest('/admin/firms/' + encodeURIComponent(firmId), {
    method: 'PATCH',
    body: input,
  })
  const r = isRecord(raw) ? raw : {}
  const base = isRecord(r.firm) ? { ...r.firm, owner: r.owner ?? r.firm.owner } : r
  return normalizeFirm(base)
}

export async function setAdminFirmAccess(firmId: string, active: boolean): Promise<Firm> {
  const raw = await apiRequest('/admin/firms/' + encodeURIComponent(firmId) + '/access', {
    method: 'PATCH',
    body: { active },
  })
  const r = isRecord(raw) ? raw : {}
  const base = isRecord(r.firm) ? { ...r.firm, owner: r.owner ?? r.firm.owner } : r
  return normalizeFirm(base)
}

export async function downloadAdminFirmsCsv(params: { query?: string; status?: string }) {
  const url = buildUrl('/admin/firms/export.csv', params)
  const headers: Record<string, string> = {}
  const token = getAccessToken()
  if (token) headers.Authorization = 'Bearer ' + token
  const res = await fetch(url, { credentials: 'include', headers })
  if (!res.ok) throw await parseErrorResponse(res)
  const blob = await res.blob()
  const disposition = res.headers.get('content-disposition') || ''
  const match = disposition.match(/filename="?([^";]+)"?/i)
  const filename = match?.[1] || 'relay-subscriptions-' + day() + '.csv'
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export interface SubscriptionTierBreakdown {
  label: string
  seatCount: number
  unitPriceInr: number
  subtotalInr: number
  sharePercent: number
}

export async function fetchAdminSubscriptionReport(params: {
  query?: string
  status?: string
}): Promise<{
  metrics: AdminMetrics
  tiers: SubscriptionTierBreakdown[]
  firms: Firm[]
}> {
  const raw = await apiRequest('/admin/reports/subscriptions', { query: params })
  const r = isRecord(raw) ? raw : {}
  const firmList = Array.isArray(r.firms) ? r.firms : Array.isArray(r.items) ? r.items : []
  const firms = firmList.map(normalizeFirm)
  const metrics = parseAdminMetrics(isRecord(r.metrics) ? r.metrics : r, firms)

  const breakdownRaw = r.breakdown ?? r.tiers ?? r.monthlyBreakdown
  let tiers: SubscriptionTierBreakdown[] = []

  if (Array.isArray(breakdownRaw)) {
    tiers = breakdownRaw.map((item, idx) => {
      const t = isRecord(item) ? item : {}
      const seatCount = Number(t.seatCount ?? t.seats ?? t.count ?? 0)
      const unitPriceInr = Number(t.unitPriceInr ?? t.unitPrice ?? t.price ?? (idx === 0 ? 5000 : 2000))
      const subtotalInr = Number(t.subtotalInr ?? t.subtotal ?? seatCount * unitPriceInr)
      const sharePercent = Number(
        t.sharePercent ??
          (metrics.monthlyRevenueInr > 0 ? (100 * subtotalInr) / metrics.monthlyRevenueInr : 0),
      )
      return {
        label: String(t.label ?? t.role ?? (idx === 0 ? 'Managers' : 'Sales Executives')),
        seatCount,
        unitPriceInr,
        subtotalInr,
        sharePercent,
      }
    })
  } else if (isRecord(breakdownRaw)) {
    const mgr = isRecord(breakdownRaw.managers) ? breakdownRaw.managers : {}
    const sales = isRecord(breakdownRaw.salesExecutives ?? breakdownRaw.sales)
      ? ((breakdownRaw.salesExecutives ?? breakdownRaw.sales) as JsonMap)
      : {}
    const mgrCount = Number(
      mgr.seatCount ?? mgr.count ?? firms.filter((f) => f.active).reduce((s, f) => s + f.managers, 0),
    )
    const mgrPrice = Number(mgr.unitPriceInr ?? mgr.price ?? 5000)
    const mgrSub = Number(mgr.subtotalInr ?? mgrCount * mgrPrice)

    const salesCount = Number(
      sales.seatCount ?? sales.count ?? firms.filter((f) => f.active).reduce((s, f) => s + f.sales, 0),
    )
    const salesPrice = Number(sales.unitPriceInr ?? sales.price ?? 2000)
    const salesSub = Number(sales.subtotalInr ?? salesCount * salesPrice)

    const rev = metrics.monthlyRevenueInr || mgrSub + salesSub || 1
    tiers = [
      {
        label: 'Managers',
        seatCount: mgrCount,
        unitPriceInr: mgrPrice,
        subtotalInr: mgrSub,
        sharePercent: Number(mgr.sharePercent ?? (100 * mgrSub) / rev),
      },
      {
        label: 'Sales Executives',
        seatCount: salesCount,
        unitPriceInr: salesPrice,
        subtotalInr: salesSub,
        sharePercent: Number(sales.sharePercent ?? (100 * salesSub) / rev),
      },
    ]
  } else {
    const active = firms.filter((f) => f.active)
    const mgrCount = active.reduce((s, f) => s + f.managers, 0)
    const salesCount = active.reduce((s, f) => s + f.sales, 0)
    const rev = metrics.monthlyRevenueInr || mgrCount * 5000 + salesCount * 2000 || 1
    tiers = [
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
    ]
  }

  return { metrics, tiers, firms }
}

export async function fetchAdminActivity(params: {
  query?: string
  action?: string
  page?: number
  limit?: number
}): Promise<{ items: Entry[]; actionTypes: string[]; total: number; page: number; pageSize: number }> {
  const raw = await apiRequest('/admin/activity', { query: params })
  const r = isRecord(raw) ? raw : {}
  const list = Array.isArray(r.items)
    ? r.items
    : Array.isArray(r.events)
      ? r.events
      : Array.isArray(raw)
        ? raw
        : []
  const items = list.map(normalizeEvent)
  const actionTypes = Array.isArray(r.actionTypes)
    ? r.actionTypes.map(String)
    : [...new Set(items.map((e) => e.action).filter(Boolean))]
  return {
    items,
    actionTypes,
    total: Number(r.total ?? items.length),
    page: Number(r.page ?? params.page ?? 1),
    pageSize: Number(r.pageSize ?? r.limit ?? params.limit ?? 10),
  }
}

export async function fetchAdminNotifications(): Promise<{ unread: boolean; events: Entry[] }> {
  const raw = await apiRequest('/admin/notifications')
  const r = isRecord(raw) ? raw : {}
  const list = Array.isArray(r.recentEvents)
    ? r.recentEvents
    : Array.isArray(r.events)
      ? r.events
      : Array.isArray(r.items)
        ? r.items
        : []
  return {
    unread: Boolean(r.unread),
    events: list.map(normalizeEvent),
  }
}

export async function markAdminNotificationsRead(): Promise<void> {
  await apiRequest('/admin/notifications/read', { method: 'POST' })
}

// 3. User Profile & Safe Email Change
export interface ProfileUpdateResult {
  user: User
  emailChangePending: boolean
  pendingEmail: string
}

export async function updateMyProfile(input: {
  name: string
  email?: string
  remindersEnabled?: boolean
}): Promise<ProfileUpdateResult> {
  const raw = await apiRequest('/users/me', { method: 'PATCH', body: input })
  const r = isRecord(raw) ? raw : {}
  const user = normalizeUser(isRecord(r.user) ? r.user : r)
  return {
    user,
    emailChangePending: Boolean(r.emailChangePending),
    pendingEmail: typeof r.pendingEmail === 'string' ? r.pendingEmail : '',
  }
}

export async function verifyMyEmailChange(email: string, otp: string): Promise<User> {
  const raw = await apiRequest('/users/me/verify-email-change', {
    method: 'POST',
    body: { email, otp },
  })
  const r = isRecord(raw) ? raw : {}
  return normalizeUser(isRecord(r.user) ? r.user : r)
}

// 4. Tenant CRM Team Seat Guards (Firm & Manager)
export async function fetchCrmTeam(): Promise<{ members: User[]; firm?: Firm }> {
  const raw = await apiRequest('/crm/team')
  if (Array.isArray(raw)) return { members: raw.map(normalizeUser) }
  const r = isRecord(raw) ? raw : {}
  const list = Array.isArray(r.members)
    ? r.members
    : Array.isArray(r.team)
      ? r.team
      : Array.isArray(r.users)
        ? r.users
        : Array.isArray(r.items)
          ? r.items
          : []
  return {
    members: list.map(normalizeUser),
    firm: isRecord(r.firm) && r.firm.id ? normalizeFirm(r.firm) : undefined,
  }
}

export async function createCrmTeamMember(input: {
  firmId: string
  name: string
  email: string
  role: Role
  managerId?: string
  branchId?: string
}): Promise<User> {
  const body = {
    name: input.name,
    email: input.email,
    role: input.role,
    managerId: input.managerId || null,
    branchId: input.branchId || null,
  }
  const raw = await apiRequest('/crm/team', { method: 'POST', body })
  const r = isRecord(raw) ? raw : {}
  return normalizeUser(isRecord(r.member) ? r.member : isRecord(r.user) ? r.user : r)
}

export async function updateCrmTeamMember(
  memberId: string,
  input: {
    firmId: string
    name: string
    email: string
    role?: Role
    managerId?: string
    branchId?: string
  },
): Promise<User> {
  const body = {
    name: input.name,
    email: input.email,
    ...(input.role ? { role: input.role } : {}),
    managerId: input.managerId || null,
    branchId: input.branchId || null,
  }
  const raw = await apiRequest('/crm/team/' + encodeURIComponent(memberId), {
    method: 'PATCH',
    body,
  })
  const r = isRecord(raw) ? raw : {}
  return normalizeUser(isRecord(r.member) ? r.member : isRecord(r.user) ? r.user : r)
}

export async function setCrmTeamMemberAccess(memberId: string, active: boolean): Promise<User> {
  const raw = await apiRequest('/crm/team/' + encodeURIComponent(memberId) + '/access', {
    method: 'PATCH',
    body: { active },
  })
  const r = isRecord(raw) ? raw : {}
  return normalizeUser(isRecord(r.member) ? r.member : isRecord(r.user) ? r.user : r)
}

// 5. Tenant CRM Leads, Follow-ups, Activity & Notifications (Firm, Manager, Sales Executive)
export async function fetchCrmLeads(): Promise<Lead[]> {
  const raw = await apiRequest('/crm/leads')
  if (Array.isArray(raw)) return raw.map(normalizeLead)
  const r = isRecord(raw) ? raw : {}
  const list = Array.isArray(r.items)
    ? r.items
    : Array.isArray(r.leads)
      ? r.leads
      : Array.isArray(r.data)
        ? r.data
        : []
  return list.map(normalizeLead)
}

export interface UpsertLeadInput {
  firmId?: string
  branchId?: string
  name: string
  company: string
  phone: string
  email: string
  source: string
  stage: string
  ownerId: string
  notes: string
  due: string
  time: string
  channel: string
  reminder: number
}

export async function createCrmLead(input: UpsertLeadInput): Promise<Lead> {
  const raw = await apiRequest('/crm/leads', {
    method: 'POST',
    body: {
      ...input,
      branchId: input.branchId || null,
      due: input.due || null,
    },
  })
  const r = isRecord(raw) ? raw : {}
  return normalizeLead(isRecord(r.lead) ? r.lead : r)
}

export async function updateCrmLead(leadId: string, input: Partial<UpsertLeadInput>): Promise<Lead> {
  const body: Record<string, unknown> = { ...input }
  if ('due' in input) body.due = input.due || null
  if ('branchId' in input) body.branchId = input.branchId || null
  const raw = await apiRequest('/crm/leads/' + encodeURIComponent(leadId), {
    method: 'PATCH',
    body,
  })
  const r = isRecord(raw) ? raw : {}
  return normalizeLead(isRecord(r.lead) ? r.lead : r)
}

export async function logCrmLeadActivity(
  leadId: string,
  input: {
    channel: string
    stage: string
    note: string
    completeFollowUp: boolean
    nextFollowUp?: { due: string; time: string; channel: string; reminder: number } | null
  },
): Promise<{ lead: Lead; event?: Entry }> {
  const raw = await apiRequest('/crm/leads/' + encodeURIComponent(leadId) + '/activity', {
    method: 'POST',
    body: input,
  })
  const r = isRecord(raw) ? raw : {}
  return {
    lead: normalizeLead(isRecord(r.lead) ? r.lead : r),
    event: isRecord(r.event) ? normalizeEvent(r.event) : undefined,
  }
}

export async function fetchCrmActivity(): Promise<Entry[]> {
  const raw = await apiRequest('/crm/activity')
  if (Array.isArray(raw)) return raw.map(normalizeEvent)
  const r = isRecord(raw) ? raw : {}
  const list = Array.isArray(r.items) ? r.items : Array.isArray(r.events) ? r.events : []
  return list.map(normalizeEvent)
}

export async function fetchCrmNotifications(): Promise<{ unread: boolean; events: Entry[] }> {
  const raw = await apiRequest('/crm/notifications')
  const r = isRecord(raw) ? raw : {}
  const list = Array.isArray(r.recentEvents)
    ? r.recentEvents
    : Array.isArray(r.events)
      ? r.events
      : Array.isArray(r.items)
        ? r.items
        : []
  return {
    unread: Boolean(r.unread),
    events: list.map(normalizeEvent),
  }
}

export async function markCrmNotificationsRead(): Promise<void> {
  await apiRequest('/crm/notifications/read', { method: 'POST' })
}

// 6. Tenant CRM Branches (Firm-wide & Branch-wise Operations)
export interface UpsertBranchInput {
  firmId: string
  name: string
  city: string
  phone: string
  address: string
}

export async function fetchCrmBranches(firmId: string): Promise<Branch[]> {
  const raw = await apiRequest('/crm/branches')
  const list = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.items)
      ? raw.items
      : isRecord(raw) && Array.isArray(raw.branches)
        ? raw.branches
        : []
  return list.map((b) => {
    const normalized = normalizeBranch(b)
    return { ...normalized, firm: normalized.firm || firmId }
  })
}

export async function createCrmBranch(input: UpsertBranchInput): Promise<Branch> {
  const raw = await apiRequest('/crm/branches', {
    method: 'POST',
    body: {
      name: input.name,
      city: input.city,
      phone: input.phone,
      address: input.address,
    },
  })
  const r = isRecord(raw) ? raw : {}
  const created = normalizeBranch(isRecord(r.branch) ? r.branch : r)
  return { ...created, firm: created.firm || input.firmId }
}

export async function updateCrmBranch(branchId: string, input: UpsertBranchInput): Promise<Branch> {
  const raw = await apiRequest('/crm/branches/' + encodeURIComponent(branchId), {
    method: 'PATCH',
    body: {
      name: input.name,
      city: input.city,
      phone: input.phone,
      address: input.address,
    },
  })
  const r = isRecord(raw) ? raw : {}
  const updated = normalizeBranch(isRecord(r.branch) ? r.branch : r)
  return { ...updated, firm: updated.firm || input.firmId }
}

export async function setCrmBranchAccess(
  firmId: string,
  branchId: string,
  active: boolean,
): Promise<Branch> {
  const raw = await apiRequest('/crm/branches/' + encodeURIComponent(branchId) + '/access', {
    method: 'PATCH',
    body: { active },
  })
  const r = isRecord(raw) ? raw : {}
  const updated = normalizeBranch(isRecord(r.branch) ? r.branch : r)
  return { ...updated, firm: updated.firm || firmId }
}
