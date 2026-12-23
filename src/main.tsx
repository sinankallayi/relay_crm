'use client'

import {
  Component,
  Fragment,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  Activity as Pulse,
  AlertCircle,
  Bell,
  Building2,
  CalendarClock,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ContactRound,
  Download,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu as MenuIcon,
  PanelLeft,
  Search,
  Settings as Gear,
  ShieldCheck,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  day,
  forUser,
  replaceById,
  type Data,
  type Entry,
  type Firm,
  type Page,
  type User,
} from './model'
import { Context, currentPage, pageUrl, readFilters, useApp, type Filters, type View } from './context'
import { clearLegacyMockStorage, emptyData } from './session'
import {
  ApiError,
  fetchAdminNotifications,
  fetchAdminOverview,
  fetchCrmActivity,
  fetchCrmBranches,
  fetchCrmLeads,
  fetchCrmNotifications,
  fetchCrmTeam,
  fetchMe,
  logoutSession,
  markAdminNotificationsRead,
  markCrmNotificationsRead,
  onSessionRevoked,
  type SessionPayload,
} from './api'
import { Button, Empty, FormActions, IconButton, Logo, Menu, Modal, Person, Skeleton } from './ui'
import { Contact, LeadDetails, LeadForm, Schedule } from './leadDialogs'
import { Branches as _BranchesView, BranchDetails, BranchForm } from './branches'
import { MemberDetails, MemberForm } from './team'
import { FirmDetails, FirmForm } from './admin'
import { AppUpdatePrompt, GlobalSearch, Install, Notifications, SignIn, useAlerts } from './account'
import { ThemeToggle } from './appearance'

const icons: Record<Page, LucideIcon> = {
  Dashboard: LayoutGrid,
  Leads: ContactRound,
  'Follow-ups': CalendarClock,
  Branches: MapPin,
  Team: UsersRound,
  Activity: Pulse,
  Reports: ChartNoAxesCombined,
  Firms: Building2,
  Settings: Gear,
  'Help & support': CircleHelp,
}
const extraPages = (admin: boolean): Page[] => (admin ? ['Settings'] : ['Settings', 'Help & support'])

const fallbackUser: User = {
  id: '',
  firm: '',
  name: '',
  email: '',
  role: 'Firm',
  manager: '',
  active: true,
}

function Shell({ children }: { children: ReactNode }) {
  const { user, pages, page, org, open, go, leads, firm, admin } = useApp()
  const [collapsed, set] = useState(
    () => typeof window !== 'undefined' && localStorage.getItem('relay-nav') === 'small',
  )
  const [drawer, show] = useState(false)
  const { unread } = useAlerts()
  const date = day()
  const today = leads.filter((l) => l.due === date).length
  const toggle = () => {
    set(!collapsed)
    localStorage.setItem('relay-nav', !collapsed ? 'small' : 'large')
  }
  useEffect(() => {
    show(false)
  }, [page])
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === 'Escape') show(false)
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [])
  const nav = (p: Page) => {
    const Icon = icons[p]
    return (
      <button
        key={p}
        className="navItem"
        aria-current={page === p ? 'page' : undefined}
        title={p}
        onClick={() => {
          show(false)
          go(p)
        }}
      >
        <Icon size={19} />
        <span>{p}</span>
        {p === 'Follow-ups' && today > 0 && <b>{today}</b>}
      </button>
    )
  }
  const bottom = pages.slice(0, 4)
  const workspace = (
    <div className="workspace">
      <span className="building">{admin ? <ShieldCheck size={18} /> : <Building2 size={18} />}</span>
      <strong>{org?.name || 'Relay Admin'}</strong>
    </div>
  )
  return (
    <div className={'shell ' + (collapsed ? 'collapsed ' : '') + (drawer ? 'drawer' : '')}>
      {drawer && <button className="scrim" aria-label="Close menu" onClick={() => show(false)} />}
      <aside>
        <div className="brand">
          <button
            className="textBtn"
            aria-label="Relay dashboard"
            onClick={() => {
              show(false)
              go('Dashboard')
            }}
          >
            <Logo />
          </button>
          <IconButton
            icon={PanelLeft}
            label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={toggle}
            className="desktopToggle"
          />
          <IconButton
            icon={X}
            label="Close navigation"
            onClick={() => show(false)}
            className="mobileToggle"
          />
        </div>
        {workspace}
        <nav aria-label="Workspace">
          <div className="navLabel">Workspace</div>
          {pages.map(nav)}
        </nav>
        <div className="navEnd">
          {!firm && !admin && (
            <button
              className="navItem"
              title="Install app"
              onClick={() => {
                show(false)
                open({ type: 'install' })
              }}
            >
              <Download size={19} />
              <span>Install app</span>
            </button>
          )}
          <div className="navLabel">Preferences</div>
          {extraPages(admin).map(nav)}
        </div>
      </aside>
      <div className="content" inert={drawer}>
        <header className="topbar">
          <IconButton
            icon={MenuIcon}
            label="Open navigation"
            className="mobileToggle"
            onClick={() => show(true)}
          />
          <button className="textBtn mobileLogo" onClick={() => go('Dashboard')}>
            <Logo />
          </button>
          {workspace}
          <button
            className="quickSearch"
            aria-keyshortcuts="Control+k Meta+k"
            onClick={() => open({ type: 'search' })}
          >
            <Search size={18} />
            <span>Search anything...</span>
            <kbd>
              {typeof navigator !== 'undefined' && navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}
            </kbd>
          </button>
          <div className="topbarTools">
            <ThemeToggle />
            <IconButton
              icon={Bell}
              label="Notifications"
              className={'bell ' + (unread ? 'unread' : '')}
              onClick={() => open({ type: 'notifications' })}
            />
          </div>
          <div className="vertical" />
          <Menu
            className="account"
            items={[
              { text: 'Settings', icon: Gear, run: () => go('Settings') },
              ...(!admin && !firm
                ? [{ text: 'Install app', icon: Download, run: () => open({ type: 'install' }) }]
                : []),
              { text: 'Log out', icon: LogOut, danger: true, run: () => open({ type: 'logout' }) },
            ]}
          >
            <Person user={user} sub={firm ? 'Firm Admin' : user.role} size={37} />
            <span className="srOnly">account menu</span>
            <ChevronDown size={16} />
          </Menu>
        </header>
        <main key={page}>{children}</main>
        <nav className="bottomNav" aria-label="Mobile navigation">
          {bottom.map(nav)}
          <button className="navItem" onClick={() => show(true)}>
            <MenuIcon size={18} />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  )
}

function ConfirmDialog({
  title,
  message,
  ok,
  danger,
  run,
}: {
  title: string
  message: string
  ok: string
  danger?: boolean
  run: () => unknown
}) {
  const [busy, setBusy] = useState(false)
  async function confirm() {
    setBusy(true)
    try {
      await run()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={title}>
      <p className="modalBody">{message}</p>
      <FormActions ok={ok} danger={danger} disabled={busy} onOk={confirm} />
    </Modal>
  )
}

function Overlay({ view: v }: { view: View }) {
  const { db, admin, firm, team, branches, leads, logout, user } = useApp()
  const [loggingOut, setLoggingOut] = useState(false)
  const id = 'id' in v ? v.id : ''
  const lead = leads.find((l) => l.id === id)
  const member = team.find((u) => u.id === id && u.id !== user.id)
  const branch = branches.find((b) => b.id === id)
  const org = admin ? db.firms.find((f) => f.id === id) : undefined
  switch (v.type) {
    case 'notifications':
      return <Notifications />
    case 'search':
      return <GlobalSearch />
    case 'install':
      return <Install />
    case 'logout':
      return (
        <Modal title="Log out of Relay?">
          <p className="modalBody">
            You can sign back in with your email and verification code at any time.
          </p>
          <FormActions
            ok="Log out"
            danger
            disabled={loggingOut}
            onOk={async () => {
              setLoggingOut(true)
              await logout()
            }}
          />
        </Modal>
      )
    case 'confirm':
      return (
        <ConfirmDialog title={v.title} message={v.message} ok={v.ok} danger={v.danger} run={v.run} />
      )
    case 'leadNew':
      if (!admin) return <LeadForm />
      break
    case 'editLead':
      if (lead) return <LeadForm lead={lead} />
      break
    case 'lead':
      if (lead) return <LeadDetails lead={lead} />
      break
    case 'schedule':
      if (!admin && (!id || lead)) return <Schedule lead={lead} />
      break
    case 'complete':
    case 'contact':
      if (lead) return <Contact lead={lead} complete={v.type === 'complete'} initial={v.channel} />
      break
    case 'details':
      if (member) return <MemberDetails member={member} />
      break
    case 'member':
      if (firm && member) return <MemberForm member={member} />
      break
    case 'memberNew':
      if (firm) return <MemberForm />
      break
    case 'branch':
      if (!admin && branch) return <BranchDetails branch={branch} />
      break
    case 'editBranch':
      if (firm && branch) return <BranchForm branch={branch} />
      break
    case 'branchNew':
      if (firm) return <BranchForm />
      break
    case 'firm':
      if (admin && id) return <FirmDetails firmId={id} initial={org} />
      break
    case 'editFirm':
      if (admin && id) return <FirmForm firmId={id} org={org} />
      break
    case 'firmNew':
      if (admin) return <FirmForm />
      break
  }
  return (
    <Modal title="Record unavailable">
      <p className="modalBody">This record is no longer available in your workspace.</p>
    </Modal>
  )
}

function App({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams()
  const page = currentPage(pathname)
  const [revision, refresh] = useState(0)
  const [dataRevision, bumpData] = useState(0)
  const [db, setDb] = useState<Data>(emptyData)
  const [sessionUser, setSessionUser] = useState<User | null>(null)
  const [permissions, setPermissions] = useState<string[]>([])
  const [allowedPages, setAllowedPages] = useState<Page[]>([])
  const [adminAlerts, setAdminAlerts] = useState<{ unread: boolean; events: Entry[] }>({
    unread: false,
    events: [],
  })
  const [error, err] = useState('')
  const [ready, setReady] = useState(false)
  const [view, open] = useState<View | null>(null)
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const toast = useCallback((message: string, isError = false) => {
    setNotice({ message, error: isError })
  }, [])

  const syncFirms = useCallback((incoming: Firm[]) => {
    if (!incoming.length) return
    setDb((prev) => {
      const nextFirms = [...prev.firms]
      const nextUsers = [...prev.users]
      for (const f of incoming) {
        const existing = nextFirms.find((row) => row.id === f.id)
        replaceById(nextFirms, {
          ...existing,
          ...f,
          owner: f.owner || existing?.owner,
          managersUsed: f.managersUsed ?? existing?.managersUsed,
          salesUsed: f.salesUsed ?? existing?.salesUsed,
          monthlyPlanInr: f.monthlyPlanInr ?? existing?.monthlyPlanInr,
        })
        if (f.owner?.id) replaceById(nextUsers, f.owner)
      }
      return { ...prev, firms: nextFirms, users: nextUsers }
    })
  }, [])

  const loadWorkspaceData = useCallback(
    async (activeUser: User) => {
      if (activeUser.role === 'Super Admin') {
        const [overviewRes, notifRes] = await Promise.allSettled([
          fetchAdminOverview(),
          fetchAdminNotifications(),
        ])
        if (overviewRes.status === 'fulfilled') {
          syncFirms(overviewRes.value.recentFirms)
        }
        if (notifRes.status === 'fulfilled') {
          setAdminAlerts(notifRes.value)
        }
        bumpData((v) => v + 1)
      } else {
        const canReadTeam = activeUser.role === 'Firm' || activeUser.role === 'Manager'
        const [branchesRes, teamRes, leadsRes, activityRes, notifRes] = await Promise.allSettled([
          fetchCrmBranches(activeUser.firm),
          canReadTeam ? fetchCrmTeam() : Promise.resolve(null),
          fetchCrmLeads(),
          fetchCrmActivity(),
          fetchCrmNotifications(),
        ])

        setDb((prev) => {
          const nextUsers = [...prev.users]
          replaceById(nextUsers, activeUser)
          const nextFirms = [...prev.firms]
          const nextBranches = branchesRes.status === 'fulfilled' ? branchesRes.value : prev.branches

          if (teamRes.status === 'fulfilled' && teamRes.value) {
            for (const member of teamRes.value.members) {
              replaceById(nextUsers, { ...member, firm: member.firm || activeUser.firm })
            }
            if (teamRes.value.firm) {
              replaceById(nextFirms, teamRes.value.firm)
            } else if (activeUser.role === 'Firm') {
              const currentFirm = nextFirms.find((f) => f.id === activeUser.firm)
              if (currentFirm) {
                const activeMgrs = teamRes.value.members.filter(
                  (m) => m.role === 'Manager' && m.active,
                ).length
                const activeSales = teamRes.value.members.filter(
                  (m) => m.role === 'Sales Executive' && m.active,
                ).length
                replaceById(nextFirms, {
                  ...currentFirm,
                  managersUsed: activeMgrs,
                  salesUsed: activeSales,
                })
              }
            }
          }

          const userBranchById = new Map(nextUsers.filter((u) => u.branch).map((u) => [u.id, u.branch!]))

          const nextLeads =
            leadsRes.status === 'fulfilled'
              ? leadsRes.value.map((l) => ({
                  ...l,
                  firm: l.firm || activeUser.firm,
                  branch: l.branch || userBranchById.get(l.owner) || '',
                }))
              : prev.leads

          const nextEvents =
            activityRes.status === 'fulfilled'
              ? activityRes.value.map((e) => ({ ...e, firm: e.firm || activeUser.firm }))
              : prev.events

          return {
            firms: nextFirms,
            branches: nextBranches,
            users: nextUsers,
            leads: nextLeads,
            events: nextEvents,
          }
        })

        if (notifRes.status === 'fulfilled') {
          setAdminAlerts(notifRes.value)
        }
        bumpData((v) => v + 1)
      }
    },
    [syncFirms],
  )

  const establishSession = useCallback(
    (payload: SessionPayload) => {
      setSessionUser(payload.user)
      setPermissions(payload.permissions)
      setAllowedPages(payload.allowedPages)
      setDb(() => {
        const fresh = emptyData()
        fresh.users.push(payload.user)
        if (payload.firm) fresh.firms.push(payload.firm)
        return fresh
      })
      err('')
      void loadWorkspaceData(payload.user)
    },
    [loadWorkspaceData],
  )

  const updateUser = useCallback((updated: User) => {
    setSessionUser((prev) =>
      prev
        ? {
            ...prev,
            ...updated,
            firm: updated.firm || prev.firm,
            branch: updated.branch ?? prev.branch,
            manager: updated.manager || prev.manager,
            managerName: updated.managerName ?? prev.managerName,
          }
        : updated,
    )
    setDb((prev) => {
      const nextUsers = [...prev.users]
      const existing = nextUsers.find((u) => u.id === updated.id)
      replaceById(
        nextUsers,
        existing
          ? {
              ...existing,
              ...updated,
              firm: updated.firm || existing.firm,
              branch: updated.branch ?? existing.branch,
              manager: updated.manager || existing.manager,
              managerName: updated.managerName ?? existing.managerName,
            }
          : updated,
      )
      return { ...prev, users: nextUsers }
    })
  }, [])

  const refreshWorkspace = useCallback(async () => {
    if (!sessionUser) return
    await loadWorkspaceData(sessionUser)
  }, [sessionUser, loadWorkspaceData])

  const markAlertsRead = useCallback(async () => {
    if (sessionUser?.role === 'Super Admin') {
      await markAdminNotificationsRead()
      setAdminAlerts((prev) => ({ ...prev, unread: false }))
    } else if (sessionUser) {
      localStorage.setItem('relay-seen-' + sessionUser.id, String(Date.now()))
      setAdminAlerts((prev) => ({ ...prev, unread: false }))
      await markCrmNotificationsRead().catch(() => {})
    }
  }, [sessionUser])

  function go(destination: Page, filters: Filters = {}) {
    open(null)
    const url = pageUrl(destination, filters)
    if (url === location.pathname + location.search) refresh((v) => v + 1)
    else router.push(url)
    window.scrollTo(0, 0)
  }

  const clearClientSession = useCallback((message = '') => {
    setSessionUser(null)
    setPermissions([])
    setAllowedPages([])
    setAdminAlerts({ unread: false, events: [] })
    setDb(emptyData())
    open(null)
    setNotice(null)
    err(message)
  }, [])

  async function logout() {
    await logoutSession()
    clearClientSession('')
    router.replace('/')
  }

  useEffect(() => {
    onSessionRevoked((_code, message) => {
      clearClientSession(message || 'Your session has ended. Sign in again to continue.')
      router.replace('/')
    })
    return () => onSessionRevoked(null)
  }, [clearClientSession, router])

  useEffect(() => {
    const hash = location.hash.slice(1)
    const legacy = hash === 'dashboard' ? 'Dashboard' : hash && currentPage('/' + hash)
    if (legacy && location.pathname === '/') router.replace(pageUrl(legacy))
  }, [router])

  useEffect(() => {
    open(null)
  }, [pathname, search])

  useEffect(() => {
    let mounted = true
    clearLegacyMockStorage()
    async function init() {
      try {
        const session = await fetchMe()
        if (!mounted) return
        establishSession(session)
      } catch (e) {
        if (!mounted) return
        if (e instanceof ApiError && (e.code === 'FIRM_SUSPENDED' || e.code === 'ACCOUNT_INACTIVE')) {
          err(e.message)
        }
      } finally {
        if (mounted) setReady(true)
      }
    }
    void init()
    const timer = window.setInterval(() => setNow(Date.now()), 15000)
    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [establishSession])

  useEffect(() => {
    if (!sessionUser) return
    const poll = window.setInterval(() => {
      const loadAlerts =
        sessionUser.role === 'Super Admin' ? fetchAdminNotifications : fetchCrmNotifications
      loadAlerts()
        .then(setAdminAlerts)
        .catch(() => {})
    }, 30000)
    return () => clearInterval(poll)
  }, [sessionUser?.id, sessionUser?.role])

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    let activeReg: ServiceWorkerRegistration | undefined
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        activeReg = reg
        reg.update().catch(() => {})
      })
      .catch(() => {})
    function checkSw() {
      if (document.visibilityState === 'visible') activeReg?.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', checkSw)
    return () => document.removeEventListener('visibilitychange', checkSw)
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 3500)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (sessionUser && !view) open({ type: 'search' })
      }
    }
    document.addEventListener('keydown', keyboard)
    return () => document.removeEventListener('keydown', keyboard)
  }, [sessionUser, view])

  const valid = !!sessionUser
  const user = sessionUser || fallbackUser
  const scope = useMemo(() => {
    const base = forUser(db, user)
    if (!allowedPages.length) return base
    const mainAllowed = base.pages.filter((p) => allowedPages.includes(p))
    return mainAllowed.length ? { ...base, pages: mainAllowed } : base
  }, [db, user, allowedPages])

  const permittedPages = useMemo(
    () => [...scope.pages, ...extraPages(scope.admin)],
    [scope.pages, scope.admin],
  )
  const blocked = valid && !!page && !permittedPages.includes(page)

  useEffect(() => {
    if (blocked) router.replace('/')
    else if (page && ready) document.title = (valid ? page : 'Sign in') + ' · Relay CRM'
  }, [blocked, router, page, ready, valid])

  if (!page) return children
  if (!ready || blocked) return <Skeleton />

  function commit(update: (d: Data) => void, success: string, next: View | null = null) {
    try {
      setDb((prev) => {
        const clone: Data = {
          firms: [...prev.firms],
          branches: [...prev.branches],
          users: [...prev.users],
          leads: [...prev.leads],
          events: [...prev.events],
        }
        update(clone)
        return clone
      })
      setNow(Date.now())
      open(next)
      toast(success)
      return true
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unable to complete action.'
      toast(msg, true)
      return false
    }
  }

  const who = (id: string): User | undefined =>
    db.users.find((u) => u.id === id && (user.role === 'Super Admin' || u.firm === user.firm))
  const branchName = (id?: string): string =>
    (id && db.branches.find((b) => b.id === id && b.firm === user.firm)?.name) || ''

  return (
    <Context.Provider
      value={{
        ...scope,
        now,
        db,
        user,
        page,
        filters: readFilters(search, scope.team, scope.branches),
        permissions,
        allowedPages,
        dataRevision,
        adminAlerts,
        go,
        open,
        commit,
        toast,
        who,
        branchName,
        establishSession,
        updateUser,
        syncFirms,
        refreshWorkspace,
        markAlertsRead,
        logout,
      }}
    >
      {valid ? (
        <Shell key={user.id}>
          <Fragment key={pathname + '?' + search + ':' + revision}>{children}</Fragment>
        </Shell>
      ) : (
        <SignIn error={error} key={error} />
      )}
      {valid && view && <Overlay key={view.type + ('id' in view ? view.id : '')} view={view} />}
      <AppUpdatePrompt activeDialog={!!(valid && view)} />
      {notice && (
        <div role="status" className={'toast ' + (notice.error ? 'errorToast' : '')}>
          {notice.error ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          {notice.message}
        </div>
      )}
    </Context.Provider>
  )
}

function Failure() {
  return (
    <main className="login">
      <section className="card">
        <Empty
          icon={AlertCircle}
          title="Workspace unavailable"
          text="Check your connection or browser settings, then try again."
        >
          <Button onClick={() => location.reload()}>Try again</Button>
        </Empty>
      </section>
    </main>
  )
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <Failure /> : this.props.children
  }
}

export default function Workspace({ children }: { children: ReactNode }) {
  return (
    <Boundary>
      <Suspense fallback={<Skeleton />}>
        <App>{children}</App>
      </Suspense>
    </Boundary>
  )
}
