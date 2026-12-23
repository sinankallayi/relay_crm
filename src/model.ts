export type Role = 'Super Admin' | 'Firm' | 'Manager' | 'Sales Executive'
export const roles: Role[] = ['Super Admin', 'Firm', 'Manager', 'Sales Executive']
export const sources = ['Website', 'Referral', 'Social media', 'Google Ads', 'Other']
export const stages = ['New', 'Contacted', 'Qualified', 'Proposal', 'Converted', 'Lost']
export const channels = ['Phone call', 'WhatsApp', 'Meeting', 'Email']
export type Page =
  | 'Dashboard'
  | 'Leads'
  | 'Follow-ups'
  | 'Branches'
  | 'Team'
  | 'Reports'
  | 'Activity'
  | 'Firms'
  | 'Settings'
  | 'Help & support'
export interface Branch {
  id: string
  firm: string
  name: string
  city: string
  phone: string
  address: string
  active: boolean
  created: string
}
export interface Firm {
  id: string
  name: string
  active: boolean
  managers: number
  sales: number
  created: string
  managersUsed?: number
  salesUsed?: number
  monthlyPlanInr?: number
  owner?: User
}
export interface User {
  id: string
  firm: string
  branch?: string
  name: string
  email: string
  role: Role
  manager: string
  managerName?: string
  active: boolean
  photo?: number
  avatarUrl?: string
  reminders?: boolean
}
export interface Lead {
  id: string
  firm: string
  branch?: string
  name: string
  company: string
  phone: string
  email: string
  source: string
  owner: string
  stage: string
  notes: string
  created: string
  due: string
  time: string
  channel: string
  reminder: number
}
export interface Entry {
  id: string
  firm: string
  branch?: string
  actor: string
  actorName?: string
  lead?: string
  action: string
  note: string
  at: number
}
export interface Data {
  firms: Firm[]
  branches: Branch[]
  users: User[]
  leads: Lead[]
  events: Entry[]
}
export const storageKey = 'relay.crm.v1'
export const uid = () =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
export const short = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
export function day(n = 0, base = new Date()) {
  const d = new Date(base)
  d.setDate(d.getDate() + n)
  return short(d)
}
export const dateText = (s: string, year = false) => {
  const iso = s.includes('T') ? s : s + 'T12:00:00'
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return s
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
  })
}
export const relativeDate = (s: string) =>
  s === day()
    ? 'Today'
    : s === day(1)
      ? 'Tomorrow'
      : s === day(-1)
        ? 'Yesterday'
        : dateText(s, s.slice(0, 4) !== day().slice(0, 4))
export const timeText = (s: string) =>
  new Date('2000-01-01T' + s).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
export const dueAt = (lead: Lead) => new Date(lead.due + 'T' + lead.time).getTime()
export const closed = (stage: string) => stage === 'Converted' || stage === 'Lost'
export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN')
export const cost = (firm: Firm) =>
  typeof firm.monthlyPlanInr === 'number'
    ? firm.monthlyPlanInr
    : firm.managers * 5000 + firm.sales * 2000
export const ratio = (a: number, b: number) => (b ? Math.round((a * 1000) / b) / 10 : 0)
export const stats = (leads: Lead[]) => {
  const won = leads.filter((l) => l.stage === 'Converted').length
  return [leads.length, won, leads.filter((l) => l.due).length, ratio(won, leads.length)]
}
export const available = (db: Data, u: User) =>
  u.active && (u.role === 'Super Admin' || !!db.firms.find((f) => f.id === u.firm)?.active)
export const forUser = (db: Data, user: User) => {
  const admin = user.role === 'Super Admin',
    firm = user.role === 'Firm',
    manager = user.role === 'Manager'
  const team = db.users.filter(
    (u) => u.firm === user.firm && (firm || u.id === user.id || (manager && u.manager === user.id)),
  )
  const owners = new Set(team.map((u) => u.id))
  const leads = admin ? [] : db.leads.filter((l) => l.firm === user.firm && owners.has(l.owner))
  const ids = new Set(leads.map((l) => l.id))
  const events = db.events.filter(
    (e) => e.firm === user.firm && (e.lead ? ids.has(e.lead) : owners.has(e.actor)),
  )
  const branches = admin
    ? []
    : db.branches.filter(
        (b) =>
          b.firm === user.firm &&
          (firm ||
            b.id === user.branch ||
            team.some((u) => u.branch === b.id) ||
            leads.some((l) => l.branch === b.id)),
      )
  const pages: Page[] = admin
    ? ['Dashboard', 'Firms', 'Reports', 'Activity']
    : [
        'Dashboard',
        'Leads',
        'Follow-ups',
        ...(firm || manager ? ['Team' as const] : []),
        ...(firm ? ['Branches' as const] : []),
        'Reports',
        'Activity',
      ]
  return {
    team,
    branches,
    leads,
    events,
    pages,
    admin,
    firm,
    manager,
    org: db.firms.find((f) => f.id === user.firm),
  }
}
export function record(db: Data, user: User, action: string, note: string, lead?: string) {
  db.events.unshift({ id: uid(), actor: user.id, firm: user.firm, at: Date.now(), lead, action, note })
}
export const replaceById = <T extends { id: string }>(list: T[], item: T) => {
  const index = list.findIndex((v) => v.id === item.id)
  if (index < 0) list.unshift(item)
  else list[index] = item
}
export function exportCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const s = String(cell)
          return '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
        })
        .join(','),
    )
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
  a.download = 'relay-' + filename + '-' + day() + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
