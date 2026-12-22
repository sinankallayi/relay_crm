import { useState, type FormEvent } from 'react'
import {
  Building2,
  ChevronRight,
  ContactRound,
  MapPin,
  Plus,
  SquarePen,
  Power,
  UsersRound,
} from 'lucide-react'
import { useApp } from './context'
import { dateText, day, stats, uid, type Branch } from './model'
import { ApiError, createCrmBranch, setCrmBranchAccess, updateCrmBranch } from './api'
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

export function BranchFilter({ value, set }: { value: string; set: (v: string) => void }) {
  const { admin, firm, branches } = useApp()
  if (admin || !branches.length || (!firm && branches.length < 2)) return null
  const options: Option[] = [
    ['', 'All branches'],
    ...branches.map((b) => [b.id, b.name + (b.active ? '' : ' (inactive)')] as Option),
  ]
  return <Select label="Branch" icon={MapPin} value={value} set={set} options={options} />
}

export function Branches() {
  const { branches, team, leads, user, open, go } = useApp()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')

  const filtered = branches.filter(
    (b) =>
      (!status || b.active === (status === 'Active')) &&
      (b.name + ' ' + b.city + ' ' + b.phone + ' ' + b.address)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )

  const activeCount = branches.filter((b) => b.active).length
  const assignedMembers = team.filter((u) => u.id !== user.id && u.active && !!u.branch).length
  const assignedLeads = leads.filter((l) => !!l.branch).length

  const cards = [
    { name: 'Total branches', value: branches.length, icon: MapPin, color: 'teal', filter: '' },
    { name: 'Active branches', value: activeCount, icon: Building2, color: 'blue', filter: 'Active' },
    {
      name: 'Branch members',
      value: assignedMembers,
      icon: UsersRound,
      color: 'purple',
      page: 'Team' as const,
    },
    {
      name: 'Branch leads',
      value: assignedLeads,
      icon: ContactRound,
      color: 'orange',
      page: 'Leads' as const,
    },
  ]

  return (
    <>
      <Heading
        title="Branches"
        sub="Manage your firm’s branches, location teams and branch-wise pipeline."
      >
        <Button icon={Plus} variant="primary" onClick={() => open({ type: 'branchNew' })}>
          Add branch
        </Button>
      </Heading>

      <div className="metrics">
        {cards.map((c) => {
          const Icon = c.icon
          return (
            <button
              key={c.name}
              className={'card metric adminMetric ' + c.color}
              onClick={() => (c.page ? go(c.page) : setStatus(c.filter || ''))}
            >
              <span className="metricLabel">
                <span className="iconTile">
                  <Icon size={18} />
                </span>
                {c.name}
              </span>
              <span className="metricValue">{c.value}</span>
            </button>
          )
        })}
      </div>

      <section className="card">
        <div className="toolbar">
          <SearchBox value={query} set={setQuery} placeholder="Search branches…" />
          <Select
            label="Status"
            value={status}
            set={setStatus}
            options={[['', 'All statuses'], 'Active', 'Inactive']}
          />
          {(query || status) && (
            <button
              className="link"
              onClick={() => {
                setQuery('')
                setStatus('')
              }}
            >
              Clear filters
            </button>
          )}
        </div>

        {!filtered.length ? (
          <Empty
            icon={MapPin}
            title={branches.length ? 'No matching branches' : 'No branches yet'}
            text={
              branches.length
                ? 'Try changing your search or status filter.'
                : 'Add your firm’s branches to organize managers, sales executives and leads branch-wise.'
            }
          >
            {!branches.length && (
              <Button icon={Plus} variant="primary" onClick={() => open({ type: 'branchNew' })}>
                Add branch
              </Button>
            )}
          </Empty>
        ) : (
          <div className="tableWrap firmTable">
            <table>
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Team</th>
                  <th>Converted</th>
                  <th>Pipeline</th>
                  <th>Status</th>
                  <th>
                    <span className="srOnly">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => {
                  const memberCount = team.filter((u) => u.id !== user.id && u.branch === b.id).length
                  const branchLeads = leads.filter((l) => l.branch === b.id)
                  const [total, won, , rate] = stats(branchLeads)
                  const subtitle =
                    [b.city, b.phone].filter(Boolean).join(' · ') || 'Since ' + dateText(b.created, true)
                  return (
                    <tr key={b.id} onClick={() => open({ type: 'branch', id: b.id })}>
                      <td>
                        <button className="textBtn">
                          <Person name={b.name} sub={subtitle} />
                        </button>
                      </td>
                      <td>
                        {memberCount} {memberCount === 1 ? 'member' : 'members'}
                      </td>
                      <td>
                        {won} won ({rate}%)
                      </td>
                      <td>
                        {total} {total === 1 ? 'lead' : 'leads'}
                      </td>
                      <td>
                        <Badge value={b.active ? 'Active' : 'Inactive'} />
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

export function BranchDetails({ branch: b }: { branch: Branch }) {
  const { firm, user, team, leads, go, open, toast, refreshWorkspace } = useApp()
  const members = team.filter((u) => u.id !== user.id && u.branch === b.id)
  const mgrCount = members.filter((u) => u.role === 'Manager').length
  const salesCount = members.filter((u) => u.role === 'Sales Executive').length
  const branchLeads = leads.filter((l) => l.branch === b.id)
  const [total, won, pending, converted] = stats(branchLeads)

  function toggleAccess() {
    const nextActive = !b.active
    open({
      type: 'confirm',
      title: b.active ? 'Deactivate branch?' : 'Reactivate branch?',
      message: b.active
        ? 'New members and leads will no longer default to ' +
          b.name +
          '. Existing leads and team assignments are preserved.'
        : 'Restore ' + b.name + ' as an active branch for team members and leads.',
      ok: b.active ? 'Deactivate' : 'Reactivate',
      danger: b.active,
      run: async () => {
        try {
          await setCrmBranchAccess(user.firm, b.id, nextActive)
          await refreshWorkspace()
          open({ type: 'branch', id: b.id })
          toast(nextActive ? 'Branch reactivated' : 'Branch deactivated')
        } catch (e) {
          toast(e instanceof ApiError ? e.message : 'Unable to update branch status.', true)
        }
      },
    })
  }

  return (
    <Modal
      title={b.name}
      sub={(b.city ? b.city + ' · ' : '') + 'Created on ' + dateText(b.created, true)}
      big
    >
      <div className="modalBody stack">
        <div className="between">
          <Person size={44} name={b.name} sub={b.address || b.city || 'Firm branch'} />
          <Badge value={b.active ? 'Active' : 'Inactive'} />
        </div>

        <div className="facts">
          <div>
            <small>City / Location</small>
            {b.city || '—'}
          </div>
          <div>
            <small>Branch phone</small>
            {b.phone || '—'}
          </div>
          <div>
            <small>Managers</small>
            {mgrCount}
          </div>
          <div>
            <small>Sales executives</small>
            {salesCount}
          </div>
        </div>

        <h3>Branch performance · All time</h3>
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

        {!!members.length && (
          <div>
            <PanelTop title={'Branch team (' + members.length + ')'} />
            {members.slice(0, 6).map((m) => (
              <button key={m.id} className="picker" onClick={() => open({ type: 'details', id: m.id })}>
                <Person user={m} sub={m.role + (m.active ? '' : ' · Inactive')} />
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        )}

        <div className="actions wrap">
          <Button variant="primary" onClick={() => go('Leads', { branch: b.id })}>
            Branch leads ({total})
          </Button>
          <Button onClick={() => go('Team', { branch: b.id })}>Branch team ({members.length})</Button>
          {firm && (
            <>
              <Button icon={SquarePen} onClick={() => open({ type: 'editBranch', id: b.id })}>
                Edit branch
              </Button>
              <Button icon={Power} onClick={toggleAccess}>
                {b.active ? 'Deactivate' : 'Reactivate'}
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}

export function BranchForm({ branch }: { branch?: Branch }) {
  const { user, org, branches, open, toast, refreshWorkspace } = useApp()
  const [draft, set] = useState<Branch>(
    () =>
      branch || {
        id: uid(),
        firm: user.firm,
        name: '',
        city: '',
        phone: '',
        address: '',
        active: true,
        created: day(),
      },
  )
  const [error, err] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const cleanName = draft.name.trim()
    const cleanCity = draft.city.trim()
    const cleanPhone = draft.phone.trim()
    const cleanAddress = draft.address.trim()

    if (cleanName.length < 2) return err('Enter a branch name.')
    if (cleanCity.length < 2) return err('Enter the branch city or location.')
    if (
      cleanPhone &&
      (!/^\+?[\d ()-]+$/.test(cleanPhone) || !/^\d{7,15}$/.test(cleanPhone.replace(/\D/g, '')))
    ) {
      return err('Enter a valid phone number with 7 to 15 digits.')
    }
    if (branches.some((b) => b.id !== draft.id && b.name.toLowerCase() === cleanName.toLowerCase())) {
      return err('A branch with this name already exists.')
    }

    err('')
    setSaving(true)
    try {
      const payload = {
        firmId: user.firm,
        name: cleanName,
        city: cleanCity,
        phone: cleanPhone,
        address: cleanAddress,
      }
      const saved = branch ? await updateCrmBranch(branch.id, payload) : await createCrmBranch(payload)
      await refreshWorkspace()
      toast(branch ? 'Branch updated' : 'Branch created')
      open({ type: 'branch', id: saved.id })
    } catch (e) {
      err(e instanceof ApiError ? e.message : 'Unable to save branch.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={branch ? 'Edit branch' : 'Add branch'}
      sub={org?.name || 'Configure your branch location details.'}
      big
    >
      <form onSubmit={submit}>
        <div className="modalBody formGrid">
          <Field title="Branch name *">
            <input
              data-focus
              required
              maxLength={65}
              placeholder="e.g. Calicut Main Branch"
              value={draft.name}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
          </Field>
          <Field title="City / Location *">
            <input
              required
              maxLength={60}
              placeholder="e.g. Kozhikode"
              value={draft.city}
              onChange={(e) => set({ ...draft, city: e.target.value })}
            />
          </Field>
          <Field title="Branch phone" wide>
            <input
              type="tel"
              maxLength={24}
              placeholder="+91 98765 43210"
              value={draft.phone}
              onChange={(e) => set({ ...draft, phone: e.target.value })}
            />
          </Field>
          <Field title="Address" wide>
            <input
              maxLength={180}
              placeholder="Street, landmark or area"
              value={draft.address}
              onChange={(e) => set({ ...draft, address: e.target.value })}
            />
          </Field>
          <ErrorText error={error} />
        </div>
        <FormActions
          ok={saving ? 'Saving…' : branch ? 'Save changes' : 'Create branch'}
          disabled={saving}
        />
      </form>
    </Modal>
  )
}
