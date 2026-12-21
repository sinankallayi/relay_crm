import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ButtonHTMLAttributes,
  type ChangeEvent,
} from 'react'
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Inbox,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { User } from './model'
import { useApp } from './context'

export function Logo() {
  return (
    <span className="logo">
      <img src="/relay.svg" alt="" />
      Relay
    </span>
  )
}
export function Avatar({ user, name, size = 34 }: { user?: User; name?: string; size?: number }) {
  const label = user?.name || name || '?'
  const color = ['blue', 'pink', 'purple', 'teal', 'orange', 'indigo'][
    (label.charCodeAt(0) + label.length) % 6
  ]
  return (
    <span
      aria-hidden
      className={'avatar ' + color}
      style={{ width: size, height: size, fontSize: size * 0.35 }}
    >
      {user?.avatarUrl ? (
        <img src={user.avatarUrl} alt="" />
      ) : user?.photo ? (
        <img src={'/people/' + user.photo + '.jpg'} alt="" />
      ) : (
        label
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((s) => s[0])
          .join('')
          .toUpperCase()
      )}
    </span>
  )
}
export function Person({
  user,
  sub,
  name,
  size,
  plain,
}: {
  user?: User
  sub?: string
  name?: string
  size?: number
  plain?: boolean
}) {
  return (
    <span className="person">
      {!plain && <Avatar user={user} name={name} size={size} />}
      <span className="personText">
        <span>{user?.name || name || 'Unassigned'}</span>
        {sub && <small>{sub}</small>}
      </span>
    </span>
  )
}
export function Badge({ value }: { value: string }) {
  return (
    <span className={'badge ' + value.toLowerCase().replaceAll(' ', '-')}>
      <i />
      {value}
    </span>
  )
}
export function Button({
  icon: Icon,
  children,
  variant = '',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon; variant?: string }) {
  return (
    <button type="button" className={'btn ' + variant + ' ' + className} {...props}>
      {Icon && <Icon size={17} />}
      {children}
    </button>
  )
}
export function IconButton({
  icon: Icon,
  label,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button type="button" className={'iconBtn ' + className} title={label} aria-label={label} {...props}>
      <Icon size={19} />
    </button>
  )
}
export function Heading({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
export function PanelTop({
  title,
  more,
  action,
  children,
}: {
  title: string
  more?: string
  action?: () => void
  children?: ReactNode
}) {
  return (
    <div className="panelTop">
      <h2>{title}</h2>
      {more && (
        <button className="link" onClick={action}>
          {more}
          <ArrowRight size={16} />
        </button>
      )}
      {children}
    </div>
  )
}
export function Empty({
  title = 'No results found',
  text = 'Try a different search or change your filters.',
  children,
  icon: Icon = Inbox,
}: {
  title?: string
  text?: string
  children?: ReactNode
  icon?: LucideIcon
}) {
  return (
    <div className="empty">
      <div>
        <Icon size={23} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  )
}
export function ErrorText({ error }: { error: string }) {
  return error ? (
    <div className="error" role="alert">
      <AlertCircle size={17} />
      {error}
    </div>
  ) : null
}
export function Modal({
  title,
  sub,
  children,
  close,
  big = false,
}: {
  title: string
  sub?: string
  children: ReactNode
  close?: () => void
  big?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const app = useApp()
  const dismiss = close || (() => app.open(null))
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLElement>('[data-focus]')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={big ? 'big' : ''}
      aria-labelledby="dialog-title"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === ref.current) dismiss()
      }}
    >
      <div className="modalInside">
        <div className="modalHeader">
          <div>
            <h2 id="dialog-title">{title}</h2>
            {sub && <p>{sub}</p>}
          </div>
          <IconButton icon={X} label="Close dialog" onClick={dismiss} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function FormActions({
  ok = 'Save changes',
  cancel,
  onOk,
  disabled,
  danger,
}: {
  ok?: string
  cancel?: () => void
  onOk?: () => void
  disabled?: boolean
  danger?: boolean
}) {
  const app = useApp()
  return (
    <div className="formActions">
      <Button onClick={cancel || (() => app.open(null))}>Cancel</Button>
      <Button
        variant={danger ? 'danger' : 'primary'}
        type={onOk ? 'button' : 'submit'}
        onClick={onOk}
        disabled={disabled}
      >
        {ok}
      </Button>
    </div>
  )
}
export function Field({
  title,
  children,
  wide,
  hint,
}: {
  title: string
  children: ReactNode
  wide?: boolean
  hint?: string
}) {
  return (
    <label className={'field' + (wide ? ' wide' : '')}>
      <span>{title}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
export function SearchBox({
  value,
  set,
  placeholder = 'Search…',
  focus = false,
}: {
  value: string
  set: (v: string) => void
  placeholder?: string
  focus?: boolean
}) {
  return (
    <div className="searchBox">
      <Search size={17} />
      <input
        data-focus={focus || undefined}
        aria-label={placeholder}
        value={value}
        type="search"
        placeholder={placeholder}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  )
}
export type Option = string | [string, string]
export function Select({
  value,
  set,
  options,
  label,
  icon: Icon,
  disabled,
}: {
  value: string
  set: (v: string) => void
  options: Option[]
  label: string
  icon?: LucideIcon
  disabled?: boolean
}) {
  return (
    <span className={'select ' + (Icon ? 'hasIcon' : '')}>
      {Icon && <Icon size={16} />}
      <select
        disabled={disabled}
        aria-label={label}
        value={value}
        onChange={(e: ChangeEvent<HTMLSelectElement>) => set(e.target.value)}
      >
        {options.map((o) =>
          Array.isArray(o) ? (
            <option key={o[0]} value={o[0]}>
              {o[1]}
            </option>
          ) : (
            <option key={o}>{o}</option>
          ),
        )}
      </select>
      <ChevronDown size={15} />
    </span>
  )
}
export function Pager({
  total,
  index,
  set,
  size = 10,
}: {
  total: number
  index: number
  set: (n: number) => void
  size?: number
}) {
  const count = Math.ceil(total / size)
  if (!count) return null
  return (
    <div className="pager">
      <span>
        {index * size + 1}–{Math.min(total, (index + 1) * size)} of {total.toLocaleString()}
      </span>
      <div>
        <IconButton
          label="Previous page"
          icon={ChevronLeft}
          disabled={!index}
          onClick={() => set(index - 1)}
        />{' '}
        {index + 1} / {count}{' '}
        <IconButton
          label="Next page"
          icon={ChevronRight}
          disabled={index + 1 >= count}
          onClick={() => set(index + 1)}
        />
      </div>
    </div>
  )
}
export type Choice = {
  text: string
  icon?: LucideIcon
  run: () => void
  selected?: boolean
  danger?: boolean
}
export function Menu({
  children,
  items,
  label = 'More options',
  className = '',
}: {
  children?: ReactNode
  items: Choice[]
  label?: string
  className?: string
}) {
  const [pos, set] = useState<{ left: number; top?: number; bottom?: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!pos) return
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) set(null)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        set(null)
        ref.current?.querySelector('button')?.focus()
      }
    }
    const hide = () => set(null)
    // Delayed scroll events can follow a route change after this menu has opened.
    const button = ref.current?.querySelector('button')
    const anchor = button?.getBoundingClientRect()
    const scroll = () => {
      const next = button?.getBoundingClientRect()
      if (
        next &&
        anchor &&
        (Math.abs(next.top - anchor.top) > 1 || Math.abs(next.left - anchor.left) > 1)
      )
        hide()
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    window.addEventListener('resize', hide)
    window.addEventListener('scroll', scroll, true)
    ref.current?.querySelector<HTMLButtonElement>('.menuList button')?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
      window.removeEventListener('resize', hide)
      window.removeEventListener('scroll', scroll, true)
    }
  }, [pos])
  return (
    <div
      ref={ref}
      className="menu"
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(null)
      }}
    >
      <button
        className={className || 'iconBtn'}
        aria-label={children ? undefined : label}
        aria-expanded={!!pos}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          set(
            pos
              ? null
              : {
                  left: Math.min(innerWidth - 222, Math.max(12, r.right - 210)),
                  ...(innerHeight - r.bottom < items.length * 40 + 20 && r.top > innerHeight / 2
                    ? { bottom: innerHeight - r.top + 6 }
                    : { top: r.bottom + 6 }),
                },
          )
        }}
      >
        {children || <Ellipsis size={19} />}
      </button>
      {pos && (
        <div className="menuList" style={pos}>
          {items.map(({ text, run, icon: Icon, selected, danger }) => (
            <button
              key={text}
              className={danger ? 'red' : ''}
              onClick={() => {
                set(null)
                run()
              }}
            >
              {Icon && <Icon size={16} />}
              {text}
              {selected && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export function Skeleton() {
  return (
    <div className="skeleton" role="status" aria-label="Loading workspace">
      <div />
      {[1, 2, 3, 4, 5, 6, 7].map((v) => (
        <div key={v} />
      ))}
    </div>
  )
}
