import { useState } from 'react'
import { db } from '../db/schema'
import { dayFor, emptyReason, isOffDay, useProgram, visible, type PlanEvent } from '../data/program'
import { FILTER_OPTIONS, useGroupFilter } from '../lib/groups'
import { IconChevronDown, IconFlag, IconHistory, IconNote, IconStopwatch } from './icons'
import { CoachText } from './CoachText'
import { cx } from './ui'
import { WorkoutCard } from './WorkoutCard'

/** Everything planned for one date: events, your groups' workouts, other groups, last year. */
export function DayView({ date }: { date: string }) {
  const p = useProgram()
  const filter = useGroupFilter()
  const d = dayFor(p, date)
  const mine = visible(d.current, filter)
  const others = d.current.filter((w) => !mine.includes(w))
  // A time trial inside a workout is already badged on its card.
  const events = d.events.filter((e) => !(e.display === 'time_trial' && e.relatedWorkoutKey))

  return (
    <div className="space-y-4">
      {events.length > 0 && (
        <div className="space-y-2">
          {events.map((e) => <EventItem key={e.key} e={e} />)}
        </div>
      )}

      {mine.length > 0 ? (
        <div className="space-y-3">
          {isOffDay(mine) && <p className="px-1 text-[15px] text-muted">Rest day.</p>}
          {mine.map((w) => <WorkoutCard key={w.key} w={w} />)}
        </div>
      ) : (
        <EmptyDay date={date} />
      )}

      {others.length > 0 && (
        <Collapsible label={`Other groups · ${others.length}`}>
          <div className="space-y-3">{others.map((w) => <WorkoutCard key={w.key} w={w} muted />)}</div>
        </Collapsible>
      )}

      <LastYear date={date} />
    </div>
  )
}

function EmptyDay({ date }: { date: string }) {
  const p = useProgram()
  const filter = useGroupFilter()
  const reason = emptyReason(p, date)
  const groupName = FILTER_OPTIONS.find((o) => o.id === filter)?.label
  const msg =
    reason === 'not_in_program'
      ? 'Outside the training program.'
      : reason === 'not_posted'
        ? "Coach hasn't posted this week yet."
        : filter === 'both'
          ? 'Nothing scheduled for Sprints or Mid D.'
          : `Nothing scheduled for ${groupName}.`
  return (
    <div className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center">
      <p className="text-[15px] text-ink-2">{msg}</p>
      {reason === 'not_posted' && dayFor(p, date).lastYear.length > 0 && (
        <p className="mt-1 text-[13px] text-muted">Last year's plan for this day is below, for reference only.</p>
      )}
    </div>
  )
}

export function EventItem({ e }: { e: PlanEvent }) {
  if (e.display === 'meet') {
    const unconfirmed = e.autoDetected && e.confirmed === undefined
    return (
      <div className="rounded-2xl border border-meet/25 bg-meet/[0.07] px-4 py-3">
        <div className="flex items-start gap-3">
          <IconFlag className="mt-0.5 shrink-0 text-meet" width={20} height={20} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-meet">{unconfirmed ? 'Possible meet' : 'Competition'}</span>
              {unconfirmed && <span className="text-[12px] text-muted">from schedule</span>}
            </div>
            <CoachText text={e.text} size="md" className="mt-0.5 text-ink" />
          </div>
        </div>
        {unconfirmed && <ConfirmRow e={e} label="Is this a meet?" />}
      </div>
    )
  }
  if (e.display === 'time_trial') {
    return (
      <div className="flex items-center gap-2.5 px-1 text-[14px] text-meet">
        <IconStopwatch width={18} height={18} /> <span className="font-semibold">Time trial</span>
        <span className="truncate text-muted">{e.text.split(/[-–—]/)[0].trim()}</span>
      </div>
    )
  }
  return (
    <div className="flex items-start gap-3 rounded-xl bg-surface px-4 py-2.5">
      <IconNote className="mt-0.5 shrink-0 text-muted" width={18} height={18} />
      <CoachText text={e.text} size="md" />
    </div>
  )
}

function ConfirmRow({ e, label }: { e: PlanEvent; label: string }) {
  const set = (confirmed: boolean) =>
    db.eventCorrections.put({ eventKey: e.key, confirmed, updatedAt: new Date().toISOString() })
  return (
    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-meet/15 pt-2.5 pl-8">
      <span className="text-[13px] text-muted">{label}</span>
      <div className="flex gap-1.5">
        <button onClick={() => set(false)} className="press rounded-lg px-3 py-1.5 text-[13px] font-semibold text-muted">Not a meet</button>
        <button onClick={() => set(true)} className="press rounded-lg bg-meet/15 px-3 py-1.5 text-[13px] font-semibold text-meet">Confirm</button>
      </div>
    </div>
  )
}

function LastYear({ date }: { date: string }) {
  const p = useProgram()
  const filter = useGroupFilter()
  const d = dayFor(p, date)
  const ws = visible(d.lastYear, filter)
  if (ws.length === 0 && d.lastYearEvents.length === 0) return null
  return (
    <Collapsible
      label={<span className="flex items-center gap-2"><IconHistory width={16} height={16} /> Last year · same day</span>}
      tone="history"
    >
      <p className="mb-3 px-1 text-[13px] text-faint">Previous season, for reference. Not part of this week's plan.</p>
      <div className="space-y-2">
        {d.lastYearEvents.map((e) => (
          <div key={e.key} className="flex items-start gap-2 px-1 text-[14px] text-muted">
            {e.display === 'meet' ? <IconFlag width={16} height={16} className="mt-0.5 text-meet/70" /> : <IconNote width={16} height={16} className="mt-0.5" />}
            <span className="whitespace-pre-line">{e.text.trim()}</span>
          </div>
        ))}
        {ws.map((w) => <WorkoutCard key={w.key} w={w} muted />)}
        {ws.length === 0 && <p className="px-1 text-[14px] text-faint">No workout for your groups last year.</p>}
      </div>
    </Collapsible>
  )
}

export function Collapsible({ label, children, tone, defaultOpen = false }: {
  label: React.ReactNode
  children: React.ReactNode
  tone?: 'history'
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={cx('press flex min-h-11 w-full items-center justify-between rounded-xl px-1 text-[14px] font-semibold', tone === 'history' ? 'text-muted' : 'text-ink-2')}
      >
        {label}
        <IconChevronDown width={18} height={18} className={cx('transition-transform duration-200', open && 'rotate-180')} />
      </button>
      {open && <div className="mt-1 animate-fade-in">{children}</div>}
    </div>
  )
}

