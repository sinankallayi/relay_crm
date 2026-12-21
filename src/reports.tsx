import { useEffect, useState } from 'react'
import {
  Activity as ActivityIcon,
  CalendarClock,
  ChevronRight,
  Download,
  UserRoundPlus,
} from 'lucide-react'
import { useApp } from './context'
import { day, exportCsv, relativeDate, short, stats, type Entry } from './model'
import { ApiError, fetchAdminActivity } from './api'
import { Breakdown, Metrics, Period, Trend } from './charts'
import { AddLead, OwnerFilter, Recent } from './leads'
import { Button, Empty, Heading, Pager, PanelTop, Person, SearchBox, Select } from './ui'

export function Timeline({ rows, compact = false }: { rows: Entry[]; compact?: boolean }) {
  const { open, who } = useApp()
  if (!rows.length) return <Empty title="No activity yet" text="Updates will appear here as you work." />
  return (
    <div className={'timeline ' + (compact ? 'compact' : '')}>
      {rows.map((e) => {
        const when = new Date(e.at)
        const Icon = e.action.includes('follow-up')
          ? CalendarClock
          : e.action.includes('Added')
            ? UserRoundPlus
            : ActivityIcon
        const allowed = e.lead && !compact
        const content = (
          <>
            <span className="iconTile">
              <Icon size={17} />
            </span>
            <span className="eventText">
              <strong>{e.action}</strong>
              <span>{e.note}</span>
              <small>
                {e.actorName || who(e.actor)?.name || 'Relay'} · {relativeDate(short(when))},{' '}
                {when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
              </small>
            </span>
            {allowed && <ChevronRight size={16} />}
          </>
        )
        return allowed ? (
          <button className="event" key={e.id} onClick={() => open({ type: 'lead', id: e.lead! })}>
            {content}
          </button>
        ) : (
          <div key={e.id} className="event">
            {content}
          </div>
        )
      })}
    </div>
  )
}
export function Activity() {
  const { events, who, admin, toast, dataRevision } = useApp()
  const [owner, o] = useState('')
  const [query, q] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [index, i] = useState(0)
  const [kind, k] = useState('')
  const [adminItems, setAdminItems] = useState<Entry[]>([])
  const [adminActions, setAdminActions] = useState<string[]>([])
  const [adminTotal, setAdminTotal] = useState(0)
  const [adminPageSize, setAdminPageSize] = useState(10)

  useEffect(() => {
    if (!admin) return
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 180)
    return () => window.clearTimeout(timer)
  }, [admin, query])

  useEffect(() => {
    if (!admin) return
    let active = true
    fetchAdminActivity({
      query: debouncedQuery || undefined,
      action: kind || undefined,
      page: index + 1,
      limit: 10,
    })
      .then((res) => {
        if (!active) return
        setAdminItems(res.items)
        setAdminTotal(res.total)
        setAdminPageSize(res.pageSize || 10)
        setAdminActions((prev) => [...new Set([...prev, ...res.actionTypes])])
      })
      .catch((e) => {
        if (active && e instanceof ApiError) toast(e.message, true)
      })
    return () => {
      active = false
    }
  }, [admin, debouncedQuery, kind, index, dataRevision, toast])

  const result = admin
    ? adminItems
    : events.filter(
        (e) =>
          (!owner || e.actor === owner) &&
          (!kind || e.action === kind) &&
          (e.action + ' ' + e.note + ' ' + (e.actorName || who(e.actor)?.name || ''))
            .toLowerCase()
            .includes(query.toLowerCase()),
      )
  const totalCount = admin ? adminTotal : result.length
  const size = admin ? adminPageSize : 10
  const page = Math.min(index, Math.max(0, Math.ceil(totalCount / size) - 1))
  const visibleRows = admin ? adminItems : result.slice(page * size, page * size + size)
  const actionOptions = admin ? adminActions : [...new Set(events.map((e) => e.action))]

  return (
    <>
      <Heading
        title="Activity"
        sub={
          admin
            ? 'Account and access changes across firms.'
            : 'A timeline of lead updates, conversations and follow-ups.'
        }
      />
      <section className="card">
        <div className="toolbar">
          <SearchBox
            value={query}
            set={(v) => {
              q(v)
              i(0)
            }}
            placeholder="Search activity…"
          />
          {!admin && (
            <OwnerFilter
              value={owner}
              set={(v) => {
                o(v)
                i(0)
              }}
            />
          )}
          <Select
            label="Activity type"
            value={kind}
            set={(v) => {
              k(v)
              i(0)
            }}
            options={[['', 'All activities'], ...actionOptions]}
          />
        </div>
        <Timeline rows={visibleRows} />
        <Pager total={totalCount} index={page} set={i} size={size} />
      </section>
    </>
  )
}
export function Dashboard() {
  const { leads, user, manager } = useApp()
  const [days, set] = useState(30)
  const startDate = day(1 - days)
  const rows = leads.filter((l) => l.created >= startDate)
  return (
    <>
      <Heading
        title="Dashboard"
        sub={
          'Welcome back, ' +
          user.name.split(' ')[0] +
          '. Here’s ' +
          (manager ? 'your team’s' : 'your') +
          ' sales overview.'
        }
      >
        <Period days={days} set={set} />
        <AddLead />
      </Heading>
      <Metrics leads={leads} days={days} />
      <div className="charts">
        <Trend key={days} leads={rows} days={days} />
        <Breakdown leads={rows} days={days} />
      </div>
      <Recent rows={rows} days={days} />
    </>
  )
}
export function Reports() {
  const { leads, team, user, go, firm, who, open } = useApp()
  const [days, set] = useState(30),
    [owner, o] = useState('')
  const selected = leads.filter((l) => !owner || l.owner === owner)
  const startDate = day(1 - days)
  const rows = selected.filter((l) => l.created >= startDate)
  const metrics = team
    .filter((u) => !owner || u.id === owner)
    .map((u) => {
      const own = rows.filter((l) => l.owner === u.id)
      return { u, values: stats(own) }
    })
    .sort((a, b) => b.values[1] - a.values[1])
  const managers = team.filter((u) => u.role === 'Manager' && u.active)
  function download() {
    exportCsv('performance', [
      [
        'Team member',
        'Role',
        'Reports to',
        'Leads',
        'Converted',
        'Pending follow-ups',
        'Conversion rate (%)',
      ],
      ...metrics.map((m) => [m.u.name, m.u.role, who(m.u.manager)?.name || 'Firm', ...m.values]),
    ])
  }
  return (
    <>
      <Heading title="Reports" sub="Results for leads created in the selected period.">
        <Period days={days} set={set} />
        <Button icon={Download} variant="primary" onClick={download}>
          Export CSV
        </Button>
      </Heading>
      <Metrics leads={selected} days={days} owner={owner} />
      {user.role !== 'Sales Executive' && (
        <section className="card">
          <PanelTop title="Team performance">
            <OwnerFilter value={owner} set={o} />
          </PanelTop>
          <div className="tableWrap reportTable">
            <table>
              <thead>
                <tr>
                  <th>Lead owner</th>
                  <th>Leads</th>
                  <th>Converted</th>
                  <th>Pending</th>
                  <th>Conversion rate</th>
                </tr>
              </thead>
              <tbody>
                {metrics.map(({ u, values: v }) => (
                  <tr key={u.id} onClick={() => go('Leads', { owner: u.id, period: days })}>
                    <td>
                      <button className="textBtn">
                        <Person user={u} sub={u.role} />
                      </button>
                    </td>
                    <td>{v[0]}</td>
                    <td>{v[1]}</td>
                    <td>{v[2]}</td>
                    <td>
                      <div className="rate">
                        <div className="progress">
                          <span style={{ width: v[3] + '%' }} />
                        </div>
                        {v[3]}%
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {firm && !owner && !!managers.length && (
        <section className="card padding">
          <h2>Performance by manager</h2>
          {managers.map((m) => {
            const [total, won, , rate] = stats(
              rows.filter((l) => l.owner === m.id || who(l.owner)?.manager === m.id),
            )
            return (
              <button key={m.id} className="picker" onClick={() => open({ type: 'details', id: m.id })}>
                <Person user={m} sub={won + ' of ' + total + ' leads converted'} />
                <strong>{rate}%</strong>
              </button>
            )
          })}
        </section>
      )}
      <div className="charts">
        <Trend key={days} leads={rows} days={days} />
        <Breakdown leads={rows} days={days} owner={owner} />
      </div>
    </>
  )
}
