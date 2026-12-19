import { useState, type FormEvent } from 'react'
import {
  Building2,
  ChevronRight,
  CreditCard,
  Download,
  Plus,
  ShieldCheck,
  SquarePen,
  UsersRound,
} from 'lucide-react'
import { useApp } from './context'
import {
  cost,
  dateText,
  day,
  exportCsv,
  record,
  replaceById,
  rupees,
  uid,
  type Firm,
  type User,
} from './model'
import {
  Badge,
  Button,
  Empty,
  ErrorText,
  Field,
  FormActions,
  Heading,
  Modal,
  PanelTop,
  Person,
  SearchBox,
  Select,
} from './ui'
import { Capacity, usage } from './team'

export function AdminPage() {
  const { db, open, go, page, filters } = useApp()
  const [query, set] = useState(''),
    [status, setStatus] = useState(filters.firmStatus || '')
  const firms = db.firms.filter(
    (f) =>
      (!status || f.active === (status === 'Active')) &&
      f.name.toLowerCase().includes(query.toLowerCase()),
  )
  const active = firms.filter((f) => f.active)
  const revenue = active.reduce((sum, f) => sum + cost(f), 0)
  const seats = active.reduce((sum, f) => sum + f.managers + f.sales, 0)
  const dash = page === 'Dashboard',
    report = page === 'Reports'
  const cards = [
    { name: 'Total firms', value: firms.length, icon: Building2, color: 'teal' },
    { name: 'Active firms', value: active.length, icon: ShieldCheck, color: 'blue' },
    { name: 'Purchased seats', value: seats, icon: UsersRound, color: 'purple' },
    { name: 'Monthly revenue', value: rupees(revenue), icon: CreditCard, color: 'orange' },
  ]
  function download() {
    exportCsv('subscriptions', [
      ['Firm', 'Status', 'Manager seats', 'Executive seats', 'Monthly plan (INR)'],
      ...firms.map((f) => [f.name, f.active ? 'Active' : 'Suspended', f.managers, f.sales, cost(f)]),
    ])
  }
  return (
    <>
      <Heading
        title={dash ? 'Platform overview' : report ? 'Subscription report' : 'Firms'}
        sub={
          dash
            ? 'Manage firm access, user capacity and subscriptions.'
            : report
              ? 'Monthly pricing is based on purchased seats at active firms.'
              : 'Manage firm accounts and their purchased seats.'
        }
      >
        {!dash && (
          <Button icon={Download} onClick={download}>
            Export CSV
          </Button>
        )}
        {!report && (
          <Button icon={Plus} variant="primary" onClick={() => open({ type: 'firmNew' })}>
            Add firm
          </Button>
        )}
      </Heading>
      {(dash || report) && (
        <div className="metrics">
          {cards.map(({ name, value, icon: Icon, color }, i) => (
            <button
              key={name}
              className={'card metric adminMetric ' + color}
              onClick={() => go(i < 2 ? 'Firms' : 'Reports', { firmStatus: i === 1 ? 'Active' : '' })}
            >
              <span className="metricLabel">
                <span className="iconTile">
                  <Icon size={18} />
                </span>
                {name}
              </span>
              <span className="metricValue">{value}</span>
            </button>
          ))}
        </div>
      )}
      {report && (
        <section className="card padding">
          <h2>Monthly breakdown</h2>
          {(['managers', 'sales'] as const).map((field, i) => {
            const count = active.reduce((sum, f) => sum + f[field], 0),
              price = i ? 2000 : 5000
            return (
              <div key={field} className="planRow">
                <div className="between">
                  <span>
                    {i ? 'Sales Executives' : 'Managers'} · {count} × {rupees(price)}
                  </span>
                  <strong>{rupees(price * count)}</strong>
                </div>
                <div className="progress">
                  <span style={{ width: (100 * price * count) / (revenue || 1) + '%' }} />
                </div>
              </div>
            )
          })}
        </section>
      )}
      <section className="card">
        {dash ? (
          <PanelTop title="Recent firms" more="View all firms" action={() => go('Firms')} />
        ) : (
          <div className="toolbar">
            <SearchBox value={query} set={set} placeholder="Search firms…" />
            <Select
              label="Access"
              value={status}
              set={setStatus}
              options={[['', 'All statuses'], 'Active', 'Suspended']}
            />
          </div>
        )}
        {!firms.length ? (
          <Empty />
        ) : (
          <div className="tableWrap firmTable">
            <table>
              <thead>
                <tr>
                  <th>Firm</th>
                  <th>Managers</th>
                  <th>Sales executives</th>
                  <th>Monthly plan</th>
                  <th>Access</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {firms.slice(0, dash ? 6 : undefined).map((f) => (
                  <tr key={f.id} onClick={() => open({ type: 'firm', id: f.id })}>
                    <td>
                      <button className="textBtn">
                        <Person name={f.name} sub={'Since ' + dateText(f.created, true)} />
                      </button>
                    </td>
                    <td>{f.managers ? usage(db, f.id, 'Manager') + ' / ' + f.managers : 'Disabled'}</td>
                    <td>
                      {usage(db, f.id, 'Sales Executive')} / {f.sales}
                    </td>
                    <td>{rupees(cost(f))}</td>
                    <td>
                      <Badge value={f.active ? 'Active' : 'Suspended'} />
                    </td>
                    <td>
                      <ChevronRight size={16} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
export function FirmDetails({ org }: { org: Firm }) {
  const { db, user, commit, open } = useApp()
  const owner = db.users.find((u) => u.firm === org.id && u.role === 'Firm')
  function toggle() {
    open({
      type: 'confirm',
      title: org.active ? 'Suspend firm access?' : 'Restore firm access?',
      message: org.active
        ? 'All accounts at ' + org.name + ' will lose access. Their records will be preserved.'
        : 'All active accounts at ' + org.name + ' will regain access.',
      ok: org.active ? 'Suspend' : 'Restore',
      danger: org.active,
      run: () =>
        commit((next) => {
          replaceById(next.firms, { ...org, active: !org.active })
          record(next, user, org.active ? 'Suspended a firm' : 'Restored a firm', org.name)
        }, 'Firm access updated'),
    })
  }
  return (
    <Modal title={org.name} sub={'Created on ' + dateText(org.created, true)} big>
      <div className="modalBody stack">
        <div className="between">
          <Person user={owner} sub={owner?.email} />
          <Badge value={org.active ? 'Active' : 'Suspended'} />
        </div>
        <section className="card">
          <Capacity org={org} />
        </section>
        <div className="actions wrap">
          <Button
            variant="primary"
            icon={SquarePen}
            onClick={() => open({ type: 'editFirm', id: org.id })}
          >
            Edit firm
          </Button>
          <Button onClick={toggle}>{org.active ? 'Suspend access' : 'Restore access'}</Button>
        </div>
      </div>
    </Modal>
  )
}
export function FirmForm({ org }: { org?: Firm }) {
  const { db, user, commit } = useApp()
  const [draft, set] = useState<Firm>(
    () => org || { id: uid(), name: '', active: true, created: day(), managers: 0, sales: 5 },
  )
  const [owner, edit] = useState<User>(
    () =>
      db.users.find((u) => u.firm === org?.id && u.role === 'Firm') || {
        id: uid(),
        role: 'Firm',
        firm: draft.id,
        active: true,
        name: '',
        email: '',
        manager: '',
      },
  )
  const [error, err] = useState('')
  const minManagers = usage(db, draft.id, 'Manager'),
    minSales = Math.max(1, usage(db, draft.id, 'Sales Executive'))
  function submit(e: FormEvent) {
    e.preventDefault()
    const f = { ...draft, name: draft.name.trim() },
      account = { ...owner, email: owner.email.toLowerCase().trim(), name: owner.name.trim() }
    if (f.name.length < 2 || account.name.length < 2) return err('Enter a firm name and a contact name.')
    if (db.firms.some((row) => row.id !== f.id && row.name.toLowerCase() === f.name.toLowerCase()))
      return err('That firm name is already in use.')
    if (db.users.some((row) => row.id !== account.id && row.email.toLowerCase() === account.email))
      return err('That email is already in use.')
    if (f.managers < minManagers || f.sales < minSales)
      return err('Capacity cannot be lower than the number of active users.')
    commit(
      (next) => {
        replaceById(next.firms, f)
        replaceById(next.users, account)
        record(next, user, org ? 'Updated a firm' : 'Created a firm', f.name)
      },
      org ? 'Firm updated' : 'Firm created',
      { type: 'firm', id: f.id },
    )
  }
  return (
    <Modal
      title={org ? 'Edit firm' : 'Add firm'}
      sub="Configure the firm account and purchased capacity."
      big
    >
      <form onSubmit={submit}>
        <div className="modalBody formGrid">
          <Field title="Firm name *" wide>
            <input
              data-focus
              required
              maxLength={65}
              value={draft.name}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
          </Field>
          <Field title="Contact name *">
            <input
              required
              maxLength={60}
              value={owner.name}
              onChange={(e) => edit({ ...owner, name: e.target.value })}
            />
          </Field>
          <Field title="Account email *">
            <input
              type="email"
              required
              value={owner.email}
              onChange={(e) => edit({ ...owner, email: e.target.value })}
            />
          </Field>
          <Field
            title="Managers"
            hint={'₹5,000 per seat · ' + (minManagers ? minManagers + ' in use' : 'Set to 0 to disable')}
          >
            <input
              required
              type="number"
              min={minManagers}
              max="10000"
              value={draft.managers}
              onChange={(e) => set({ ...draft, managers: +e.target.value })}
            />
          </Field>
          <Field title="Sales executives" hint={'₹2,000 per seat · ' + minSales + ' minimum'}>
            <input
              required
              type="number"
              min={minSales}
              max="10000"
              value={draft.sales || ''}
              onChange={(e) => set({ ...draft, sales: +e.target.value })}
            />
          </Field>
          <div className="callout between wide">
            <strong>Monthly plan</strong>
            <h2>{rupees(cost(draft))}</h2>
          </div>
          <ErrorText error={error} />
        </div>
        <FormActions ok={org ? 'Save changes' : 'Create firm'} />
      </form>
    </Modal>
  )
}
