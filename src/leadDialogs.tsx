import { useState, type FormEvent } from 'react'
import {
  CalendarClock,
  CheckCircle2,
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
  record,
  relativeDate,
  replaceById,
  sources,
  stages,
  timeText,
  uid,
  type Lead,
} from './model'
import { Badge, Button, ErrorText, Field, FormActions, Modal, Person, Select } from './ui'
import { LeadPicker } from './leads'
import { Timeline } from './reports'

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
  const { user, team, commit, manager, firm, db } = useApp()
  const [draft, set] = useState<Lead>(
    () =>
      lead || {
        id: uid(),
        firm: user.firm,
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
  const change: Patch = (p) => set((d) => ({ ...d, ...p }))
  const owners = team.filter((t) => t.active || t.id === draft.owner)
  function submit(e: FormEvent) {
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
    commit(
      (db) => {
        replaceById(db.leads, clean)
        const label = !lead
          ? 'Added a lead'
          : lead.stage !== clean.stage
            ? 'Changed status to ' + clean.stage
            : 'Updated a lead'
        record(db, user, label, clean.name, clean.id)
        if (lead && lead.owner !== clean.owner)
          record(
            db,
            user,
            'Reassigned a lead',
            clean.name + ' to ' + db.users.find((u) => u.id === clean.owner)?.name,
            clean.id,
          )
        if (show && clean.due)
          record(
            db,
            user,
            'Scheduled a follow-up',
            clean.name + ' · ' + dateText(clean.due) + ' at ' + timeText(clean.time),
            clean.id,
          )
      },
      lead ? 'Lead updated' : 'Lead added',
      lead ? { type: 'lead', id: clean.id } : null,
    )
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
          <Field title="Status">
            <Select
              label="Lead status"
              value={draft.stage}
              set={(stage) => change({ stage })}
              options={stages}
            />
          </Field>
          {(firm || manager) && (
            <Field title="Assigned to" wide>
              <Select
                label="Assigned to"
                value={draft.owner}
                set={(owner) => change({ owner })}
                options={owners.map((t) => [
                  t.id,
                  t.name + (t.id === user.id ? ' (you)' : ' · ' + t.role),
                ])}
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
        <FormActions ok={lead ? 'Save changes' : 'Add lead'} />
      </form>
    </Modal>
  )
}
export function LeadDetails({ lead: l }: { lead: Lead }) {
  const { open, who, events, user, commit } = useApp()
  const id = l.id
  function update(stage: string) {
    const save = () =>
      commit(
        (db) => {
          replaceById(db.leads, { ...l, stage, due: closed(stage) ? '' : l.due })
          record(db, user, 'Changed status to ' + stage, l.name, id)
        },
        'Status updated',
        { type: 'lead', id },
      )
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
    else save()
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
  const { commit, user, open } = useApp()
  const [draft, set] = useState<Lead | undefined>(() =>
    lead ? { ...lead, due: lead.due && dueAt(lead) > Date.now() ? lead.due : day(1) } : undefined,
  )
  const [error, err] = useState('')
  if (!lead || !draft)
    return (
      <Modal title="Schedule follow-up" sub="Choose an open lead.">
        <LeadPicker choose={(l) => open({ type: 'schedule', id: l.id })} />
      </Modal>
    )
  function save(next: Lead) {
    if (next.due && dueAt(next) <= Date.now()) return err('Choose a date and time in the future.')
    commit(
      (db) => {
        replaceById(db.leads, next)
        record(
          db,
          user,
          next.due ? 'Scheduled a follow-up' : 'Cancelled a follow-up',
          next.name + (next.due ? ' · ' + dateText(next.due) + ' at ' + timeText(next.time) : ''),
          next.id,
        )
      },
      next.due ? 'Follow-up scheduled' : 'Follow-up cancelled',
    )
  }
  return (
    <Modal title={lead.due ? 'Reschedule follow-up' : 'Schedule follow-up'} sub={lead.name}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save(draft)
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
        <FormActions ok="Save follow-up" />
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
  const { commit, user } = useApp()
  const [channel, setChannel] = useState(complete ? lead.channel : initial || 'Phone call')
  const [note, setNote] = useState(''),
    [stage, setStage] = useState(lead.stage)
  const [done, setDone] = useState(complete)
  const [again, setAgain] = useState(false),
    [draft, set] = useState({ ...lead, due: day(1) })
  const [error, err] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    const next = again && !closed(stage)
    if (!complete && !note.trim()) return err('Add a message or an activity note.')
    if (next && dueAt(draft) <= Date.now()) return err('Choose a future follow-up time.')
    commit(
      (db) => {
        const updated = {
          ...(next ? draft : lead),
          stage,
          due: next ? draft.due : done || closed(stage) ? '' : lead.due,
        }
        replaceById(db.leads, updated)
        const action = done
          ? 'Completed a follow-up'
          : channel === 'WhatsApp'
            ? 'Sent a WhatsApp message'
            : channel === 'Phone call'
              ? 'Logged a phone call'
              : 'Logged ' + channel.toLowerCase()
        record(
          db,
          user,
          action,
          lead.name + ' · ' + (done ? channel + ' · ' : '') + (note.trim() || stage),
          lead.id,
        )
        if (stage !== lead.stage) record(db, user, 'Changed status to ' + stage, lead.name, lead.id)
        if (next)
          record(
            db,
            user,
            'Scheduled a follow-up',
            lead.name + ' · ' + dateText(draft.due) + ' at ' + timeText(draft.time),
            lead.id,
          )
      },
      done ? 'Follow-up completed' : channel === 'WhatsApp' ? 'Demo message saved' : 'Activity logged',
    )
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
          {!complete && (
            <p className="wide">
              Demo mode saves this activity locally. No call or message will be sent.
            </p>
          )}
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
            complete
              ? 'Complete follow-up'
              : channel === 'WhatsApp'
                ? 'Send demo message'
                : 'Save activity'
          }
        />
      </form>
    </Modal>
  )
}
