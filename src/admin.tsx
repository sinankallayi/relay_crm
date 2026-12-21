import { useEffect, useState, type FormEvent } from 'react'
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
import { cost, dateText, day, rupees, uid, type Firm, type User } from './model'
import {
  ApiError,
  createAdminFirm,
  downloadAdminFirmsCsv,
  fetchAdminFirm,
  fetchAdminFirms,
  fetchAdminOverview,
  fetchAdminSubscriptionReport,
  setAdminFirmAccess,
  updateAdminFirm,
  type AdminMetrics,
  type SubscriptionTierBreakdown,
} from './api'
import {
  Badge,
  Button,
  Empty,
  ErrorText,
  Field,
  FormActions,
  Heading,
  Modal,
  Pager,
  PanelTop,
  Person,
  SearchBox,
  Select,
} from './ui'
import { Capacity, usage } from './team'

export function AdminPage() {
  const { db, open, go, page, filters, toast, syncFirms, dataRevision } = useApp()
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [status, setStatus] = useState(filters.firmStatus || '')
  const [pageIndex, setPageIndex] = useState(0)
  const [firms, setFirms] = useState<Firm[]>([])
  const [totalFirmsCount, setTotalFirmsCount] = useState(0)
  const [pageSize, setPageSize] = useState(20)
  const [metrics, setMetrics] = useState<AdminMetrics>({
    totalFirms: 0,
    activeFirms: 0,
    purchasedSeats: 0,
    monthlyRevenueInr: 0,
  })
  const [tiers, setTiers] = useState<SubscriptionTierBreakdown[]>([
    { label: 'Managers', seatCount: 0, unitPriceInr: 5000, subtotalInr: 0, sharePercent: 0 },
    { label: 'Sales Executives', seatCount: 0, unitPriceInr: 2000, subtotalInr: 0, sharePercent: 0 },
  ])
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)

  const dash = page === 'Dashboard'
  const report = page === 'Reports'

  useEffect(() => {
    setStatus(filters.firmStatus || '')
    setPageIndex(0)
  }, [filters.firmStatus, page])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim())
      setPageIndex(0)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    setLoading(true)
    async function load() {
      try {
        if (dash) {
          const res = await fetchAdminOverview()
          if (!active) return
          setMetrics(res.metrics)
          setFirms(res.recentFirms)
          setTotalFirmsCount(res.recentFirms.length)
          syncFirms(res.recentFirms)
        } else if (report) {
          const res = await fetchAdminSubscriptionReport({
            query: debouncedQuery || undefined,
            status: status || undefined,
          })
          if (!active) return
          setMetrics(res.metrics)
          setTiers(res.tiers)
          setFirms(res.firms)
          setTotalFirmsCount(res.firms.length)
          syncFirms(res.firms)
        } else {
          const res = await fetchAdminFirms({
            query: debouncedQuery || undefined,
            status: status || undefined,
            page: pageIndex + 1,
            limit: 20,
          })
          if (!active) return
          setFirms(res.items)
          setTotalFirmsCount(res.total)
          setPageSize(res.pageSize || 20)
          syncFirms(res.items)
        }
      } catch (e) {
        if (active && e instanceof ApiError) toast(e.message, true)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [dash, report, debouncedQuery, status, pageIndex, dataRevision, syncFirms, toast])

  const cards = [
    { name: 'Total firms', value: metrics.totalFirms, icon: Building2, color: 'teal' },
    { name: 'Active firms', value: metrics.activeFirms, icon: ShieldCheck, color: 'blue' },
    { name: 'Purchased seats', value: metrics.purchasedSeats, icon: UsersRound, color: 'purple' },
    {
      name: 'Monthly revenue',
      value: rupees(metrics.monthlyRevenueInr),
      icon: CreditCard,
      color: 'orange',
    },
  ]

  async function download() {
    setExporting(true)
    try {
      await downloadAdminFirmsCsv({
        query: query.trim() || undefined,
        status: status || undefined,
      })
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Unable to export CSV.', true)
    } finally {
      setExporting(false)
    }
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
          <Button icon={Download} disabled={exporting} onClick={download}>
            {exporting ? 'Exporting…' : 'Export CSV'}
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
          {tiers.map((tier) => (
            <div key={tier.label} className="planRow">
              <div className="between">
                <span>
                  {tier.label} · {tier.seatCount} × {rupees(tier.unitPriceInr)}
                </span>
                <strong>{rupees(tier.subtotalInr)}</strong>
              </div>
              <div className="progress">
                <span style={{ width: Math.min(100, Math.max(0, tier.sharePercent)) + '%' }} />
              </div>
            </div>
          ))}
        </section>
      )}
      <section className="card">
        {dash ? (
          <PanelTop title="Recent firms" more="View all firms" action={() => go('Firms')} />
        ) : (
          <div className="toolbar">
            <SearchBox value={query} set={setQuery} placeholder="Search firms…" />
            <Select
              label="Access"
              value={status}
              set={(next) => {
                setStatus(next)
                setPageIndex(0)
              }}
              options={[['', 'All statuses'], 'Active', 'Suspended']}
            />
          </div>
        )}
        {!firms.length ? (
          <Empty
            title={loading ? 'Loading firms…' : 'No firms found'}
            text={
              loading
                ? 'Fetching the latest firm accounts from Relay.'
                : query || status
                  ? 'Try a different search or change your filters.'
                  : 'Add your first firm to configure seats and access.'
            }
          />
        ) : (
          <>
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
                  {firms.slice(0, dash ? 6 : undefined).map((f) => {
                    const mgrUsed = f.managersUsed ?? usage(db, f.id, 'Manager')
                    const salesUsed = f.salesUsed ?? usage(db, f.id, 'Sales Executive')
                    return (
                      <tr key={f.id} onClick={() => open({ type: 'firm', id: f.id })}>
                        <td>
                          <button className="textBtn">
                            <Person name={f.name} sub={'Since ' + dateText(f.created, true)} />
                          </button>
                        </td>
                        <td>{f.managers ? mgrUsed + ' / ' + f.managers : 'Disabled'}</td>
                        <td>
                          {salesUsed} / {f.sales}
                        </td>
                        <td>{rupees(cost(f))}</td>
                        <td>
                          <Badge value={f.active ? 'Active' : 'Suspended'} />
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
            {!dash && !report && totalFirmsCount > pageSize && (
              <Pager total={totalFirmsCount} index={pageIndex} set={setPageIndex} size={pageSize} />
            )}
          </>
        )}
      </section>
    </>
  )
}

export function FirmDetails({ firmId, initial }: { firmId: string; initial?: Firm }) {
  const { db, open, toast, syncFirms, refreshWorkspace } = useApp()
  const [org, setOrg] = useState<Firm | undefined>(
    () => initial || db.firms.find((f) => f.id === firmId),
  )
  const [loading, setLoading] = useState(!org)

  useEffect(() => {
    let active = true
    fetchAdminFirm(firmId)
      .then((fresh) => {
        if (!active) return
        setOrg(fresh)
        syncFirms([fresh])
      })
      .catch((e) => {
        if (active && !org && e instanceof ApiError) toast(e.message, true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [firmId, syncFirms, toast])

  if (!org) {
    return (
      <Modal title={loading ? 'Loading firm…' : 'Record unavailable'} big>
        <p className="modalBody">
          {loading
            ? 'Loading firm details and live seat capacity…'
            : 'This firm is no longer available in your workspace.'}
        </p>
      </Modal>
    )
  }

  const owner = org.owner || db.users.find((u) => u.firm === org.id && u.role === 'Firm')

  function toggle() {
    if (!org) return
    const nextActive = !org.active
    open({
      type: 'confirm',
      title: org.active ? 'Suspend firm access?' : 'Restore firm access?',
      message: org.active
        ? 'All accounts at ' + org.name + ' will lose access. Their records will be preserved.'
        : 'All active accounts at ' + org.name + ' will regain access.',
      ok: org.active ? 'Suspend' : 'Restore',
      danger: org.active,
      run: async () => {
        try {
          const updated = await setAdminFirmAccess(org.id, nextActive)
          syncFirms([updated])
          await refreshWorkspace()
          open(null)
          toast('Firm access updated')
        } catch (e) {
          toast(e instanceof ApiError ? e.message : 'Unable to update firm access.', true)
        }
      },
    })
  }

  return (
    <Modal title={org.name} sub={'Created on ' + dateText(org.created, true)} big>
      <div className="modalBody stack">
        <div className="between">
          <Person user={owner} name={owner?.name || org.name} sub={owner?.email} />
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

export function FirmForm({ firmId, org: initialOrg }: { firmId?: string; org?: Firm }) {
  const { db, open, toast, syncFirms, refreshWorkspace } = useApp()
  const existing = initialOrg || (firmId ? db.firms.find((f) => f.id === firmId) : undefined)
  const [draft, set] = useState<Firm>(
    () => existing || { id: uid(), name: '', active: true, created: day(), managers: 0, sales: 5 },
  )
  const [owner, edit] = useState<User>(
    () =>
      existing?.owner ||
      (existing ? db.users.find((u) => u.firm === existing.id && u.role === 'Firm') : undefined) || {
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
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!firmId) return
    let active = true
    fetchAdminFirm(firmId)
      .then((fresh) => {
        if (!active) return
        set(fresh)
        if (fresh.owner) edit(fresh.owner)
        syncFirms([fresh])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [firmId, syncFirms])

  const minManagers = draft.managersUsed ?? usage(db, draft.id, 'Manager')
  const minSales = Math.max(1, draft.salesUsed ?? usage(db, draft.id, 'Sales Executive'))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const cleanName = draft.name.trim()
    const cleanContact = owner.name.trim()
    const cleanEmail = owner.email.toLowerCase().trim()

    if (cleanName.length < 2 || cleanContact.length < 2) {
      err('Enter a firm name and a contact name.')
      return
    }
    if (draft.managers < minManagers || draft.sales < minSales) {
      err('Capacity cannot be lower than the number of active users.')
      return
    }
    err('')
    setSaving(true)
    try {
      const payload = {
        name: cleanName,
        contactName: cleanContact,
        accountEmail: cleanEmail,
        managerSeats: draft.managers,
        salesSeats: draft.sales,
      }
      const saved =
        firmId || existing
          ? await updateAdminFirm(firmId || existing!.id, payload)
          : await createAdminFirm(payload)
      const enriched: Firm = {
        ...saved,
        owner: saved.owner || {
          ...owner,
          firm: saved.id,
          name: cleanContact,
          email: cleanEmail,
        },
      }
      syncFirms([enriched])
      await refreshWorkspace()
      toast(firmId || existing ? 'Firm updated' : 'Firm created')
      open({ type: 'firm', id: enriched.id })
    } catch (e) {
      err(e instanceof ApiError ? e.message : 'Unable to save firm.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={firmId || existing ? 'Edit firm' : 'Add firm'}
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
            <h2>{rupees(draft.managers * 5000 + draft.sales * 2000)}</h2>
          </div>
          <ErrorText error={error} />
        </div>
        <FormActions
          ok={saving ? 'Saving…' : firmId || existing ? 'Save changes' : 'Create firm'}
          disabled={saving}
        />
      </form>
    </Modal>
  )
}
