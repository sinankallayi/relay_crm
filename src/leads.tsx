import { useEffect, useState } from 'react'
import {
  ArrowDownUp,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  Mail,
  MessageCircle,
  NotebookPen,
  Phone,
  Plus,
  SquarePen,
  UsersRound,
} from 'lucide-react'
import { matchBranch, useApp } from './context'
import { BranchFilter } from './branches'
import {
  channels,
  closed,
  day,
  dueAt,
  exportCsv,
  relativeDate,
  sources,
  stages,
  timeText,
  type Lead,
} from './model'
import {
  Badge,
  Button,
  Empty,
  Heading,
  IconButton,
  Menu,
  Pager,
  PanelTop,
  Person,
  SearchBox,
  Select,
  type Option,
} from './ui'

export function AddLead() {
  const { open } = useApp()
  return (
    <Button variant="primary" icon={Plus} onClick={() => open({ type: 'leadNew' })}>
      Add lead
    </Button>
  )
}
export function OwnerFilter({ value, set }: { value: string; set: (v: string) => void }) {
  const { team, user } = useApp()
  if (user.role === 'Sales Executive') return null
  return (
    <Select
      label="Assigned to"
      value={value}
      set={set}
      options={[['', 'All owners'], ...team.map((u) => [u.id, u.name] as Option)]}
    />
  )
}
function LeadActions({ lead }: { lead: Lead }) {
  const { open } = useApp(),
    id = lead.id
  return (
    <Menu
      label={'Actions for ' + lead.name}
      items={[
        { text: 'View lead', icon: Eye, run: () => open({ type: 'lead', id }) },
        { text: 'Edit lead', icon: SquarePen, run: () => open({ type: 'editLead', id }) },
        ...(!closed(lead.stage)
          ? [
              {
                text: lead.due ? 'Reschedule' : 'Schedule follow-up',
                icon: CalendarDays,
                run: () => open({ type: 'schedule', id }),
              },
            ]
          : []),
        { text: 'Log activity', icon: NotebookPen, run: () => open({ type: 'contact', id }) },
      ]}
    />
  )
}
export function LeadTable({
  rows,
  recent = false,
  sort,
}: {
  rows: Lead[]
  recent?: boolean
  sort?: () => void
}) {
  const { who, branchName, open, user } = useApp()
  const rep = user.role === 'Sales Executive'
  if (!rows.length)
    return (
      <Empty
        title={recent ? 'No recent leads' : 'No matching leads'}
        text={
          recent ? 'Add a lead to start building your pipeline.' : 'Try changing your filters or search.'
        }
      />
    )
  return (
    <div className="tableWrap leadTable">
      <table>
        <thead>
          <tr>
            <th>Lead name</th>
            <th>Source</th>
            <th>Status</th>
            <th>{rep ? 'Phone number' : 'Assigned to'}</th>
            <th>Next follow-up</th>
            <th>{sort && <IconButton label="Reverse order" icon={ArrowDownUp} onClick={sort} />}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => {
            const bLabel = branchName(l.branch || who(l.owner)?.branch)
            const subText = [bLabel, l.company || l.phone].filter(Boolean).join(' · ')
            return (
              <tr key={l.id} onClick={() => open({ type: 'lead', id: l.id })}>
                <td>
                  <button className="textBtn">
                    <Person name={l.name} sub={subText} size={35} />
                  </button>
                </td>
                <td>{l.source}</td>
                <td>
                  <Badge value={l.stage} />
                </td>
                <td>{rep ? l.phone : <Person user={who(l.owner)} size={25} />}</td>
                <td>
                  {l.due ? (
                    <span className={'followDate ' + (l.due < day() ? 'red' : '')}>
                      <CalendarDays size={14} />
                      {relativeDate(l.due)}, {timeText(l.time)}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  <LeadActions lead={l} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
const match = (l: Lead, query: string) =>
  [l.name, l.email, l.company, l.phone, l.source].some((v) =>
    v.toLowerCase().includes(query.toLowerCase().trim()),
  ) ||
  (!!query.trim() && l.phone.replaceAll(' ', '').includes(query.replaceAll(' ', '')))
function useLeadFilters() {
  const { filters, leads, who } = useApp()
  const [query, q] = useState(filters.query || '')
  const [owner, o] = useState(filters.owner || '')
  const [branch, b] = useState(filters.branch || '')
  const [days, d] = useState(filters.period || 0)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    b(filters.branch || '')
    if (filters.owner !== undefined) o(filters.owner)
    if (filters.period !== undefined) d(filters.period)
  }, [filters.branch, filters.owner, filters.period])

  function filter<T>(fn: (v: T) => void) {
    return (v: T) => {
      setIndex(0)
      fn(v)
    }
  }
  const rows = leads.filter(
    (l) =>
      (!owner || l.owner === owner) &&
      matchBranch(l.branch || who(l.owner)?.branch, branch) &&
      (!days || l.created >= day(1 - days)) &&
      match(l, query),
  )
  return {
    query,
    setQ: filter(q),
    owner,
    setOwner: filter(o),
    branch,
    setBranch: filter(b),
    days,
    setDays: filter(d),
    rows,
    index,
    setIndex,
    filter,
  }
}
function DateFilter({ days, setDays }: { days: number; setDays: (v: number) => void }) {
  return (
    <Select
      label="Lead creation date"
      value={String(days)}
      set={(v) => setDays(+v)}
      options={[
        ['0', 'All dates'],
        ['7', 'Last 7 days'],
        ['30', 'Last 30 days'],
        ['90', 'Last 90 days'],
      ]}
    />
  )
}
export function Leads() {
  const { filters, who, branchName, leads } = useApp()
  const {
    query,
    setQ,
    owner,
    setOwner,
    branch,
    setBranch,
    days,
    setDays,
    rows,
    index,
    setIndex,
    filter,
  } = useLeadFilters()
  const [stage, setStage] = useState(filters.stage || ''),
    [source, setSource] = useState(filters.source || '')
  const [reverse, setReverse] = useState(false)
  const result = rows.filter((l) => (!stage || stage === l.stage) && (!source || source === l.source))
  if (reverse) result.reverse()
  const page = Math.min(index, Math.max(0, Math.ceil(result.length / 10) - 1))
  function download() {
    exportCsv('leads', [
      [
        'Name',
        'Company',
        'Email',
        'Phone',
        'Branch',
        'Source',
        'Status',
        'Owner',
        'Created',
        'Follow-up',
        'Time',
        'Notes',
      ],
      ...result.map((l) => [
        l.name,
        l.company,
        l.email,
        l.phone,
        branchName(l.branch || who(l.owner)?.branch),
        l.source,
        l.stage,
        who(l.owner)?.name || '',
        l.created,
        l.due,
        l.due ? l.time : '',
        l.notes,
      ]),
    ])
  }
  return (
    <>
      <Heading title="Leads" sub={leads.length.toLocaleString() + ' leads in your pipeline'}>
        <Button disabled={!result.length} icon={Download} onClick={download}>
          Export
        </Button>
        <AddLead />
      </Heading>
      <section className="card">
        <div className="toolbar">
          <SearchBox value={query} set={setQ} placeholder="Search leads…" />
          <Select
            label="Status"
            value={stage}
            set={filter(setStage)}
            options={[['', 'All statuses'], ...stages]}
          />
          <Select
            label="Source"
            value={source}
            set={filter(setSource)}
            options={[['', 'All sources'], ...sources]}
          />
          <BranchFilter value={branch} set={setBranch} />
          <OwnerFilter value={owner} set={setOwner} />
          <DateFilter days={days} setDays={setDays} />
          {(stage || source || owner || branch || query || days > 0) && (
            <button
              className="link"
              onClick={() => {
                setStage('')
                setSource('')
                setQ('')
                setOwner('')
                setBranch('')
                setDays(0)
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        <LeadTable
          rows={result.slice(page * 10, page * 10 + 10)}
          sort={() => {
            setReverse(!reverse)
            setIndex(0)
          }}
        />
        <Pager total={result.length} index={page} set={setIndex} />
      </section>
    </>
  )
}
export function FollowUps() {
  const { filters, open, who, branchName, now, leads } = useApp()
  const {
    query,
    setQ,
    owner,
    setOwner,
    branch,
    setBranch,
    days,
    setDays,
    rows,
    index,
    setIndex,
    filter,
  } = useLeadFilters()
  const [tab, setTab] = useState(filters.due || 'Today'),
    [method, setMethod] = useState('')
  const pending = rows
    .filter((l) => l.due && (!method || method === l.channel))
    .sort((a, b) => dueAt(a) - dueAt(b))
  const tabs = ['Today', 'Overdue', 'Upcoming', 'All']
  function items(name: string) {
    return pending.filter((l) =>
      name === 'Today'
        ? l.due === day()
        : name === 'Overdue'
          ? dueAt(l) < now
          : name === 'Upcoming'
            ? l.due > day()
            : true,
    )
  }
  const result = items(tab)
  const page = Math.min(index, Math.max(0, Math.ceil(result.length / 10) - 1))
  return (
    <>
      <Heading title="Follow-ups" sub="Plan your next conversation and keep track of reminders.">
        <Button variant="primary" icon={Plus} onClick={() => open({ type: 'schedule', id: '' })}>
          Schedule follow-up
        </Button>
      </Heading>
      <section className="card">
        <div className="tabs">
          {tabs.map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => filter(setTab)(t)}>
              {t} <span>{items(t).length}</span>
            </button>
          ))}
        </div>
        <div className="toolbar">
          <SearchBox value={query} set={setQ} placeholder="Search follow-ups…" />
          <BranchFilter value={branch} set={setBranch} />
          <OwnerFilter value={owner} set={setOwner} />
          <Select
            label="Method"
            value={method}
            set={filter(setMethod)}
            options={[['', 'All methods'], ...channels]}
          />
          {days > 0 && <DateFilter days={days} setDays={setDays} />}
        </div>
        {!result.length && (
          <Empty
            icon={CalendarClock}
            title={tab === 'Overdue' ? 'All caught up' : 'No follow-ups here'}
            text={
              leads.length
                ? 'Check another tab or schedule a new follow-up.'
                : 'Add a lead first to schedule a follow-up.'
            }
          >
            {!leads.length && <AddLead />}
          </Empty>
        )}
        {result.slice(page * 10, page * 10 + 10).map((l) => {
          const Icon =
            l.channel === 'Phone call'
              ? Phone
              : l.channel === 'WhatsApp'
                ? MessageCircle
                : l.channel === 'Meeting'
                  ? UsersRound
                  : Mail
          return (
            <div className="followRow" key={l.id}>
              <button className="textBtn" onClick={() => open({ type: 'lead', id: l.id })}>
                <Person name={l.name} sub={l.company || l.phone} />
              </button>
              <button
                className="method"
                onClick={() => open({ type: 'contact', id: l.id, channel: l.channel })}
              >
                <Icon size={16} />
                {l.channel}
              </button>
              <div className={dueAt(l) < now ? 'red' : ''}>
                {relativeDate(l.due)}, {timeText(l.time)}
                <small>
                  {[who(l.owner)?.name, branchName(l.branch || who(l.owner)?.branch)]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </div>
              <div className="actions">
                <IconButton
                  label="Reschedule"
                  icon={CalendarClock}
                  onClick={() => open({ type: 'schedule', id: l.id })}
                />
                <Button icon={CheckCircle2} onClick={() => open({ type: 'complete', id: l.id })}>
                  Complete
                </Button>
              </div>
            </div>
          )
        })}
        <Pager total={result.length} index={page} set={setIndex} />
      </section>
    </>
  )
}
export function LeadPicker({ choose }: { choose: (l: Lead) => void }) {
  const { leads } = useApp()
  const [query, set] = useState('')
  const filtered = leads.filter((l) => !closed(l.stage) && match(l, query)).slice(0, 10)
  return (
    <div className="modalBody">
      <SearchBox value={query} set={set} focus placeholder="Find a lead by name or phone…" />
      {filtered.map((l) => (
        <button className="picker" key={l.id} onClick={() => choose(l)}>
          <Person name={l.name} sub={l.company || l.phone} />
          <ChevronRight size={17} />
        </button>
      ))}
      {!filtered.length && (
        <Empty title="No open leads found" text="Search for a different lead or add a new one.">
          <AddLead />
        </Empty>
      )}
    </div>
  )
}
export function Recent({ rows, days }: { rows: Lead[]; days: number }) {
  const { go } = useApp()
  return (
    <section className="card">
      <PanelTop
        title="Recent leads"
        more="View all leads"
        action={() => go('Leads', { period: days })}
      />
      <LeadTable recent rows={rows.slice(0, 5)} />
    </section>
  )
}
