import { useId, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ChartPie,
  Download,
  Target,
  UserRoundCheck,
  UsersRound,
} from 'lucide-react'
import { useApp } from './context'
import { day, dateText, exportCsv, ratio, sources, stages, stats, type Lead } from './model'
import { Empty, Menu, PanelTop, Select } from './ui'

const colors = [
  'var(--chart-green)',
  'var(--champagne)',
  'var(--cyan)',
  'var(--peach)',
  'var(--chart-neutral)',
  'var(--coral)',
]
const shades = ['teal', 'purple', 'orange', 'blue']
const labels = ['Total leads', 'Converted leads', 'Pending follow-ups', 'Conversion rate']
const icons = [UsersRound, UserRoundCheck, CalendarClock, Target]
export const periods = [7, 30, 90]
export function Period({ days, set }: { days: number; set: (n: number) => void }) {
  return (
    <Select
      label="Date range"
      value={String(days)}
      set={(v) => set(+v)}
      icon={CalendarDays}
      options={periods.map((n) => [String(n), 'Last ' + n + ' days'])}
    />
  )
}
function line(values: number[], max: number, width: number, height: number) {
  const y = values.map((v) => height - (height * v) / max)
  const step = width / Math.max(1, values.length - 1)
  let d = 'M0 ' + y[0]
  for (let i = 1; i < y.length; i++) {
    const x = i * step
    const before = y[i - 2] ?? y[i - 1],
      after = y[i + 1] ?? y[i]
    d +=
      ' C' +
      (x - step * 0.66) +
      ' ' +
      (y[i - 1] + (y[i] - before) * 0.15) +
      ' ' +
      (x - step * 0.34) +
      ' ' +
      (y[i] - (after - y[i - 1]) * 0.15) +
      ' ' +
      x +
      ' ' +
      y[i]
  }
  return d
}
function Curve({ values, max, color }: { values: number[]; max: number; color: string }) {
  const id = 'g' + useId().replace(/[^a-z0-9]/gi, '')
  const w = 600,
    h = 200
  const path = line(values, max || 1, w, h)
  return (
    <svg className="curve" viewBox={'0 0 ' + w + ' ' + h} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity=".28" />
          <stop offset="100%" stopColor={color} stopOpacity=".006" />
        </linearGradient>
      </defs>
      <path d={path + ' L' + w + ' ' + h + ' L0 ' + h + 'Z'} fill={'url(#' + id + ')'} />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={2.65}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
function MiniBars({ values }: { values: number[] }) {
  const max = Math.max(...values, 1)
  return (
    <span className="spark" aria-hidden>
      {values.map((v, i) => (
        <span
          key={i}
          style={{ height: Math.max((v / max) * 100, 4) + '%', opacity: 0.4 + (v / max) * 0.6 }}
        />
      ))}
    </span>
  )
}
export function Metrics({ leads, days, owner }: { leads: Lead[]; days: number; owner?: string }) {
  const { go } = useApp()
  const startDate = day(1 - days),
    priorDate = day(1 - days * 2)
  const current = leads.filter((l) => l.created >= startDate)
  const previous = leads.filter((l) => l.created < startDate && l.created >= priorDate)
  const before = stats(previous)
  const bars = Math.min(days, 12)
  const buckets = Array.from({ length: bars }, (_, i) => {
    const start = day(1 - days + Math.floor((i * days) / bars)),
      end = day(1 - days + Math.floor(((i + 1) * days) / bars))
    return stats(current.filter((l) => l.created >= start && l.created < end))
  })
  return (
    <div className="metrics">
      {stats(current).map((value, i) => {
        const Icon = icons[i]
        const diff = ratio(value - before[i], before[i])
        const up = diff >= 0
        const values = buckets.map((b) => b[i])
        return (
          <button
            className={'card metric ' + shades[i]}
            key={i}
            onClick={() =>
              go(i === 2 ? 'Follow-ups' : 'Leads', {
                owner,
                period: days,
                stage: i === 1 || i === 3 ? 'Converted' : undefined,
                due: i === 2 ? 'All' : undefined,
              })
            }
          >
            <div className="metricLabel">
              <span className="iconTile">
                <Icon size={19} />
              </span>
              {i === 2 ? (
                <>
                  <span className="longLabel">{labels[i]}</span>
                  <span className="shortLabel">Follow-ups</span>
                </>
              ) : (
                labels[i]
              )}
            </div>
            <div className="metricValue">
              {value.toLocaleString('en-IN')}
              {i === 3 ? '%' : ''}
            </div>
            <div className="change">
              {!!before[i] && (
                <span className={up !== (i === 2) ? 'good' : 'bad'}>
                  {up ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                  {Math.abs(diff)}%
                </span>
              )}
              {before[i] ? 'vs prev. period' : 'No prior data'}
            </div>
            {i !== 0 && <MiniBars values={values} />}
          </button>
        )
      })}
    </div>
  )
}
function scale(v: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(1, v / 4)))
  return unit * ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * unit * 4 >= v) ?? 10)
}
export function Trend({ leads, days }: { leads: Lead[]; days: number }) {
  const [interval, set] = useState(days === 90 ? 'Weekly' : 'Daily')
  const [hidden, setHidden] = useState(-1)
  const [hover, setHover] = useState<number | null>(null)
  const step = interval === 'Weekly' ? 7 : 1
  const points = Array.from({ length: Math.ceil(days / step) }, (_, i) => {
    const start = day(1 - days + step * i),
      end = day(1 - days + step * (i + 1))
    const values = stats(leads.filter((l) => l.created >= start && l.created < end))
    return { label: dateText(start), values }
  })
  const max = scale(Math.max(...points.map((p) => p.values[hidden === 0 ? 1 : 0]))) * 4
  const ticks = Math.min(7, points.length)
  const percent = (n: number) => (n * 100) / (points.length - 1)
  const names = ['Total leads', 'Converted']
  const palette = colors.slice(0, 2)
  return (
    <section className="card trend">
      <PanelTop title="Lead trends">
        {days > 7 && (
          <Select
            label="Chart interval"
            value={interval}
            set={(v) => {
              set(v)
              setHover(null)
            }}
            options={['Daily', 'Weekly']}
          />
        )}
      </PanelTop>
      <div className="legend">
        {names.map((n, i) => (
          <button key={n} aria-pressed={hidden !== i} onClick={() => setHidden(hidden === i ? -1 : i)}>
            <i style={{ background: palette[i] }} />
            {n}
          </button>
        ))}
      </div>
      {!leads.length ? (
        <Empty title="No leads in this period" text="Select a longer date range to see trends." />
      ) : (
        <div
          className="plot"
          role="group"
          aria-label="Lead trend chart. Use left and right arrows to inspect data."
          tabIndex={0}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            setHover(
              Math.min(
                points.length - 1,
                Math.max(0, Math.round(((e.clientX - r.left) / r.width) * (points.length - 1))),
              ),
            )
          }}
          onPointerLeave={() => setHover(null)}
          onFocus={(e) => {
            if (e.target.matches(':focus-visible')) setHover(0)
          }}
          onBlur={() => setHover(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault()
              setHover(
                Math.max(
                  0,
                  Math.min((hover ?? 0) + (e.key === 'ArrowRight' ? 1 : -1), points.length - 1),
                ),
              )
            }
          }}
        >
          {[0, 1, 2, 3, 4].map((n) => (
            <div className="gridLine" key={n} style={{ top: n * 25 + '%' }}>
              <span>{(max * (4 - n)) / 4}</span>
            </div>
          ))}
          {names.map(
            (n, i) =>
              hidden !== i && (
                <Curve key={n} color={palette[i]} max={max} values={points.map((p) => p.values[i])} />
              ),
          )}
          {hover === null &&
            names.map(
              (n, i) =>
                hidden !== i && (
                  <i
                    className="endPoint"
                    key={n}
                    style={{
                      top: 100 - (points[points.length - 1].values[i] * 100) / max + '%',
                      color: palette[i],
                    }}
                  />
                ),
            )}
          {Array.from({ length: ticks }, (_, n) => {
            const j = Math.round((n * (points.length - 1)) / (ticks - 1))
            return (
              <span key={n} className="xLabel" style={{ left: percent(j) + '%' }}>
                {points[j].label}
              </span>
            )
          })}
          {hover !== null && points[hover] && (
            <div className="cross" style={{ left: percent(hover) + '%' }}>
              {names.map(
                (n, i) =>
                  hidden !== i && (
                    <i
                      key={n}
                      style={{
                        top: 100 - (points[hover].values[i] * 100) / max + '%',
                        background: palette[i],
                      }}
                    />
                  ),
              )}
              <div className={'tip ' + (percent(hover) > 55 ? 'left' : '')} aria-live="polite">
                <strong>{points[hover].label}</strong>
                {names.map(
                  (n, i) =>
                    hidden !== i && (
                      <span key={n}>
                        {n} <b>{points[hover].values[i]}</b>
                      </span>
                    ),
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
export function Breakdown({ leads, days, owner }: { leads: Lead[]; days: number; owner?: string }) {
  const { go } = useApp()
  const [mode, setMode] = useState<'source' | 'stage'>('source')
  const [hover, set] = useState(-1)
  const slices = (mode === 'source' ? sources : stages).map((name) => ({
    name,
    value: leads.filter((l) => l[mode] === name).length,
  }))
  const total = leads.length
  // Allocate rounding remainders so the displayed shares sum to 100%.
  const raw = slices.map((s) => (100 * s.value) / (total || 1))
  const shares = raw.map(Math.floor)
  raw
    .map((v, i) => ({ i, remainder: v - shares[i] }))
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, 100 - shares.reduce((a, b) => a + b, 0))
    .forEach(({ i }) => shares[i]++)
  // Keep each tick aligned to one percentage point, including rounded shares.
  const ticks = shares.flatMap((n, i) => Array<number>(n).fill(i))
  const view = (n: number) => go('Leads', { [mode]: slices[n].name, owner, period: days })
  return (
    <section className="card breakdown">
      <PanelTop title={mode === 'source' ? 'Lead sources' : 'Lead status'}>
        <Menu
          label="Breakdown options"
          items={[
            {
              text: 'Lead sources',
              icon: ChartPie,
              selected: mode === 'source',
              run: () => setMode('source'),
            },
            {
              text: 'Lead status',
              icon: ChartColumn,
              selected: mode === 'stage',
              run: () => setMode('stage'),
            },
            {
              text: 'Export CSV',
              icon: Download,
              run: () =>
                exportCsv('breakdown', [[mode, 'Leads'], ...slices.map((s) => [s.name, s.value])]),
            },
          ]}
        />
      </PanelTop>
      {!total ? (
        <Empty title="No leads yet" text="Lead distribution will appear here." />
      ) : (
        <div className="breakBody">
          <div className="donut">
            <svg viewBox="0 0 200 200" onMouseLeave={() => set(-1)} aria-hidden>
              {ticks.map((i, tick) => (
                <g
                  key={tick}
                  transform={'rotate(' + (tick + 0.5) * 3.6 + ' 100 100)'}
                  opacity={hover === -1 || hover === i ? 1 : 0.24}
                  onMouseEnter={() => set(i)}
                  onClick={() => view(i)}
                >
                  <path d="M164 100H200" stroke="transparent" strokeWidth="6.3" />
                  <path
                    d={hover === i ? 'M164 100 H199' : 'M168 100 H196'}
                    stroke={colors[i]}
                    strokeLinecap="round"
                    strokeWidth="3.35"
                  />
                </g>
              ))}
            </svg>
            <div>
              <b>{(slices[hover]?.value ?? total).toLocaleString()}</b>
              <small>{slices[hover]?.name ?? 'Total leads'}</small>
            </div>
          </div>
          <div className="sliceList">
            {slices.map(({ name }, i) => (
              <button
                key={name}
                onClick={() => view(i)}
                onFocus={() => set(i)}
                onBlur={() => set(-1)}
                onMouseEnter={() => set(i)}
                onMouseLeave={() => set(-1)}
              >
                <i style={{ background: colors[i] }} />
                {name}
                <strong>{shares[i]}%</strong>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
