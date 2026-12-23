import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  ChevronRight,
  Copy,
  Download,
  LockKeyhole,
  LogOut,
  Mail,
  Search,
  Sparkles,
} from 'lucide-react'
import { day, dueAt, relativeDate, timeText, type Firm } from './model'
import { useApp } from './context'
import {
  ApiError,
  fetchAdminFirms,
  requestOtp,
  resendOtp,
  updateMyProfile,
  verifyMyEmailChange,
  verifyOtp,
} from './api'
import {
  Button,
  Empty,
  ErrorText,
  Field,
  FormActions,
  Heading,
  Logo,
  Modal,
  Person,
  SearchBox,
} from './ui'
import { Capacity } from './team'
import { ThemeSettings, ThemeToggle } from './appearance'

export const CURRENT_SHELL_VERSION = '4.0.0'
const INSTALLED_SHELL_KEY = 'relay-installed-shell'
const SNOOZED_SHELL_KEY = 'relay-snoozed-shell'
const DEFAULT_UPDATE_NOTE = 'Upgraded app icon, luxury launch screen and full-screen mobile display.'

let latestKnownShellVersion = CURRENT_SHELL_VERSION

function markShellInstalled(version = latestKnownShellVersion) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(INSTALLED_SHELL_KEY, version)
    sessionStorage.removeItem(SNOOZED_SHELL_KEY)
  } catch {}
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    nav.standalone === true
  )
}

async function hasLegacyClientFootprint(): Promise<boolean> {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith('relay')) return true
    }
  } catch {}
  try {
    if ('caches' in window) {
      const keys = await caches.keys()
      if (keys.some((k) => k.startsWith('relay-shell-') && k !== 'relay-shell-v4')) return true
    }
  } catch {}
  return false
}

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}
let installPrompt: InstallPrompt | undefined
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installPrompt = e as InstallPrompt
  })
  window.addEventListener('appinstalled', () => {
    markShellInstalled()
  })
}

export function Install() {
  const { toast } = useApp()
  const [ready, setReady] = useState(!!installPrompt)
  const installed = isStandalonePwa()
  async function add() {
    if (!installPrompt) return
    await installPrompt.prompt()
    const { outcome } = await installPrompt.userChoice
    installPrompt = undefined
    setReady(false)
    if (outcome === 'accepted') {
      markShellInstalled()
      toast('Installation started')
    }
  }
  return (
    <Modal title="Install Relay" sub="Open your workspace from the home screen.">
      <div className="modalBody stack">
        {installed ? (
          <p>You’re using the installed app.</p>
        ) : (
          <>
            {ready && (
              <Button icon={Download} variant="primary" onClick={add}>
                Install app
              </Button>
            )}
            <div>
              <h3>iPhone or iPad</h3>
              <p>Open Relay in Safari, tap Share, then choose Add to Home Screen and tap Add.</p>
            </div>
            <div>
              <h3>Android</h3>
              <p>In Chrome, open the browser menu and choose Install app or Add to Home screen.</p>
            </div>
            <p>Use a secure HTTPS address or localhost to install Relay on your device.</p>
          </>
        )}
      </div>
    </Modal>
  )
}

export function AppUpdatePrompt({ activeDialog }: { activeDialog: boolean }) {
  const { toast } = useApp()
  const [update, setUpdate] = useState<{ version: string; highlights: string } | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let mounted = true

    async function checkAppShellVersion() {
      let targetVersion = CURRENT_SHELL_VERSION
      let highlights = DEFAULT_UPDATE_NOTE

      try {
        const res = await fetch('/version.json?t=' + Date.now(), { cache: 'no-store' })
        if (res.ok) {
          const data = (await res.json()) as { shellVersion?: string; highlights?: string }
          if (typeof data.shellVersion === 'string' && data.shellVersion.trim()) {
            targetVersion = data.shellVersion.trim()
          }
          if (typeof data.highlights === 'string' && data.highlights.trim()) {
            highlights = data.highlights.trim()
          }
        }
      } catch {}

      latestKnownShellVersion = targetVersion
      if (!mounted || !isStandalonePwa()) return

      let stored: string | null = null
      let snoozed: string | null = null
      try {
        stored = localStorage.getItem(INSTALLED_SHELL_KEY)
        snoozed = sessionStorage.getItem(SNOOZED_SHELL_KEY)
      } catch {}

      if (stored === targetVersion || snoozed === targetVersion) {
        if (mounted) setUpdate(null)
        return
      }

      const isIos = /\b(iPad|iPhone|iPod)\b/i.test(navigator.userAgent)
      if (isIos && !stored) {
        const legacy = await hasLegacyClientFootprint()
        if (!mounted) return
        if (!legacy) {
          markShellInstalled(targetVersion)
          return
        }
      }

      if (mounted) setUpdate({ version: targetVersion, highlights })
    }

    void checkAppShellVersion()
    function onVisible() {
      if (document.visibilityState === 'visible') void checkAppShellVersion()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      mounted = false
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (!update || activeDialog) return null

  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const isIos = typeof navigator !== 'undefined' && /\b(iPad|iPhone|iPod)\b/i.test(navigator.userAgent)

  function snooze() {
    if (!update) return
    try {
      sessionStorage.setItem(SNOOZED_SHELL_KEY, update.version)
    } catch {}
    setUpdate(null)
  }

  function confirmReinstalled() {
    if (!update) return
    markShellInstalled(update.version)
    setUpdate(null)
    toast('Relay app marked as up to date')
  }

  async function copyWebsiteUrl() {
    try {
      await navigator.clipboard.writeText(origin)
      setCopied(true)
      toast('Website link copied — open ' + (isIos ? 'Safari' : 'Chrome') + ' to reinstall')
      window.setTimeout(() => setCopied(false), 3000)
    } catch {
      toast('Visit ' + origin + ' in ' + (isIos ? 'Safari' : 'Chrome') + ' to reinstall')
    }
  }

  return (
    <Modal
      title="New app update available"
      sub="Reinstall Relay once through your browser to get the upgraded mobile experience."
      close={snooze}
    >
      <div className="modalBody stack">
        <div className="updateHero">
          <span className="updateEmblem" aria-hidden="true">
            <img src="/icon-192.png" alt="" />
          </span>
          <div className="updateHeroText">
            <span className="updatePill">
              <Sparkles size={12} />
              Update v{update.version}
            </span>
            <strong>Relay mobile shell upgraded</strong>
            <p>{update.highlights}</p>
          </div>
        </div>

        <ol className="updateSteps">
          <li>
            <span className="stepNum" aria-hidden="true">
              1
            </span>
            <div>
              <strong>Uninstall this old app</strong>
              <p>Remove the existing Relay icon from your phone’s home screen.</p>
            </div>
          </li>
          <li>
            <span className="stepNum" aria-hidden="true">
              2
            </span>
            <div>
              <strong>Open website in {isIos ? 'Safari' : 'Chrome'}</strong>
              <p className="updateUrl">{origin}</p>
            </div>
          </li>
          <li>
            <span className="stepNum" aria-hidden="true">
              3
            </span>
            <div>
              <strong>Install the latest version</strong>
              <p>
                {isIos
                  ? 'Tap Share in Safari and choose Add to Home Screen.'
                  : 'Tap Install app from the menu (or Add to Home screen in Chrome).'}
              </p>
            </div>
          </li>
        </ol>

        <div className="updateFoot between">
          <button type="button" className="link" onClick={confirmReinstalled}>
            Already reinstalled
          </button>
          <div className="actions">
            <Button onClick={snooze}>Later</Button>
            <Button
              data-focus
              variant="primary"
              icon={copied ? Check : Copy}
              onClick={() => void copyWebsiteUrl()}
            >
              {copied ? 'Link copied' : 'Copy website link'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

export function OtpDigitsInput({
  digits,
  setDigits,
  onClearError,
  autoFocus = false,
  labelId = 'otp-group-label',
}: {
  digits: string[]
  setDigits: React.Dispatch<React.SetStateAction<string[]>>
  onClearError?: () => void
  autoFocus?: boolean
  labelId?: string
}) {
  const otpRefs = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    if (autoFocus) otpRefs.current[0]?.focus()
  }, [autoFocus])

  function handleDigitChange(index: number, raw: string) {
    const clean = raw.replace(/\D/g, '')
    onClearError?.()
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev]
        next[index] = ''
        return next
      })
      return
    }
    if (clean.length > 1) {
      setDigits((prev) => {
        const next = [...prev]
        for (let i = 0; i < clean.length && index + i < 6; i++) {
          next[index + i] = clean[i]
        }
        return next
      })
      otpRefs.current[Math.min(5, index + clean.length - 1)]?.focus()
      return
    }
    setDigits((prev) => {
      const next = [...prev]
      next[index] = clean
      return next
    })
    if (index < 5) otpRefs.current[index + 1]?.focus()
  }

  function handleDigitKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        setDigits((prev) => {
          const next = [...prev]
          next[index] = ''
          return next
        })
      } else if (index > 0) {
        e.preventDefault()
        setDigits((prev) => {
          const next = [...prev]
          next[index - 1] = ''
          return next
        })
        otpRefs.current[index - 1]?.focus()
      }
      onClearError?.()
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault()
      otpRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault()
      otpRefs.current[index + 1]?.focus()
    }
  }

  function handleOtpPaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    e.preventDefault()
    onClearError?.()
    const next = ['', '', '', '', '', '']
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i]
    setDigits(next)
    otpRefs.current[Math.min(5, pasted.length - 1)]?.focus()
  }

  return (
    <div className="otpGrid" role="group" aria-labelledby={labelId}>
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            otpRefs.current[i] = el
          }}
          className="otpInput"
          data-filled={digit ? 'true' : undefined}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1} of 6`}
          value={digit}
          onChange={(e) => handleDigitChange(i, e.target.value)}
          onKeyDown={(e) => handleDigitKeyDown(i, e)}
          onPaste={handleOtpPaste}
          onFocus={(e) => e.currentTarget.select()}
        />
      ))}
    </div>
  )
}

export function SignIn({ error: initial = '' }: { error?: string }) {
  const { establishSession, go, toast } = useApp()
  const [step, setStep] = useState<'email' | 'otp'>('email')
  const [email, setEmail] = useState('')
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [error, err] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [sessionConflict, setSessionConflict] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  const normalized = email.trim().toLowerCase()
  const code = digits.join('')

  async function handleRequestOtp(e: FormEvent) {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(normalized)) {
      err('Enter a valid work email address.')
      return
    }
    setBusy(true)
    err('')
    setSessionConflict(false)
    try {
      const res = await requestOtp(normalized)
      setDigits(['', '', '', '', '', ''])
      setStep('otp')
      setCooldown(res.resendCooldownSeconds ?? 30)
    } catch (e) {
      if (e instanceof ApiError) {
        err(e.message)
      } else {
        err('Unable to send verification code. Try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  function backToEmail() {
    setStep('email')
    setDigits(['', '', '', '', '', ''])
    setSessionConflict(false)
    err('')
    queueMicrotask(() => emailRef.current?.focus())
  }

  async function submitOtp(forceReplace = false) {
    if (code.length < 6) {
      err('Enter the 6-digit verification code.')
      return
    }
    setBusy(true)
    err('')
    try {
      const session = await verifyOtp(normalized, code, forceReplace)
      setSessionConflict(false)
      establishSession(session)
      go('Dashboard')
      toast('Signed in as ' + session.user.name)
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.code === 'SESSION_ALREADY_ACTIVE') {
          setSessionConflict(true)
          err(e.message)
        } else if (e.code === 'OTP_MAX_ATTEMPTS') {
          setDigits(['', '', '', '', '', ''])
          setCooldown(0)
          setSessionConflict(false)
          err(e.message)
        } else {
          setSessionConflict(false)
          err(e.message)
        }
      } else {
        err('Unable to verify code. Please try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault()
    await submitOtp(false)
  }

  async function handleResendOtp() {
    if (cooldown > 0 || busy) return
    setBusy(true)
    err('')
    setSessionConflict(false)
    try {
      const res = await resendOtp(normalized)
      setDigits(['', '', '', '', '', ''])
      setCooldown(res.resendCooldownSeconds ?? 30)
      toast('Verification code sent to ' + normalized)
    } catch (e) {
      err(e instanceof ApiError ? e.message : 'Could not resend verification code.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login">
      <section className="card loginCard">
        <div className="between">
          <Logo />
          <ThemeToggle />
        </div>
        {step === 'email' ? (
          <>
            <h1>Sign in to Relay</h1>
            <p>Enter your work email to receive a one-time verification code.</p>
            <form className="modalBody stack" onSubmit={handleRequestOtp}>
              <Field title="Work email">
                <div className="inputIcon">
                  <Mail size={17} />
                  <input
                    ref={emailRef}
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      err('')
                    }}
                  />
                </div>
              </Field>
              <ErrorText error={error} />
              <Button type="submit" variant="primary" disabled={busy || !email.trim()}>
                {busy ? 'Sending code…' : 'Continue with email'}
                {!busy && <ArrowRight size={16} />}
              </Button>
              <p className="loginFoot">
                <LockKeyhole size={14} />
                <span>Passwordless sign-in with single-use email OTP verification.</span>
              </p>
            </form>
          </>
        ) : (
          <>
            <h1>Check your email</h1>
            <p>
              We sent a 6-digit verification code to{' '}
              <strong className="loginTarget">{normalized}</strong>.
            </p>
            <form className="modalBody stack" onSubmit={handleVerifyOtp}>
              <div className="field">
                <div className="between">
                  <span id="otp-group-label">Verification code</span>
                  <button type="button" className="link" onClick={backToEmail}>
                    Change email
                  </button>
                </div>
                <OtpDigitsInput
                  digits={digits}
                  setDigits={setDigits}
                  autoFocus
                  onClearError={() => {
                    err('')
                    setSessionConflict(false)
                  }}
                />
              </div>
              <ErrorText error={error} />
              {sessionConflict ? (
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy || code.length < 6}
                  onClick={() => void submitOtp(true)}
                >
                  {busy ? 'Replacing session…' : 'Replace other session & sign in'}
                  {!busy && <ArrowRight size={16} />}
                </Button>
              ) : (
                <Button type="submit" variant="primary" disabled={busy || code.length < 6}>
                  {busy ? 'Verifying…' : 'Verify & sign in'}
                  {!busy && <ArrowRight size={16} />}
                </Button>
              )}
              <div className="between loginMeta">
                <button type="button" className="link" onClick={backToEmail}>
                  <ArrowLeft size={15} />
                  Back to email
                </button>
                {cooldown > 0 ? (
                  <span className="resendTimer">Resend code in {cooldown}s</span>
                ) : (
                  <button type="button" className="link" disabled={busy} onClick={handleResendOtp}>
                    Resend code
                  </button>
                )}
              </div>
            </form>
          </>
        )}
      </section>
    </main>
  )
}

export function GlobalSearch() {
  const { admin, firm, manager, db, branches, leads, user, team, open, pages, go, syncFirms } = useApp()
  const [query, set] = useState('')
  const [remoteFirms, setRemoteFirms] = useState<Firm[] | null>(null)

  useEffect(() => {
    if (!admin) return
    let active = true
    const timer = window.setTimeout(() => {
      fetchAdminFirms({ query: query.trim() || undefined, limit: 8 })
        .then((res) => {
          if (!active) return
          setRemoteFirms(res.items)
          syncFirms(res.items)
        })
        .catch(() => {})
    }, 160)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [admin, query, syncFirms])

  const match = (s: string) =>
    s.toLowerCase().replaceAll(' ', '').includes(query.trim().toLowerCase().replaceAll(' ', ''))

  const firmCandidates = admin ? (remoteFirms ?? db.firms.filter((f) => match(f.name))) : []

  const results = [
    ...pages.filter(match).map((page) => ({ name: page, sub: 'Go to page', run: () => go(page) })),
    ...(admin
      ? firmCandidates
          .filter((f) => !query.trim() || match(f.name))
          .map((f) => ({ name: f.name, sub: 'Firm', run: () => open({ type: 'firm', id: f.id }) }))
      : []),
    ...(firm
      ? branches
          .filter((b) => match(b.name + b.city + b.address))
          .map((b) => ({
            name: b.name,
            sub: 'Branch' + (b.city ? ' · ' + b.city : ''),
            run: () => open({ type: 'branch', id: b.id }),
          }))
      : []),
    ...team
      .filter((t) => !admin && t.id !== user.id && match(t.name + t.email))
      .map((t) => ({ name: t.name, sub: t.role, run: () => open({ type: 'details', id: t.id }) })),
    ...leads
      .filter((l) => match(l.name + l.email + l.phone + l.company))
      .slice(0, 8)
      .map((l) => ({
        name: l.name,
        sub: 'Lead · ' + (l.company || l.phone),
        run: () => open({ type: 'lead', id: l.id }),
      })),
  ].slice(0, 12)

  return (
    <Modal title="Search">
      <div
        className="modalBody"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
            e.preventDefault()
            results[0]?.run()
          }
        }}
      >
        <SearchBox
          value={query}
          set={set}
          focus
          placeholder={
            admin
              ? 'Search firms and pages…'
              : firm
                ? 'Search leads, branches, team and pages…'
                : manager
                  ? 'Search leads, team and pages…'
                  : 'Search leads and pages…'
          }
        />
        {results.map((r, i) => (
          <button key={i} className="picker" onClick={r.run}>
            <Person name={r.name} sub={r.sub} />
            <ChevronRight size={16} />
          </button>
        ))}
        {!results.length && <Empty icon={Search} />}
      </div>
    </Modal>
  )
}

export function useAlerts() {
  const { user, leads, events, now, admin, adminAlerts } = useApp()
  if (admin) {
    return {
      key: 'relay-seen-' + user.id,
      due: [],
      recent: adminAlerts.events.slice(0, 5),
      unread: adminAlerts.unread,
    }
  }
  const due =
    user.reminders === false
      ? []
      : leads
          .filter((l) => l.due && l.reminder >= 0 && dueAt(l) - l.reminder * 60000 <= now)
          .sort((a, b) => dueAt(b) - dueAt(a))
  const hasServerAlerts = adminAlerts.events.length > 0
  const sourceEvents = hasServerAlerts ? adminAlerts.events : events
  const recent = sourceEvents.filter((e) => e.actor !== user.id).slice(0, 5)
  const key = 'relay-seen-' + user.id
  const last = typeof window !== 'undefined' ? Number(localStorage.getItem(key)) : 0
  return {
    key,
    due,
    recent,
    unread:
      due.some((l) => dueAt(l) - l.reminder * 60000 > last) ||
      (hasServerAlerts ? adminAlerts.unread : recent.some((e) => e.at > last)),
  }
}

export function Notifications() {
  const { due, recent } = useAlerts()
  const { open, go, toast, markAlertsRead, refreshWorkspace } = useApp()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void refreshWorkspace()
  }, [refreshWorkspace])

  async function handleMarkAllRead() {
    setBusy(true)
    try {
      await markAlertsRead()
      toast('Notifications marked as read')
      open(null)
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Unable to mark notifications as read.', true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Notifications">
      <div className="modalBody stack">
        {due.length > 0 && (
          <div>
            <div className="between">
              <h3>Due reminders ({due.length})</h3>
              <button className="link" onClick={() => go('Follow-ups', { due: 'All' })}>
                View all
              </button>
            </div>
            {due.slice(0, 5).map((l) => (
              <button className="picker" key={l.id} onClick={() => open({ type: 'lead', id: l.id })}>
                <Person
                  name={l.name}
                  sub={l.channel + ' · ' + relativeDate(l.due) + ', ' + timeText(l.time)}
                />
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        )}
        {recent.length > 0 && (
          <div>
            <h3>Recent updates</h3>
            {recent.map((e) => (
              <button
                key={e.id}
                className="picker"
                onClick={() => (e.lead ? open({ type: 'lead', id: e.lead }) : go('Activity'))}
              >
                <Person plain name={e.action} sub={e.note} />
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        )}
        {!recent.length && !due.length ? (
          <Empty title="You’re all caught up" text={'No new reminders for ' + day() + '.'} icon={Bell} />
        ) : (
          <Button disabled={busy} onClick={handleMarkAllRead}>
            Mark all as read
          </Button>
        )}
      </div>
    </Modal>
  )
}

export function Settings() {
  const { user, org, firm, admin, branchName, open, toast, updateUser, refreshWorkspace } = useApp()
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email)
  const [error, err] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingEmail, setPendingEmail] = useState('')
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [otpError, setOtpError] = useState('')
  const [verifyingEmail, setVerifyingEmail] = useState(false)

  useEffect(() => {
    setName(user.name)
    setEmail(user.email)
  }, [user.name, user.email])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (name.trim().length < 2) {
      err('Enter a full name.')
      return
    }
    const nextEmail = email.trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(nextEmail)) {
      err('Enter a valid email address.')
      return
    }
    err('')
    setSaving(true)
    try {
      const res = await updateMyProfile({
        name: name.trim(),
        ...(nextEmail !== user.email.toLowerCase() ? { email: nextEmail } : {}),
      })
      updateUser(res.user)
      if (admin) void refreshWorkspace()
      if (res.emailChangePending && res.pendingEmail) {
        setPendingEmail(res.pendingEmail)
        setOtpDigits(['', '', '', '', '', ''])
        setOtpError('')
        toast('Verification code sent to ' + res.pendingEmail)
      } else {
        toast('Profile saved')
      }
    } catch (e) {
      err(e instanceof ApiError ? e.message : 'Unable to save profile.')
    } finally {
      setSaving(false)
    }
  }

  async function confirmEmailChange(e: FormEvent) {
    e.preventDefault()
    const code = otpDigits.join('')
    if (code.length < 6) {
      setOtpError('Enter the 6-digit verification code.')
      return
    }
    setVerifyingEmail(true)
    setOtpError('')
    try {
      const updated = await verifyMyEmailChange(pendingEmail, code)
      updateUser(updated)
      setEmail(updated.email)
      setPendingEmail('')
      if (admin) void refreshWorkspace()
      toast('Email address updated')
    } catch (e) {
      setOtpError(e instanceof ApiError ? e.message : 'Invalid verification code.')
    } finally {
      setVerifyingEmail(false)
    }
  }

  async function toggleReminders() {
    const nextValue = user.reminders === false
    try {
      const res = await updateMyProfile({ name: user.name, remindersEnabled: nextValue })
      updateUser({ ...res.user, reminders: nextValue })
      toast('Reminder settings saved')
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Unable to update reminder settings.', true)
    }
  }

  return (
    <>
      <Heading title="Settings" sub="Manage your profile and workspace preferences." />
      <div className="settings">
        <section className="card padding stack">
          <h2>Profile</h2>
          <Person
            size={50}
            user={user}
            sub={[user.role, !admin ? branchName(user.branch) : '', org?.name || 'Relay']
              .filter(Boolean)
              .join(' · ')}
          />
          <form className="formGrid" onSubmit={save}>
            <Field title="Full name">
              <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field title="Email">
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <ErrorText error={error} />
            <div className="wide">
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
          {!admin && (
            <label className="check">
              <input type="checkbox" checked={user.reminders !== false} onChange={toggleReminders} />{' '}
              Show in-app follow-up reminders
            </label>
          )}
        </section>
        <div className="accountSettings">
          <ThemeSettings />
          <section className="card padding stack">
            <h2>Account</h2>
            {!admin && !firm && (
              <Button icon={Download} onClick={() => open({ type: 'install' })}>
                Install app
              </Button>
            )}
            <Button icon={LogOut} onClick={() => open({ type: 'logout' })}>
              Log out
            </Button>
          </section>
        </div>
      </div>
      {firm && org && (
        <section className="card">
          <PanelTitle />
          <Capacity org={org} />
        </section>
      )}
      {pendingEmail && (
        <Modal
          title="Verify new email"
          sub={'Enter the 6-digit verification code sent to ' + pendingEmail + '.'}
          close={() => {
            setPendingEmail('')
            setEmail(user.email)
          }}
        >
          <form onSubmit={confirmEmailChange}>
            <div className="modalBody stack">
              <div className="field">
                <span id="email-change-otp-label">Verification code</span>
                <OtpDigitsInput
                  digits={otpDigits}
                  setDigits={setOtpDigits}
                  autoFocus
                  labelId="email-change-otp-label"
                  onClearError={() => setOtpError('')}
                />
              </div>
              <ErrorText error={otpError} />
            </div>
            <FormActions
              ok={verifyingEmail ? 'Verifying…' : 'Verify email'}
              disabled={verifyingEmail || otpDigits.join('').length < 6}
              cancel={() => {
                setPendingEmail('')
                setEmail(user.email)
              }}
            />
          </form>
        </Modal>
      )}
    </>
  )
}

function PanelTitle() {
  return (
    <div className="panelTop">
      <h2>Plan and capacity</h2>
    </div>
  )
}

export function Help() {
  const { firm, manager } = useApp()
  const entries = [
    [
      'How do I sign in with another account?',
      'Choose Log out from your account menu or Settings, then sign in on the login page using that account’s email and one-time verification code.',
    ],
    [
      'How do I track a customer?',
      'Choose Add lead and enter a name and phone number. Select a source and status. Open a lead to log a conversation, change status or schedule a follow-up.',
    ],
    [
      'How do reminders work?',
      'Choose a reminder time when you schedule a follow-up. Due reminders appear under the bell while the app is open. Today includes all appointments today, even those already overdue.',
    ],
    [
      'How are reports calculated?',
      'The date range uses the lead creation date. Conversion rate is converted leads divided by all leads created in the period. Changes compare the current period with the previous period of equal length.',
    ],
    ...(firm || manager
      ? [
          [
            'How do I reassign a lead?',
            'Open a lead and choose Edit lead. Select a new owner under Assigned to, then save.',
          ],
        ]
      : []),
    ...(firm
      ? [
          [
            'How do I manage seats?',
            'Open Team to add members or change reporting lines. Deactivating a member frees their seat. Contact your super admin to increase the number of seats.',
          ],
        ]
      : []),
    [
      'Where is my data saved?',
      'Your account and workspace records are securely stored in the Relay cloud. Each account supports one active session at a time—log out before signing in elsewhere, or confirm replacing your active session on login.',
    ],
  ]
  return (
    <>
      <Heading title="Help & support" sub="Quick answers for your workspace." />
      <section className="card faq">
        {entries.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
    </>
  )
}
