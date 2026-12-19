'use client'

import { Component, Fragment, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  Activity as Pulse,
  ArrowRightLeft,
  Bell,
  Building2,
  CalendarClock,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  ContactRound,
  Download,
  LayoutGrid,
  LogOut,
  Menu as MenuIcon,
  PanelLeft,
  Search,
  Settings as Gear,
  ShieldCheck,
  UsersRound,
  X,
  AlertCircle,
  type LucideIcon,
} from 'lucide-react'
import { available, day, forUser, storageKey, type Data, type Page, type User } from './model'
import { Context, currentPage, pageUrl, readFilters, useApp, type Filters, type View } from './context'
import { acquire, readData, signOut, watchSession } from './session'
import { Button, Empty, FormActions, IconButton, Logo, Menu, Modal, Person, Skeleton } from './ui'
import { Contact, LeadDetails, LeadForm, Schedule } from './leadDialogs'
import { MemberDetails, MemberForm } from './team'
import { FirmDetails, FirmForm } from './admin'
import { AccountPicker, GlobalSearch, Install, Notifications, useAlerts } from './account'
import { ThemeToggle } from './appearance'

const icons: Record<Page, LucideIcon> = {
  Dashboard: LayoutGrid,
  Leads: ContactRound,
  'Follow-ups': CalendarClock,
  Team: UsersRound,
  Activity: Pulse,
  Reports: ChartNoAxesCombined,
  Firms: Building2,
  Settings: Gear,
  'Help & support': CircleHelp,
}
const extras: Page[] = ['Settings', 'Help & support']

function Shell({ children }: { children: ReactNode }) {
  const { user, pages, page, org, open, go, leads, firm, admin } = useApp()
  const [collapsed, set] = useState(localStorage.getItem('relay-nav') === 'small')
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
  const choose = () => {
    show(false)
    open({ type: 'switch' })
  }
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
    <button className="workspace" title="Switch workspace" onClick={choose}>
      <span className="building">{admin ? <ShieldCheck size={18} /> : <Building2 size={18} />}</span>
      <strong>{org?.name || 'Relay Admin'}</strong>
      <ChevronDown size={15} />
    </button>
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
          {extras.map(nav)}
          <div className="rule" />
          <button className="navItem switchBtn" title="Switch role" onClick={choose}>
            <ArrowRightLeft size={18} />
            <span>Switch role</span>
            <ChevronsUpDown size={15} />
          </button>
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
            <kbd>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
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
              { text: 'Switch role', icon: ArrowRightLeft, run: choose },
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
function Overlay({ view: v }: { view: View }) {
  const { db, admin, firm, team, leads, logout, user } = useApp()
  const id = 'id' in v ? v.id : ''
  const lead = leads.find((l) => l.id === id)
  const member = team.find((u) => u.id === id && u.id !== user.id)
  const org = admin && db.firms.find((f) => f.id === id)
  switch (v.type) {
    case 'switch':
      return <AccountPicker />
    case 'notifications':
      return <Notifications />
    case 'search':
      return <GlobalSearch />
    case 'install':
      return <Install />
    case 'logout':
      return (
        <Modal title="Log out of Relay?">
          <p className="modalBody">You can sign back in with your demo account at any time.</p>
          <FormActions ok="Log out" danger onOk={logout} />
        </Modal>
      )
    case 'confirm':
      return (
        <Modal title={v.title}>
          <p className="modalBody">{v.message}</p>
          <FormActions ok={v.ok} danger={v.danger} onOk={v.run} />
        </Modal>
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
    case 'firm':
      if (org) return <FirmDetails org={org} />
      break
    case 'editFirm':
      if (org) return <FirmForm org={org} />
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
  const [db, setDb] = useState<Data | null>(null)
  const [account, setAccount] = useState(''),
    [error, err] = useState(''),
    [ready, setReady] = useState(false)
  const [view, open] = useState<View | null>(null)
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null)
  const [now, setNow] = useState(Date.now())
  const [fatal, setFatal] = useState(false)
  const toast = (message: string, error = false) => setNotice({ message, error })
  function go(destination: Page, filters: Filters = {}) {
    open(null)
    const url = pageUrl(destination, filters)
    if (url === location.pathname + location.search) refresh((v) => v + 1)
    else router.push(url)
    window.scrollTo(0, 0)
  }
  function logout() {
    signOut()
    sessionStorage.setItem('relay-user', 'out')
    localStorage.setItem('relay-visit', 'out')
    setAccount('')
    err('')
    open(null)
    setNotice(null)
    router.replace('/')
  }
  useEffect(() => {
    // Bookmarks created by the earlier hash-based app still reach the same workspace.
    const hash = location.hash.slice(1)
    const legacy = hash === 'dashboard' ? 'Dashboard' : hash && currentPage('/' + hash)
    if (legacy && location.pathname === '/') router.replace(pageUrl(legacy))
  }, [router])
  useEffect(() => {
    open(null)
  }, [pathname, search])
  useEffect(() => {
    let mounted = true
    const stopWatching = watchSession()
    async function init() {
      if (!mounted) return
      try {
        const data = readData()
        setDb(data)
        const id = sessionStorage.getItem('relay-user') || localStorage.getItem('relay-visit') || 'f0u0'
        if (data.users.some((u) => u.id === id && available(data, u))) {
          if (await acquire(id)) {
            sessionStorage.setItem('relay-user', id)
            setAccount(id)
          } else err('Already logged in. Log out of the other window or choose another account.')
        }
      } catch {
        setFatal(true)
      }
      if (mounted) setReady(true)
    }
    // Strict Mode can mount, clean up and mount again before the first frame.
    // Delay claiming the account until that cycle has finished.
    queueMicrotask(init)
    const sync = (e: StorageEvent) => {
      if (e.key === storageKey) {
        try {
          const latest = readData()
          setDb(latest)
          // Keep unrelated in-progress forms open across local workspace updates.
          if (e.oldValue) {
            const previous: Data = JSON.parse(e.oldValue)
            const changed = (id: string) => {
              const find = (d: Data) =>
                d.leads.find((l) => l.id === id) ||
                d.users.find((u) => u.id === id) ||
                d.firms.find((f) => f.id === id)
              return JSON.stringify(find(previous)) !== JSON.stringify(find(latest))
            }
            open((v) => (v && (('id' in v && v.id && changed(v.id)) || v.type === 'confirm') ? null : v))
          }
        } catch {
          setFatal(true)
        }
      }
    }
    const timer = window.setInterval(() => setNow(Date.now()), 15000)
    window.addEventListener('storage', sync)
    return () => {
      mounted = false
      stopWatching()
      clearInterval(timer)
      window.removeEventListener('storage', sync)
    }
  }, [])
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => {
      toast('Offline access is unavailable. You can keep working online.', true)
    })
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
        if (account && !view) open({ type: 'search' })
      }
    }
    document.addEventListener('keydown', keyboard)
    return () => document.removeEventListener('keydown', keyboard)
  }, [account, view])
  const current = db?.users.find((u) => u.id === account)
  const valid = !!current && !!db && available(db, current)
  useEffect(() => {
    if (account && !valid) {
      logout()
      err('Account access has been suspended.')
    }
  }, [valid, account])
  const user =
    current ||
    db?.users.find((u) => u.id === 'f0u0' && available(db, u)) ||
    db?.users.find((u) => u.role === 'Firm' && available(db, u)) ||
    db?.users[0]
  const scope = useMemo(() => (db && user ? forUser(db, user) : null), [db, user])
  const blocked = valid && !!page && !!scope && ![...scope.pages, ...extras].includes(page)
  useEffect(() => {
    if (blocked) router.replace('/')
    else if (page && ready) document.title = (valid ? page : 'Sign in') + ' · Relay CRM'
  }, [blocked, router, page, ready, valid])
  if (!page) return children
  if (fatal || (db && !user)) return <Failure />
  if (!ready || !db || !user || !scope || blocked) return <Skeleton />
  async function signin(id: string) {
    const latest = readData()
    if (!latest.users.some((u) => u.id === id && available(latest, u)) || !(await acquire(id)))
      return false
    sessionStorage.setItem('relay-user', id)
    localStorage.setItem('relay-visit', id)
    setDb(latest)
    setAccount(id)
    err('')
    go('Dashboard')
    toast('Signed in as ' + latest.users.find((u) => u.id === id)?.name)
    return true
  }
  function commit(update: (d: Data) => void, success: string, next: View | null = null) {
    try {
      const updated = readData()
      update(updated)
      localStorage.setItem(storageKey, JSON.stringify(updated))
      setDb(updated)
      setNow(Date.now())
      open(next)
      toast(success)
      return true
    } catch (e) {
      const msg =
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : 'Could not save. Check available browser storage.'
      if (view)
        open({
          type: 'confirm',
          title: 'Unable to save',
          message: msg,
          ok: 'Go back',
          run: () => open(view),
        })
      else toast(msg, true)
      return false
    }
  }
  const who = (id: string): User | undefined => db.users.find((u) => u.id === id && u.firm === user.firm)
  return (
    <Context.Provider
      value={{
        ...scope,
        now,
        db,
        user,
        page,
        filters: readFilters(search, scope.team),
        go,
        open,
        commit,
        toast,
        who,
        signin,
        logout,
      }}
    >
      {valid ? (
        <Shell key={user.id}>
          <Fragment key={pathname + '?' + search + ':' + revision}>{children}</Fragment>
        </Shell>
      ) : (
        <AccountPicker login error={error} key={error} />
      )}
      {valid && view && <Overlay key={view.type + ('id' in view ? view.id : '')} view={view} />}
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
          text="Check your browser’s site data and storage settings, then try again."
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
