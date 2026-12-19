import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Bell,
  Building2,
  Check,
  ChevronRight,
  Download,
  LogOut,
  Search,
  ShieldCheck,
  UserRound,
  UsersRound,
} from 'lucide-react'
import {
  available,
  day,
  dueAt,
  record,
  relativeDate,
  replaceById,
  roles,
  timeText,
  type Role,
} from './model'
import { useApp } from './context'
import { Button, Empty, ErrorText, Field, Heading, Logo, Modal, Person, SearchBox, Select } from './ui'
import { Capacity } from './team'
import { ThemeSettings, ThemeToggle } from './appearance'

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}
let installPrompt: InstallPrompt | undefined
if (typeof window !== 'undefined')
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installPrompt = e as InstallPrompt
  })
export function Install() {
  const { toast } = useApp()
  const [ready, setReady] = useState(!!installPrompt)
  const installed = window.matchMedia('(display-mode: standalone)').matches
  async function add() {
    if (!installPrompt) return
    await installPrompt.prompt()
    const { outcome } = await installPrompt.userChoice
    installPrompt = undefined
    setReady(false)
    if (outcome === 'accepted') toast('Installation started')
  }
  return (
    <Modal title="Install Relay" sub="Open your workspace from the home screen.">
      <div className="modalBody stack">
        {installed ? (
          <p>You’re using the installed app.</p>
        ) : (
          <>
            {ready && (
              <Button icon={Download} variant="primary" onClick={add}>
                Install app
              </Button>
            )}
            <div>
              <h3>iPhone or iPad</h3>
              <p>Open Relay in Safari, tap Share, then choose Add to Home Screen and tap Add.</p>
            </div>
            <div>
              <h3>Android</h3>
              <p>In Chrome, open the browser menu and choose Install app or Add to Home screen.</p>
            </div>
            <p>Use a secure HTTPS address or localhost. Demo data is local to each browser’s storage.</p>
          </>
        )}
      </div>
    </Modal>
  )
}
const roleIcons = [ShieldCheck, Building2, UsersRound, UserRound]
export function AccountPicker({
  login = false,
  error: initial = '',
}: {
  login?: boolean
  error?: string
}) {
  const { db, user, signin, open } = useApp()
  const [role, setRole] = useState<Role>(user?.role || 'Firm')
  const [firm, setFirm] = useState(user?.firm || db.firms.find((f) => f.active)?.id || '')
  const [selected, pick] = useState(user?.id || ''),
    [error, err] = useState(initial),
    [busy, set] = useState(false)
  const accounts = db.users.filter((u) => u.role === role && (role === 'Super Admin' || u.firm === firm))
  const account =
    accounts.find((u) => u.id === selected) || accounts.find((u) => u.active) || accounts[0]
  const org = db.firms.find((f) => f.id === firm)
  async function enter() {
    if (!account) return
    set(true)
    try {
      if (await signin(account.id)) open(null)
      else err('Already logged in. Log out of the other window or select another account.')
    } catch {
      err('Cannot access local storage. Enable site data and try again.')
    } finally {
      set(false)
    }
  }
  const body = (
    <div className="modalBody stack">
      <div className="roleGrid">
        {roles.map((r, i) => {
          const Icon = roleIcons[i]
          return (
            <button
              key={r}
              aria-pressed={role === r}
              onClick={() => {
                setRole(r)
                pick('')
                err('')
              }}
            >
              <Icon size={18} />
              {r}
              {r === role && <Check size={15} />}
            </button>
          )
        })}
      </div>
      {role !== 'Super Admin' && (
        <Field title="Firm">
          <Select
            label="Firm"
            value={firm}
            set={(id) => {
              setFirm(id)
              pick('')
              err('')
            }}
            options={db.firms.map((f) => [f.id, f.name + (f.active ? '' : ' (suspended)')])}
          />
        </Field>
      )}
      {account && (
        <Field title="Demo account">
          <Select
            label="Demo account"
            value={account.id}
            set={(id) => {
              pick(id)
              err('')
            }}
            options={accounts.map((u) => [u.id, u.name + (u.active ? '' : ' (inactive)')])}
          />
        </Field>
      )}
      {account && <Person user={account} sub={account.email} />}
      <ErrorText
        error={
          error ||
          (role !== 'Super Admin' && !org?.active
            ? 'Access to this firm is suspended.'
            : !account
              ? 'No accounts for this role at this firm.'
              : !account.active
                ? 'This account is inactive.'
                : '')
        }
      />
      <Button disabled={busy || !account || !available(db, account)} variant="primary" onClick={enter}>
        {login ? 'Sign in' : 'Switch role'}
        <ArrowRight size={16} />
      </Button>
    </div>
  )
  return login ? (
    <main className="login">
      <section className="card">
        <div className="between">
          <Logo />
          <ThemeToggle />
        </div>
        <h1>Sign in to Relay</h1>
        <p>Choose a role and demo account.</p>
        {body}
      </section>
    </main>
  ) : (
    <Modal title="Switch role" sub="Explore Relay as another demo user.">
      {body}
    </Modal>
  )
}
export function GlobalSearch() {
  const { admin, db, leads, user, team, open, pages, go } = useApp()
  const [query, set] = useState('')
  const match = (s: string) =>
    s.toLowerCase().replaceAll(' ', '').includes(query.trim().toLowerCase().replaceAll(' ', ''))
  const results = [
    ...pages.filter(match).map((page) => ({ name: page, sub: 'Go to page', run: () => go(page) })),
    ...(admin
      ? db.firms
          .filter((f) => match(f.name))
          .map((f) => ({ name: f.name, sub: 'Firm', run: () => open({ type: 'firm', id: f.id }) }))
      : []),
    ...team
      .filter((t) => !admin && t.id !== user.id && match(t.name + t.email))
      .map((t) => ({ name: t.name, sub: t.role, run: () => open({ type: 'details', id: t.id }) })),
    ...leads
      .filter((l) => match(l.name + l.email + l.phone + l.company))
      .slice(0, 8)
      .map((l) => ({
        name: l.name,
        sub: 'Lead · ' + (l.company || l.phone),
        run: () => open({ type: 'lead', id: l.id }),
      })),
  ].slice(0, 12)
  return (
    <Modal title="Search">
      <div
        className="modalBody"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
            e.preventDefault()
            results[0]?.run()
          }
        }}
      >
        <SearchBox
          value={query}
          set={set}
          focus
          placeholder={admin ? 'Search firms and pages…' : 'Search leads, team and pages…'}
        />
        {results.map((r, i) => (
          <button key={i} className="picker" onClick={r.run}>
            <Person name={r.name} sub={r.sub} />
            <ChevronRight size={16} />
          </button>
        ))}
        {!results.length && <Empty icon={Search} />}
      </div>
    </Modal>
  )
}
export function useAlerts() {
  const { user, leads, events, now, admin } = useApp()
  const due =
    user.reminders === false
      ? []
      : leads
          .filter((l) => l.due && l.reminder >= 0 && dueAt(l) - l.reminder * 60000 <= now)
          .sort((a, b) => dueAt(b) - dueAt(a))
  const recent = events.filter((e) => admin || e.actor !== user.id).slice(0, 5)
  const key = 'relay-seen-' + user.id
  const last = Number(localStorage.getItem(key))
  return {
    key,
    due,
    recent,
    unread: due.some((l) => dueAt(l) - l.reminder * 60000 > last) || recent.some((e) => e.at > last),
  }
}
export function Notifications() {
  const { key, due, recent } = useAlerts()
  const { open, go, toast } = useApp()
  return (
    <Modal title="Notifications">
      <div className="modalBody stack">
        {due.length > 0 && (
          <div>
            <div className="between">
              <h3>Due reminders ({due.length})</h3>
              <button className="link" onClick={() => go('Follow-ups', { due: 'All' })}>
                View all
              </button>
            </div>
            {due.slice(0, 5).map((l) => (
              <button className="picker" key={l.id} onClick={() => open({ type: 'lead', id: l.id })}>
                <Person
                  name={l.name}
                  sub={l.channel + ' · ' + relativeDate(l.due) + ', ' + timeText(l.time)}
                />
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        )}
        {recent.length > 0 && (
          <div>
            <h3>Recent updates</h3>
            {recent.map((e) => (
              <button
                key={e.id}
                className="picker"
                onClick={() => (e.lead ? open({ type: 'lead', id: e.lead }) : go('Activity'))}
              >
                <Person plain name={e.action} sub={e.note} />
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        )}
        {!recent.length && !due.length ? (
          <Empty title="You’re all caught up" text={'No new reminders for ' + day() + '.'} icon={Bell} />
        ) : (
          <Button
            onClick={() => {
              localStorage.setItem(key, String(Date.now()))
              toast('Notifications marked as read')
              open(null)
            }}
          >
            Mark all as read
          </Button>
        )}
      </div>
    </Modal>
  )
}
export function Settings() {
  const { user, org, firm, admin, open, commit, db } = useApp()
  const [name, setName] = useState(user.name),
    [email, setEmail] = useState(user.email),
    [error, err] = useState('')
  function save(e: FormEvent) {
    e.preventDefault()
    if (name.trim().length < 2) return err('Enter a full name.')
    if (db.users.some((t) => t.id !== user.id && t.email.toLowerCase() === email.toLowerCase().trim()))
      return err('That email is already in use.')
    err('')
    commit((next) => {
      replaceById(next.users, { ...user, name: name.trim(), email: email.toLowerCase().trim() })
      record(next, user, 'Updated profile', name.trim())
    }, 'Profile saved')
  }
  return (
    <>
      <Heading title="Settings" sub="Manage your profile and workspace preferences." />
      <div className="settings">
        <section className="card padding stack">
          <h2>Profile</h2>
          <Person size={50} user={user} sub={user.role + ' · ' + (org?.name || 'Relay')} />
          <form className="formGrid" onSubmit={save}>
            <Field title="Full name">
              <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field title="Email">
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <ErrorText error={error} />
            <div className="wide">
              <Button type="submit" variant="primary">
                Save changes
              </Button>
            </div>
          </form>
          {!admin && (
            <label className="check">
              <input
                type="checkbox"
                checked={user.reminders !== false}
                onChange={() =>
                  commit(
                    (next) => replaceById(next.users, { ...user, reminders: user.reminders === false }),
                    'Reminder settings saved',
                  )
                }
              />{' '}
              Show in-app follow-up reminders
            </label>
          )}
        </section>
        <div className="accountSettings">
          <ThemeSettings />
          <section className="card padding stack">
            <h2>Account</h2>
            <Button icon={ArrowRightLeft} onClick={() => open({ type: 'switch' })}>
              Switch role
            </Button>
            {!admin && !firm && (
              <Button icon={Download} onClick={() => open({ type: 'install' })}>
                Install app
              </Button>
            )}
            <Button icon={LogOut} onClick={() => open({ type: 'logout' })}>
              Log out
            </Button>
          </section>
        </div>
      </div>
      {firm && (
        <section className="card">
          <PanelTitle />
          <Capacity org={org!} />
        </section>
      )}
    </>
  )
}
function PanelTitle() {
  return (
    <div className="panelTop">
      <h2>Plan and capacity</h2>
    </div>
  )
}
export function Help() {
  const { admin, firm, manager } = useApp()
  const entries = [
    [
      'How do I switch accounts?',
      'Choose Switch role from the sidebar or profile menu. Choose a firm and an active account. Changes stay in this browser.',
    ],
    ...(admin
      ? [
          [
            'How do I set seat limits?',
            'Open Firms, select a firm, then choose Edit firm. Set manager seats to zero for a team that reports directly to the firm. Deactivate occupied seats before reducing capacity.',
          ],
        ]
      : [
          [
            'How do I track a customer?',
            'Choose Add lead and enter a name and phone number. Select a source and status. Open a lead to log a conversation, change status or schedule a follow-up.',
          ],
          [
            'How do reminders work?',
            'Choose a reminder time when you schedule a follow-up. Due reminders appear under the bell while the app is open. Today includes all appointments today, even those already overdue.',
          ],
          [
            'How are reports calculated?',
            'The date range uses the lead creation date. Conversion rate is converted leads divided by all leads created in the period. Changes compare the current period with the previous period of equal length.',
          ],
          ...(firm || manager
            ? [
                [
                  'How do I reassign a lead?',
                  'Open a lead and choose Edit lead. Select a new owner under Assigned to, then save.',
                ],
              ]
            : []),
          ...(firm
            ? [
                [
                  'How do I manage seats?',
                  'Open Team to add members or change reporting lines. Deactivating a member frees their seat. Contact your super admin to increase the number of seats.',
                ],
              ]
            : []),
        ]),
    [
      'Where is my data saved?',
      'Relay is a frontend demo. Local browser storage holds all mock data. Other windows sharing the same browser storage receive updates. You can use one window per account. Log out before opening that account elsewhere.',
    ],
  ]
  return (
    <>
      <Heading title="Help & support" sub="Quick answers for your workspace." />
      <section className="card faq">
        {entries.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
    </>
  )
}
