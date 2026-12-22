import { createContext, useContext } from 'react'
import {
  sources,
  stages,
  type Branch,
  type Data,
  type Entry,
  type Firm,
  type User,
  type Page,
  type forUser,
} from './model'
import type { SessionPayload } from './api'

export type View =
  | {
      type:
        | 'lead'
        | 'editLead'
        | 'schedule'
        | 'complete'
        | 'details'
        | 'member'
        | 'branch'
        | 'editBranch'
        | 'editFirm'
        | 'firm'
        | 'contact'
      id: string
      channel?: string
    }
  | {
      type:
        | 'notifications'
        | 'search'
        | 'install'
        | 'logout'
        | 'leadNew'
        | 'memberNew'
        | 'branchNew'
        | 'firmNew'
    }
  | {
      type: 'confirm'
      title: string
      message: string
      ok: string
      run: () => unknown
      danger?: boolean
    }

export interface Filters {
  source?: string
  stage?: string
  owner?: string
  branch?: string
  period?: number
  due?: string
  query?: string
  firmStatus?: string
}

export const destinations: Record<Page, string> = {
  Dashboard: '/',
  Leads: '/leads/',
  'Follow-ups': '/follow-ups/',
  Branches: '/branches/',
  Team: '/team/',
  Reports: '/reports/',
  Activity: '/activity/',
  Firms: '/firms/',
  Settings: '/settings/',
  'Help & support': '/help/',
}

export function currentPage(pathname: string) {
  const path = pathname.endsWith('/') ? pathname : pathname + '/'
  return (Object.keys(destinations) as Page[]).find((p) => destinations[p] === path)
}

export function pageUrl(page: Page, filters: Filters = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  return destinations[page] + (params.size ? '?' + params : '')
}

// Only accept drill-down values available in this account's own filters.
export function readFilters(
  params: Pick<URLSearchParams, 'get'>,
  team: User[],
  branches: Branch[] = [],
): Filters {
  const option = (name: keyof Filters, choices: string[]) => choices.find((v) => v === params.get(name))
  const period = Number(params.get('period'))
  return {
    period: [7, 30, 90].includes(period) ? period : undefined,
    stage: option('stage', stages),
    source: option('source', sources),
    due: option('due', ['Today', 'Overdue', 'Upcoming', 'All']),
    firmStatus: option('firmStatus', ['Active', 'Suspended']),
    owner: option(
      'owner',
      team.map((u) => u.id),
    ),
    branch: option(
      'branch',
      branches.map((b) => b.id),
    ),
    query: params.get('query')?.slice(0, 200),
  }
}

export function matchBranch(itemBranch: string | undefined, filterBranch: string): boolean {
  if (!filterBranch) return true
  return itemBranch === filterBranch
}

interface AppState extends ReturnType<typeof forUser> {
  db: Data
  user: User
  page: Page
  filters: Filters
  now: number
  permissions: string[]
  allowedPages: Page[]
  dataRevision: number
  adminAlerts: { unread: boolean; events: Entry[] }
  go: (page: Page, filters?: Filters) => void
  open: (view: View | null) => void
  toast: (s: string, error?: boolean) => void
  commit: (update: (db: Data) => void, success: string, next?: View | null) => boolean
  who: (id: string) => User | undefined
  branchName: (id?: string) => string
  establishSession: (session: SessionPayload) => void
  updateUser: (user: User) => void
  syncFirms: (firms: Firm[]) => void
  refreshWorkspace: () => Promise<void>
  markAlertsRead: () => Promise<void>
  logout: () => Promise<void>
}
export const Context = createContext<AppState>(null!)
export const useApp = () => useContext(Context)
