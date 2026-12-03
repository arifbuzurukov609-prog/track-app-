import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FILTER_OPTIONS, setGroupFilter, useGroupFilter } from '../lib/groups'
import { IconClose } from './icons'

export function cx(...xs: (string | false | undefined | null)[]) {
  return xs.filter(Boolean).join(' ')
}

/** iOS-style segmented control. */
export function Segmented<T extends string>(props: {
  options: { id: T; label: string }[]
  value: T
  onChange: (v: T) => void
  label: string
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={props.label} className={cx('flex rounded-xl bg-surface-2 p-[3px]', props.className)}>
      {props.options.map((o) => {
        const on = o.id === props.value
        return (
          <button
            key={o.id}
            role="radio"
            aria-checked={on}
            onClick={() => props.onChange(o.id)}
            className={cx(
              'flex-1 rounded-[9px] px-3 py-[7px] text-[13px] font-semibold transition-colors duration-150',
              on ? 'bg-surface-3 text-ink shadow-[0_1px_2px_rgba(0,0,0,0.4)]' : 'text-muted active:text-ink-2',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function GroupSwitch({ className }: { className?: string }) {
  const filter = useGroupFilter()
  return <Segmented label="Training group" options={FILTER_OPTIONS} value={filter} onChange={setGroupFilter} className={className} />
}

export function GroupDot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cx('inline-block size-2 shrink-0 rounded-full', className)} style={{ background: color }} />
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between px-1">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">{children}</h2>
      {right}
    </div>
  )
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-2xl border border-line bg-surface', className)}>{children}</div>
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'meet' | 'danger' }) {
  const tones = {
    neutral: 'bg-surface-3 text-ink-2',
    accent: 'bg-accent/12 text-accent',
    meet: 'bg-meet/12 text-meet',
    danger: 'bg-danger/12 text-danger',
  }
  return <span className={cx('inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold tracking-wide', tones[tone])}>{children}</span>
}

export function Button({
  children, onClick, variant = 'secondary', className, type = 'button', disabled,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  className?: string
  type?: 'button' | 'submit'
  disabled?: boolean
}) {
  const v = {
    primary: 'bg-accent text-black',
    secondary: 'bg-surface-3 text-ink',
    ghost: 'text-ink-2',
    danger: 'bg-danger/15 text-danger',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx('press inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold disabled:opacity-40', v[variant], className)}
    >
      {children}
    </button>
  )
}

/** Bottom sheet on phones, centered dialog on wide screens. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ref.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <div className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex max-h-[88dvh] w-full animate-sheet-in flex-col rounded-t-[22px] border-t border-line-strong bg-surface-2 pb-safe outline-none md:max-w-lg md:animate-fade-in md:rounded-2xl md:border"
      >
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-white/20 md:hidden" />
        <div className="flex items-center justify-between px-5 pt-3 pb-2">
          <h2 className="text-[17px] font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="press -mr-2 grid size-10 place-items-center rounded-full text-muted">
            <IconClose width={20} height={20} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-5">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/** Horizontal swipe on touch devices. */
export function useSwipe(onLeft: () => void, onRight: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: React.TouchEvent) => {
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current
      start.current = null
      if (!s) return
      const dx = e.changedTouches[0].clientX - s.x
      const dy = e.changedTouches[0].clientY - s.y
      if (Math.abs(dx) > 60 && Math.abs(dy) < 45) (dx < 0 ? onLeft : onRight)()
    },
  }
}
