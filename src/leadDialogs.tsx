import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  CalendarClock,
  CheckCircle2,
  Info,
  MessageCircle,
  NotebookPen,
  Phone,
  SquarePen,
  Trash2,
} from 'lucide-react'
import { useApp } from './context'
import {
  channels,
  closed,
  dateText,
  day,
  dueAt,
  relativeDate,
  replaceById,
  sources,
  stages,
  timeText,
  uid,
  type Lead,
} from './model'
import { ApiError, createCrmLead, logCrmLeadActivity, updateCrmLead } from './api'
import { Badge, Button, ErrorText, Field, FormActions, Modal, Person, Select, type Option } from './ui'
import { LeadPicker } from './leads'
import { Timeline } from './reports'

const stageDescriptions: [string, string][] = [
  [
    'New',
    'A new customer inquiry comes in (via Website, Referral, Social media, Google Ads, or Other).',
  ],
  ['Contacted', 'Your Manager or Sales Executive calls, WhatsApps, or emails them.'],
  ['Qualified', 'Confirmed they are genuinely interested in buying.'],
  ['Proposal', 'Shared pricing, quotation, or offer with them.'],
  [
    'Converted',
    'Confirmed Customer / Sale Won (counted in Converted leads and Conversion rate % on your Dashboard & Reports).',
  ],
  ['Lost', 'Customer decided not to purchase.'],
]

function StatusField({ value, set }: { value: string; set: (stage: string) => void }) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setOpen(false)
        setPinned(false)
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        setPinned(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  return (
    <div className="field statusField" ref={wrapRef}>
      <div className="fieldLabelRow">
        <span id="lead-status-label">Status</span>
        <div
          className="statusInfoWrap"
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setOpen(true)
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse' && !pinned) setOpen(false)
          }}
        >
          <button
            type="button"
            className="statusInfoBtn"
            aria-label="Lead status guide"
            aria-expanded={open}
            aria-controls="lead-status-guide"
            onClick={() => {
              if (open && pinned) {
                setOpen(false)
                setPinned(false)
              } else {
                setOpen(true)
                setPinned(true)
              }
            }}
          >
            <Info size={14} />
          </button>
          {open && (
            <div
              id="lead-status-guide"
              role="region"
              aria-label="Lead status descriptions"
              className="statusGuidePop"
            >
              <ul className="statusGuideList">
                {stageDescriptions.map(([stageName, desc]) => (
                  <li key={stageName} className={'statusGuideItem ' + stageName.toLowerCase()}>
                    <i aria-hidden="true" />
                    <span>
                      <strong>{stageName}</strong> — {desc}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      <Select label="Lead status" value={value} set={set} options={stages} />
    </div>
  )
}

type Patch = (p: Partial<Lead>) => void
function ScheduleFields({ draft, change }: { draft: Lead; change: Patch }) {
  return (
    <>
      <Field title="Follow-up date">
        <input
          required
          type="date"
          min={day()}
          value={draft.due}
          onChange={(e) => change({ due: e.target.value })}
        />
      </Field>
      <Field title="Time">
        <input
          required
          type="time"
          value={draft.time}
          onChange={(e) => change({ time: e.target.value })}
        />
      </Field>
      <Field title="Method">
        <Select
          label="Follow-up method"
          options={channels}
          value={draft.channel}
          set={(channel) => change({ channel })}
        />
      </Field>
      <Field title="Remind me">
        <Select
          label="Reminder"
          options={[
            ['-1', 'No reminder'],
            ['0', 'At start time'],
            ['15', '15 minutes before'],
            ['30', '30 minutes before'],
            ['60', '1 hour before'],
            ['1440', '1 day before'],
          ]}
          value={String(draft.reminder)}
          set={(v) => change({ reminder: +v })}
        />
      </Field>
    </>
  )
}

export function LeadForm({ lead }: { lead?: Lead }) {
  const { user, team, branches, commit, manager, firm, db, refreshWorkspace } = useApp()
  const activeBranches = branches.filter((b) => b.active)
  const [draft, set] = useState<Lead>(
    () =>
      lead || {
        id: uid(),
        firm: user.firm,
        branch: user.branch || activeBranches[0]?.id || '',
        owner: user.id,
        name: '',
        company: '',
        email: '',
        phone: '',
        stage: 'New',
        notes: '',
        source: sources[0],
        created: day(),
        due: '',
        time: '10:00',
        reminder: 15,
        channel: channels[0],
      },
  )
  const [show, setShow] = useState(false)
  const [error, err] = useState('')
  const [saving, setSaving] = useState(false)
  const change: Patch = (p) => set((d) => ({ ...d, ...p }))
  const owners = team.filter((t) => t.active || t.id === draft.owner)
  const branchChoices = branches.filter((b) => b.active || b.id === draft.branch)
  const showAssignPicker = !!lead && (firm || manager) && owners.length > 1
  const showBranchPicker = branchChoices.length > 0 && (firm || (manager && branchChoices.length > 1))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = {
      ...draft,
      name: draft.name.trim(),
      company: draft.company.trim(),
      phone: draft.phone.trim(),
      email: draft.email.trim(),
      notes: draft.notes.trim(),
    }
    if (clean.name.length < 2) return err('Enter the lead’s full name.')
    if (!team.some((t) => t.active && t.id === clean.owner))
      return err('Select an active member of your team.')
    if (!/^\+?[\d ()-]+$/.test(clean.phone) || !/^\d{7,15}$/.test(clean.phone.replace(/\D/g, '')))
      return err('Enter a valid phone number with 7 to 15 digits.')
    if (closed(clean.stage)) clean.due = ''
    else if (!lead && !show) clean.due = ''
    if (show && clean.due && dueAt(clean) <= Date.now())
      return err('Choose a future date and time for the follow-up.')
    if (
      db.leads.some(
        (l) =>
          l.firm === user.firm &&
          l.id !== clean.id &&
          l.phone.replace(/\D/g, '').slice(-10) === clean.phone.replace(/\D/g, '').slice(-10),
      )
    )
      return err('A lead with this phone number already exists.')

    err('')
    setSaving(true)
    try {
      const resolvedBranch =
        clean.branch || team.find((t) => t.id === clean.owner)?.branch || branchChoices[0]?.id || ''
      const basePayload = {
        firmId: user.firm,
        name: clean.name,
        company: clean.company,
        phone: clean.phone,
        email: clean.email,
        source: clean.source,
        stage: clean.stage,
        notes: clean.notes,
        due: clean.due,
        time: clean.time,
        channel: clean.channel,
        reminder: clean.reminder,
      }
      const saved = lead
        ? await updateCrmLead(lead.id, {
            ...basePayload,
            ...(firm || manager ? { branchId: resolvedBranch, ownerId: clean.owner } : {}),
          })
        : await createCrmLead({
            ...basePayload,
            branchId: resolvedBranch,
            ownerId: clean.owner,
          })
      const normalized = {
        ...saved,
        firm: saved.firm || user.firm,
        branch: saved.branch || resolvedBranch,
      }
      commit(
        (next) => {
          replaceById(next.leads, normalized)
        },
        lead ? 'Lead updated' : 'Lead added',
        lead ? { type: 'lead', id: normalized.id } : null,
      )
      void refreshWorkspace()
    } catch (e) {
      err(e instanceof ApiError ? e.message : 'Unable to save lead.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={lead ? 'Edit lead' : 'Add lead'}
      sub={
        lead
          ? 'Update contact information, status and ownership.'
          : 'Enter the customer’s details to get started.'
      }
      big
    >
      <form onSubmit={submit}>
        <div className="formGrid modalBody">
          <Field title="Full name *">
            <input
              data-focus
              required
              maxLength={65}
              value={draft.name}
              placeholder="e.g. Anika Rao"
              onChange={(e) => change({ name: e.target.value })}
            />
          </Field>
          <Field title="Phone number *">
            <input
              required
              type="tel"
              maxLength={24}
              value={draft.phone}
              placeholder="+91 98765 43210"
              onChange={(e) => change({ phone: e.target.value })}
            />
          </Field>
          <Field title="Email">
            <input
              type="email"
              value={draft.email}
              placeholder="name@company.com"
              onChange={(e) => change({ email: e.target.value })}
            />
          </Field>
          <Field title="Company">
            <input
              maxLength={65}
              value={draft.company}
              placeholder="Company name"
              onChange={(e) => change({ company: e.target.value })}
            />
          </Field>
          <Field title="Lead source">
            <Select
              label="Lead source"
              value={draft.source}
              set={(source) => change({ source })}
              options={sources}
            />
          </Field>
          <StatusField value={draft.stage} set={(stage) => change({ stage })} />
          {showAssignPicker && (
            <Field title="Assigned to" wide={!showBranchPicker}>
              <Select
                label="Assigned to"
                value={draft.owner}
                set={(ownerId) => {
                  const picked = owners.find((t) => t.id === ownerId)
                  change({
                    owner: ownerId,
                    branch: picked?.branch || draft.branch || branchChoices[0]?.id || '',
                  })
                }}
                options={owners.map((t) => [
                  t.id,
                  t.name + (t.id === user.id ? ' (you)' : ' · ' + t.role),
                ])}
              />
            </Field>
          )}
          {showBranchPicker && (
            <Field title="Branch" wide={!showAssignPicker}>
              <Select
                label="Branch"
                value={draft.branch || branchChoices[0]?.id || ''}
                set={(branch) => change({ branch })}
                options={branchChoices.map(
                  (b) => [b.id, b.name + (b.city ? ' · ' + b.city : '')] as Option,
                )}
              />
            </Field>
          )}
          <Field title="Notes" wide>
            <textarea
              rows={3}
              maxLength={1500}
              placeholder="Interests, requests or next steps…"
              value={draft.notes}
              onChange={(e) => change({ notes: e.target.value })}
            />
          </Field>
          {!lead && !closed(draft.stage) && (
            <>
              <label className="check wide">
                <input
                  type="checkbox"
                  checked={show}
                  onChange={(e) => {
                    setShow(e.target.checked)
                    change({ due: e.target.checked ? day(1) : '' })
                  }}
                />{' '}
                Schedule a follow-up
              </label>
              {show && <ScheduleFields draft={draft} change={change} />}
            </>
          )}
          {lead?.due && closed(draft.stage) && (
            <p className="wide">Closing this lead will clear its pending follow-up.</p>
          )}
          <ErrorText error={error} />
        </div>
        <FormActions ok={saving ? 'Saving…' : lead ? 'Save changes' : 'Add lead'} disabled={saving} />
      </form>
    </Modal>
  )
}

export function LeadDetails({ lead: l }: { lead: Lead }) {
  const { open, who, branchName, events, user, commit, toast, refreshWorkspace } = useApp()
  const id = l.id

  function update(stage: string) {
    const save = async () => {
      try {
        const saved = await updateCrmLead(id, {
          stage,
          due: closed(stage) ? '' : l.due,
        })
        commit(
          (db) => {
            replaceById(db.leads, { ...saved, firm: saved.firm || user.firm })
          },
          'Status updated',
          { type: 'lead', id },
        )
        void refreshWorkspace()
      } catch (e) {
        toast(e instanceof ApiError ? e.message : 'Unable to update status.', true)
      }
    }
    if (closed(stage))
      open({
        type: 'confirm',
        title: 'Mark as ' + stage.toLowerCase() + '?',
        message:
          l.name +
          ' will be marked as ' +
          stage.toLowerCase() +
          '.' +
          (l.due ? ' This also clears the pending follow-up.' : ''),
        ok: 'Confirm',
        run: save,
      })
    else void save()
  }

  return (
    <Modal title="Lead details" big>
      <div className="modalBody stack">
        <div className="between">
          <Person name={l.name} sub={l.company} size={48} />
          <Button icon={SquarePen} onClick={() => open({ type: 'editLead', id })}>
            Edit lead
          </Button>
        </div>
        <div className="actions wrap">
          <Button
            variant="primary"
            icon={Phone}
            onClick={() => open({ type: 'contact', id, channel: 'Phone call' })}
          >
            Call
          </Button>
          <Button
            icon={MessageCircle}
            onClick={() => open({ type: 'contact', id, channel: 'WhatsApp' })}
          >
            WhatsApp
          </Button>
          <Button icon={NotebookPen} onClick={() => open({ type: 'contact', id })}>
            Log activity
          </Button>
        </div>
        <div className="facts">
          <div>
            <small>Phone</small>
            {l.phone}
          </div>
          <div>
            <small>Email</small>
            {l.email || '—'}
          </div>
          <div>
            <small>Lead source</small>
            {l.source}
          </div>
          <div>
            <small>Created on</small>
            {dateText(l.created, true)}
          </div>
          <div>
            <small>Assigned to</small>
            <Person user={who(l.owner)} size={24} />
          </div>
          {!!branchName(l.branch || who(l.owner)?.branch) && (
            <div>
              <small>Branch</small>
              {branchName(l.branch || who(l.owner)?.branch)}
            </div>
          )}
          <div>
            <small>Status</small>
            <Select label="Change status" value={l.stage} set={update} options={stages} />
          </div>
        </div>
        {l.notes && (
          <div>
            <h3>Notes</h3>
            <p className="pre">{l.notes}</p>
          </div>
        )}
        {!closed(l.stage) && (
          <div className="callout between">
            <div>
              <h3>{l.due ? l.channel : 'Next follow-up'}</h3>
              <p>{l.due ? relativeDate(l.due) + ', ' + timeText(l.time) : 'Nothing scheduled'}</p>
            </div>
            <div className="actions">
              <Button icon={CalendarClock} onClick={() => open({ type: 'schedule', id })}>
                {l.due ? 'Reschedule' : 'Schedule'}
              </Button>
              {l.due && (
                <Button
                  icon={CheckCircle2}
                  variant="primary"
                  onClick={() => open({ type: 'complete', id })}
                >
                  Complete
                </Button>
              )}
            </div>
          </div>
        )}
        <div>
          <h3>Activity history</h3>
          <Timeline rows={events.filter((e) => e.lead === id)} compact />
        </div>
      </div>
    </Modal>
  )
}

export function Schedule({ lead }: { lead?: Lead }) {
  const { commit, user, open, refreshWorkspace } = useApp()
  const [draft, set] = useState<Lead | undefined>(() =>
    lead ? { ...lead, due: lead.due && dueAt(lead) > Date.now() ? lead.due : day(1) } : undefined,
  )
  const [error, err] = useState('')
  const [saving, setSaving] = useState(false)

  if (!lead || !draft)
    return (
      <Modal title="Schedule follow-up" sub="Choose an open lead.">
        <LeadPicker choose={(l) => open({ type: 'schedule', id: l.id })} />
      </Modal>
    )

  async function save(next: Lead) {
    if (next.due && dueAt(next) <= Date.now()) {
      err('Choose a date and time in the future.')
      return
    }
    err('')
    setSaving(true)
    try {
      const saved = await updateCrmLead(next.id, {
        due: next.due,
        time: next.time,
        channel: next.channel,
        reminder: next.reminder,
      })
      commit(
        (db) => {
          replaceById(db.leads, { ...saved, firm: saved.firm || user.firm })
        },
        next.due ? 'Follow-up scheduled' : 'Follow-up cancelled',
      )
      void refreshWorkspace()
    } catch (e) {
      err(e instanceof ApiError ? e.message : 'Unable to save follow-up.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={lead.due ? 'Reschedule follow-up' : 'Schedule follow-up'} sub={lead.name}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save(draft)
        }}
      >
        <div className="formGrid modalBody">
          <ScheduleFields draft={draft} change={(p) => set({ ...draft, ...p })} />
          {lead.due && (
            <button
              type="button"
              className="link red wide"
              onClick={() =>
                open({
                  type: 'confirm',
                  title: 'Cancel follow-up?',
                  message: 'Remove the reminder and follow-up for ' + lead.name + '?',
                  ok: 'Remove',
                  danger: true,
                  run: () => save({ ...draft, due: '' }),
                })
              }
            >
              <Trash2 size={15} />
              Cancel follow-up
            </button>
          )}
          <ErrorText error={error} />
        </div>
        <FormActions ok={saving ? 'Saving…' : 'Save follow-up'} disabled={saving} />
      </form>
    </Modal>
  )
}

export function Contact({
  lead,
  complete,
  initial,
}: {
  lead: Lead
  complete: boolean
  initial?: string
}) {
  const { commit, user, refreshWorkspace } = useApp()
  const [channel, setChannel] = useState(complete ? lead.channel : initial || 'Phone call')
  const [note, setNote] = useState('')
  const [stage, setStage] = useState(lead.stage)
  const [done, setDone] = useState(complete)
  const [again, setAgain] = useState(false)
  const [draft, set] = useState({ ...lead, due: day(1) })
  const [error, err] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next = again && !closed(stage)
    if (!complete && !note.trim()) return err('Add a message or an activity note.')
    if (next && dueAt(draft) <= Date.now()) return err('Choose a future follow-up time.')
    err('')
    setSaving(true)
    try {
      const res = await logCrmLeadActivity(lead.id, {
        channel,
        stage,
        note: note.trim(),
        completeFollowUp: done,
        nextFollowUp: next
          ? {
              due: draft.due,
              time: draft.time,
              channel: draft.channel,
              reminder: draft.reminder,
            }
          : null,
      })
      commit(
        (db) => {
          replaceById(db.leads, { ...res.lead, firm: res.lead.firm || user.firm })
          if (res.event) db.events.unshift({ ...res.event, firm: res.event.firm || user.firm })
        },
        done ? 'Follow-up completed' : channel === 'WhatsApp' ? 'Message logged' : 'Activity logged',
      )
      void refreshWorkspace()
    } catch (e) {
      err(e instanceof ApiError ? e.message : 'Unable to save activity.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={
        complete
          ? 'Complete follow-up'
          : initial === 'WhatsApp'
            ? 'WhatsApp message'
            : initial === 'Phone call'
              ? 'Phone call'
              : 'Log activity'
      }
      sub={lead.name + ' · ' + lead.phone}
    >
      <form onSubmit={submit}>
        <div className="modalBody formGrid">
          <Field title="Method">
            <Select label="Activity method" value={channel} set={setChannel} options={channels} />
          </Field>
          <Field title="Lead status">
            <Select label="Lead status" options={stages} value={stage} set={setStage} />
          </Field>
          <Field wide title={channel === 'WhatsApp' && !complete ? 'Message' : 'Activity notes'}>
            <textarea
              data-focus
              required={!complete}
              placeholder={
                channel === 'WhatsApp' && !complete ? 'Type your message…' : 'What did you discuss?'
              }
              value={note}
              maxLength={1500}
              onChange={(e) => setNote(e.target.value)}
              rows={4}
            />
          </Field>
          {!complete && <p className="wide">Logs this conversation in your lead activity timeline.</p>}
          {!complete && lead.due && !closed(stage) && (
            <label className="check wide">
              <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} /> Mark
              the pending follow-up complete
            </label>
          )}
          {!closed(stage) && (
            <label className="check wide">
              <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} />{' '}
              {lead.due && !done ? 'Replace the pending follow-up' : 'Schedule next follow-up'}
            </label>
          )}
          {again && !closed(stage) && (
            <ScheduleFields draft={draft} change={(p) => set({ ...draft, ...p })} />
          )}
          {closed(stage) && (
            <div className="wide">
              <Badge value={stage} /> {lead.due && 'The pending follow-up will be cleared.'}
            </div>
          )}
          <ErrorText error={error} />
        </div>
        <FormActions
          ok={
            saving
              ? 'Saving…'
              : complete
                ? 'Complete follow-up'
                : channel === 'WhatsApp'
                  ? 'Log message'
                  : 'Save activity'
          }
          disabled={saving}
        />
      </form>
    </Modal>
  )
}
