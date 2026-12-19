import { useState, type FormEvent } from 'react'
import { ChevronRight, Plus, SquarePen, UserRoundCheck, UserRoundX } from 'lucide-react'
import { useApp } from './context'
import {
  cost,
  record,
  replaceById,
  rupees,
  stats,
  uid,
  type Data,
  type Firm,
  type Role,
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
  type Option,
} from './ui'

export function usage(db: Data, id: string, role: Role) {
  return db.users.filter((u) => u.firm === id && u.role === role && u.active).length
}
export function Capacity({ org }: { org: Firm }) {
  const { db } = useApp()
  return (
    <div className="capacity">
      {(['Manager', 'Sales Executive'] as const).map((r) => {
        const n = usage(db, org.id, r),
          max = r === 'Manager' ? org.managers : org.sales
        return (
          <div key={r}>
            <div className="between">
              <strong>{r}s</strong>
              <span>{max ? n + ' / ' + max : 'Disabled'}</span>
            </div>
            <div className="progress">
              <span style={{ width: (max ? (100 * n) / max : 0) + '%' }} />
            </div>
          </div>
        )
      })}
      <div>
        <small>Monthly plan</small>
        <strong>{rupees(cost(org))}</strong>
      </div>
    </div>
  )
}
export function Team() {
  const { team, user, firm, org, leads, who, open } = useApp()
  const [query, set] = useState(''),
    [role, setRole] = useState(''),
    [manager, setManager] = useState('')
  const members = team.filter(
    (u) =>
      u.id !== user.id &&
      (!role || role === u.role) &&
      (!manager ||
        manager === u.manager ||
        (manager === 'direct' && u.role === 'Sales Executive' && !u.manager)) &&
      (u.name + ' ' + u.email).toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <>
      <Heading
        title={firm ? 'Team' : 'My team'}
        sub={
          firm
            ? 'Manage your people, seats and reporting structure.'
            : 'Sales executives reporting to you.'
        }
      >
        {firm && (
          <Button icon={Plus} variant="primary" onClick={() => open({ type: 'memberNew' })}>
            Add member
          </Button>
        )}
      </Heading>
      {firm && (
        <section className="card">
          <Capacity org={org!} />
        </section>
      )}
      <section className="card">
        <div className="toolbar">
          <SearchBox value={query} set={set} placeholder="Search team…" />
          {firm && (
            <>
              <Select
                label="Role"
                options={[['', 'All roles'], 'Manager', 'Sales Executive']}
                value={role}
                set={setRole}
              />
              <Select
                label="Reports to"
                value={manager}
                set={setManager}
                options={[
                  ['', 'All managers'],
                  ['direct', 'Direct to firm'],
                  ...team.filter((t) => t.role === 'Manager').map((t) => [t.id, t.name] as Option),
                ]}
              />
            </>
          )}
        </div>
        {!members.length ? (
          <Empty
            title="No team members found"
            text={
              firm
                ? 'Clear the filters or add a member to your team.'
                : 'The firm can assign sales executives to your team.'
            }
          />
        ) : (
          <div className="tableWrap teamTable">
            <table>
              <thead>
                <tr>
                  <th>Team member</th>
                  <th>Role</th>
                  <th>Reports to</th>
                  <th>Leads</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} onClick={() => open({ type: 'details', id: m.id })}>
                    <td>
                      <button className="textBtn">
                        <Person user={m} sub={m.email} />
                      </button>
                    </td>
                    <td>{m.role}</td>
                    <td>{who(m.manager)?.name || 'Firm'}</td>
                    <td>
                      {leads.filter((l) => l.owner === m.id || who(l.owner)?.manager === m.id).length}
                    </td>
                    <td>
                      <Badge value={m.active ? 'Active' : 'Inactive'} />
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
export function MemberDetails({ member: m }: { member: User }) {
  const { firm, org, team, leads, go, user, who, open, commit, db } = useApp()
  const reps = team.filter((t) => t.manager === m.id)
  const own = leads.filter((l) => l.owner === m.id)
  const [total, won, pending, converted] = stats(
    leads.filter((l) => l.owner === m.id || who(l.owner)?.manager === m.id),
  )
  const max = m.role === 'Manager' ? org!.managers : org!.sales
  const full = !m.active && usage(db, m.firm, m.role) >= max
  function toggle() {
    open({
      type: 'confirm',
      title: m.active ? 'Deactivate member?' : 'Reactivate member?',
      message: m.active
        ? 'This will block access for ' +
          m.name +
          '. Their leads and direct reports will move to the firm.'
        : 'Restore access for ' + m.name + ' and use one seat.',
      ok: m.active ? 'Deactivate' : 'Reactivate',
      danger: m.active,
      run: () =>
        commit((next) => {
          replaceById(next.users, { ...m, active: !m.active })
          if (m.active) {
            next.users.forEach((u) => {
              if (u.manager === m.id) u.manager = ''
            })
            next.leads.forEach((l) => {
              if (l.owner === m.id) l.owner = user.id
            })
          }
          record(next, user, m.active ? 'Deactivated a member' : 'Reactivated a member', m.name)
        }, 'Member access updated'),
    })
  }
  return (
    <Modal title="Member details">
      <div className="modalBody stack">
        <div className="between">
          <Person size={44} user={m} sub={m.role} />
          <Badge value={m.active ? 'Active' : 'Inactive'} />
        </div>
        <div className="facts">
          <div>
            <small>Email</small>
            {m.email}
          </div>
          <div>
            <small>Reports to</small>
            {who(m.manager)?.name || 'Firm'}
          </div>
        </div>
        <h3>{m.role === 'Manager' ? 'Team performance' : 'Performance'} · All time</h3>
        <div className="facts">
          <div>
            <small>Leads</small>
            {total}
          </div>
          <div>
            <small>Converted</small>
            {won}
          </div>
          <div>
            <small>Follow-ups</small>
            {pending}
          </div>
          <div>
            <small>Conversion rate</small>
            {converted}%
          </div>
        </div>
        {!!reps.length && (
          <div>
            <PanelTop title="Direct reports" />
            {reps.map((r) => (
              <button key={r.id} className="picker" onClick={() => open({ type: 'details', id: r.id })}>
                <Person user={r} />
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        )}
        {full && (
          <p>All seats for this role are in use or disabled. Update capacity before reactivating.</p>
        )}
        <div className="actions wrap">
          <Button variant="primary" onClick={() => go('Leads', { owner: m.id })}>
            Own leads ({own.length})
          </Button>
          {firm && (
            <>
              <Button icon={SquarePen} onClick={() => open({ type: 'member', id: m.id })}>
                Edit member
              </Button>
              <Button disabled={full} icon={m.active ? UserRoundX : UserRoundCheck} onClick={toggle}>
                {m.active ? 'Deactivate' : 'Reactivate'}
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
export function MemberForm({ member }: { member?: User }) {
  const { db, team, org, user, commit } = useApp()
  const [draft, set] = useState<User>(
    () =>
      member || {
        id: uid(),
        active: true,
        firm: user.firm,
        name: '',
        email: '',
        role: 'Sales Executive',
        manager: '',
      },
  )
  const [error, err] = useState('')
  const managers = team.filter((t) => t.role === 'Manager' && t.active)
  const max = draft.role === 'Manager' ? org!.managers : org!.sales
  const available = max - usage(db, user.firm, draft.role)
  function submit(e: FormEvent) {
    e.preventDefault()
    const m = { ...draft, name: draft.name.trim(), email: draft.email.trim().toLowerCase() }
    if (m.name.length < 2) return err('Enter a full name.')
    if (m.manager && !managers.some((t) => t.id === m.manager))
      return err('Select an active manager or choose Direct to firm.')
    if (db.users.some((t) => t.id !== m.id && t.email.toLowerCase() === m.email))
      return err('This email is already in use.')
    if (!member && available < 1) return err('All seats for this role are in use.')
    commit(
      (next) => {
        replaceById(next.users, m)
        record(
          next,
          user,
          member ? 'Updated a team member' : 'Added a team member',
          m.name + ' · ' + m.role,
        )
      },
      member ? 'Member updated' : 'Member added',
    )
  }
  return (
    <Modal title={member ? 'Edit member' : 'Add team member'} sub={org!.name}>
      <form onSubmit={submit}>
        <div className="modalBody formGrid">
          <Field title="Full name *" wide>
            <input
              data-focus
              maxLength={60}
              required
              value={draft.name}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
          </Field>
          <Field title="Work email *" wide>
            <input
              type="email"
              required
              value={draft.email}
              onChange={(e) => set({ ...draft, email: e.target.value })}
            />
          </Field>
          <Field
            title="Role"
            wide
            hint={
              !member
                ? max
                  ? available + ' of ' + max + ' seats available'
                  : 'This role is disabled for your plan.'
                : undefined
            }
          >
            <Select
              label="Role"
              disabled={!!member}
              options={['Sales Executive', 'Manager']}
              value={draft.role}
              set={(role) => set({ ...draft, role: role as Role, manager: '' })}
            />
          </Field>
          {draft.role === 'Sales Executive' && (
            <Field title="Reports to" wide>
              <Select
                label="Reports to"
                value={draft.manager}
                set={(manager) => set({ ...draft, manager })}
                options={[['', 'Direct to firm'], ...managers.map((t) => [t.id, t.name] as Option)]}
              />
            </Field>
          )}
          <ErrorText
            error={
              error ||
              (!member && available < 1
                ? 'No seats available. Contact the super admin to increase capacity.'
                : '')
            }
          />
        </div>
        <FormActions ok={member ? 'Save changes' : 'Add member'} disabled={!member && available < 1} />
      </form>
    </Modal>
  )
}
