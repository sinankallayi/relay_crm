import { useEffect, useState, type FormEvent } from 'react'
import { ChevronRight, Plus, SquarePen, UserRoundCheck, UserRoundX } from 'lucide-react'
import { matchBranch, useApp } from './context'
import { cost, rupees, stats, uid, type Data, type Firm, type Role, type User } from './model'
import { ApiError, createCrmTeamMember, setCrmTeamMemberAccess, updateCrmTeamMember } from './api'
import { BranchFilter } from './branches'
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

export function usage(db: Data, id: string, role: Role, firmObj?: Firm) {
  const localMembers = db.users.filter(
    (u) => u.firm === id && (u.role === 'Manager' || u.role === 'Sales Executive'),
  )
  if (localMembers.length > 0) {
    return db.users.filter((u) => u.firm === id && u.role === role && u.active).length
  }
  const f = firmObj || db.firms.find((row) => row.id === id)
  if (role === 'Manager' && typeof f?.managersUsed === 'number') return f.managersUsed
  if (role === 'Sales Executive' && typeof f?.salesUsed === 'number') return f.salesUsed
  return 0
}
export function Capacity({ org }: { org: Firm }) {
  const { db } = useApp()
  return (
    <div className="capacity">
      {(['Manager', 'Sales Executive'] as const).map((r) => {
        const n = usage(db, org.id, r, org),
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
  const { team, user, firm, org, leads, who, branchName, filters, open } = useApp()
  const [query, set] = useState('')
  const [role, setRole] = useState('')
  const [manager, setManager] = useState('')
  const [branch, setBranch] = useState(filters.branch || '')

  useEffect(() => {
    setBranch(filters.branch || '')
  }, [filters.branch])

  const members = team.filter(
    (u) =>
      u.id !== user.id &&
      (!role || role === u.role) &&
      matchBranch(u.branch, branch) &&
      (!manager ||
        manager === u.manager ||
        (manager === 'direct' && u.role === 'Sales Executive' && !u.manager)) &&
      (u.name + ' ' + u.email + ' ' + branchName(u.branch)).toLowerCase().includes(query.toLowerCase()),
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
          <BranchFilter value={branch} set={setBranch} />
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
                {members.map((m) => {
                  const bLabel = branchName(m.branch)
                  return (
                    <tr key={m.id} onClick={() => open({ type: 'details', id: m.id })}>
                      <td>
                        <button className="textBtn">
                          <Person user={m} sub={(bLabel ? bLabel + ' · ' : '') + m.email} />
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
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
export function MemberDetails({ member: m }: { member: User }) {
  const { firm, org, team, leads, go, who, branchName, open, toast, refreshWorkspace, db } = useApp()
  const reps = team.filter((t) => t.manager === m.id)
  const own = leads.filter((l) => l.owner === m.id)
  const [total, won, pending, converted] = stats(
    leads.filter((l) => l.owner === m.id || who(l.owner)?.manager === m.id),
  )
  const max = (m.role === 'Manager' ? org?.managers : org?.sales) ?? 0
  const full = !m.active && usage(db, m.firm, m.role, org) >= max
  function toggle() {
    const nextActive = !m.active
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
      run: async () => {
        try {
          await setCrmTeamMemberAccess(m.id, nextActive)
          await refreshWorkspace()
          open(null)
          toast('Member access updated')
        } catch (e) {
          toast(e instanceof ApiError ? e.message : 'Unable to update member access.', true)
        }
      },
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
          {!!branchName(m.branch) && (
            <div>
              <small>Branch</small>
              {branchName(m.branch)}
            </div>
          )}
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
        {firm && full && (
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
  const { db, team, branches, org, user, open, toast, refreshWorkspace } = useApp()
  const activeBranches = branches.filter((b) => b.active)
  const [draft, set] = useState<User>(
    () =>
      member || {
        id: uid(),
        active: true,
        firm: user.firm,
        branch: activeBranches[0]?.id || '',
        name: '',
        email: '',
        role: 'Sales Executive',
        manager: '',
      },
  )
  const [error, err] = useState('')
  const [saving, setSaving] = useState(false)
  const managers = team.filter((t) => t.role === 'Manager' && t.active)
  const branchChoices = branches.filter((b) => b.active || b.id === draft.branch)
  const max = draft.role === 'Manager' ? org!.managers : org!.sales
  const available = max - usage(db, user.firm, draft.role, org)
  async function submit(e: FormEvent) {
    e.preventDefault()
    const cleanName = draft.name.trim()
    const cleanEmail = draft.email.trim().toLowerCase()
    if (cleanName.length < 2) return err('Enter a full name.')
    if (draft.manager && !managers.some((t) => t.id === draft.manager))
      return err('Select an active manager or choose Direct to firm.')
    if (!member && available < 1) return err('All seats for this role are in use.')
    err('')
    setSaving(true)
    try {
      const selectedBranch = draft.branch || branchChoices[0]?.id || ''
      if (member) {
        await updateCrmTeamMember(member.id, {
          firmId: user.firm,
          name: cleanName,
          email: cleanEmail,
          role: draft.role,
          managerId: draft.role === 'Sales Executive' ? draft.manager : '',
          branchId: selectedBranch,
        })
      } else {
        await createCrmTeamMember({
          firmId: user.firm,
          name: cleanName,
          email: cleanEmail,
          role: draft.role,
          managerId: draft.role === 'Sales Executive' ? draft.manager : '',
          branchId: selectedBranch,
        })
      }
      await refreshWorkspace()
      open(null)
      toast(member ? 'Member updated' : 'Member added')
    } catch (e) {
      err(e instanceof ApiError ? e.message : 'Unable to save team member.')
    } finally {
      setSaving(false)
    }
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
                set={(managerId) => {
                  const mgr = managers.find((t) => t.id === managerId)
                  set({
                    ...draft,
                    manager: managerId,
                    branch: mgr?.branch || draft.branch || branchChoices[0]?.id || '',
                  })
                }}
                options={[['', 'Direct to firm'], ...managers.map((t) => [t.id, t.name] as Option)]}
              />
            </Field>
          )}
          {!!branchChoices.length && (
            <Field title="Branch" wide>
              <Select
                label="Branch"
                value={draft.branch || branchChoices[0]?.id || ''}
                set={(branch) => set({ ...draft, branch })}
                options={branchChoices.map(
                  (b) => [b.id, b.name + (b.city ? ' · ' + b.city : '')] as Option,
                )}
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
        <FormActions
          ok={saving ? 'Saving…' : member ? 'Save changes' : 'Add member'}
          disabled={saving || (!member && available < 1)}
        />
      </form>
    </Modal>
  )
}
