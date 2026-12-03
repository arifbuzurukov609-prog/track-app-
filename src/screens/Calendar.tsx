import { useSyncExternalStore } from 'react'
import { CoachText } from '../components/CoachText'
import { DayView } from '../components/DayView'
import { IconChevronLeft, IconChevronRight, IconFlag } from '../components/icons'
import { Card, cx, GroupDot, GroupSwitch, Segmented, useSwipe } from '../components/ui'
import { dayFor, useProgram, visible, weekOf, type Program } from '../data/program'
import {
  addDays, addMonths, dayNum, fmtLong, fmtMonthDay, fmtMonthYear, fmtWeekday, monthGrid, startOfMonth, startOfWeek,
} from '../lib/dates'
import { groupMeta, useGroupFilter, type GroupFilter } from '../lib/groups'
import { navigate, useRoute } from '../lib/router'

type View = 'month' | 'week'

const mq = typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)') : undefined
function useWide() {
  return useSyncExternalStore(
    (cb) => {
      mq?.addEventListener('change', cb)
      return () => mq?.removeEventListener('change', cb)
    },
    () => mq?.matches ?? false,
  )
}

export function Calendar({ today }: { today: string }) {
  const { query } = useRoute()
  const wide = useWide()
  const view: View = query.get('view') === 'week' ? 'week' : 'month'
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(query.get('d') ?? '') ? query.get('d')! : today
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(query.get('sel') ?? '') ? query.get('sel')! : today

  const set = (next: { view?: View; d?: string; sel?: string }) => {
    const q = new URLSearchParams({ view: next.view ?? view, d: next.d ?? anchor, sel: next.sel ?? selected })
    navigate(`/calendar?${q}`, { replace: true })
  }
  const step = (n: number) => set({ d: view === 'month' ? addMonths(anchor, n) : addDays(startOfWeek(anchor), 7 * n) })
  const swipe = useSwipe(() => step(1), () => step(-1))
  const open = (d: string) => (wide ? set({ sel: d }) : navigate(`/day/${d}`))

  const title = view === 'month' ? fmtMonthYear(startOfMonth(anchor)) : weekTitle(anchor)

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-8">
      <div className="space-y-4">
        <header className="flex items-end justify-between pt-2">
          <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
          <div className="flex items-center">
            <button onClick={() => set({ d: today, sel: today })} className="press mr-1 rounded-lg px-2.5 py-1.5 text-[15px] font-semibold text-accent">
              Today
            </button>
            <button aria-label="Previous" onClick={() => step(-1)} className="press grid size-10 place-items-center text-ink-2">
              <IconChevronLeft width={22} height={22} />
            </button>
            <button aria-label="Next" onClick={() => step(1)} className="press grid size-10 place-items-center text-ink-2">
              <IconChevronRight width={22} height={22} />
            </button>
          </div>
        </header>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Segmented label="Calendar view" className="sm:w-44" value={view} onChange={(v) => set({ view: v })}
            options={[{ id: 'month', label: 'Month' }, { id: 'week', label: 'Week' }]} />
          <GroupSwitch className="sm:flex-1" />
        </div>

        <div {...swipe} key={`${view}-${anchor}`} className="animate-fade-in">
          {view === 'month' ? (
            <MonthGrid month={anchor} today={today} selected={wide ? selected : undefined} onPick={open} />
          ) : (
            <WeekList start={startOfWeek(anchor)} today={today} onPick={open} />
          )}
        </div>
        {view === 'month' && <Legend />}
      </div>

      {wide && (
        <aside className="sticky top-6 mt-2 max-h-[calc(100dvh-3rem)] self-start overflow-y-auto pb-6">
          <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-accent">{selected === today ? 'Today' : fmtWeekday(selected)}</p>
          <h2 className="mb-4 mt-0.5 font-display text-[22px] font-bold tracking-tight">{fmtLong(selected)}</h2>
          <DayView date={selected} />
        </aside>
      )}
    </div>
  )
}

function weekTitle(anchor: string) {
  const s = startOfWeek(anchor)
  return `${fmtMonthDay(s)} – ${fmtMonthDay(addDays(s, 6))}`
}

function dayMarks(p: Program, filter: GroupFilter, d: string) {
  const day = dayFor(p, d)
  const ws = visible(day.current, filter)
  return {
    groups: [...new Set(ws.filter((w) => !/^\s*off\s*$/i.test(w.rawText)).map((w) => w.effGroup))],
    off: ws.length > 0 && ws.every((w) => /^\s*off\s*$/i.test(w.rawText)),
    meet: day.events.some((e) => e.display === 'meet'),
    tt: day.events.some((e) => e.display === 'time_trial') || ws.some((w) => w.hints.flags.includes('time_trial')),
    inProgram: !!weekOf(p, d),
  }
}

function MonthGrid({ month, today, selected, onPick }: { month: string; today: string; selected?: string; onPick: (d: string) => void }) {
  const p = useProgram()
  const filter = useGroupFilter()
  const days = monthGrid(month)
  const m = month.slice(0, 7)
  return (
    <div>
      <div className="grid grid-cols-7 pb-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-faint">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <div key={i}>{x}</div>)}
      </div>
      <div role="grid" className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const mk = dayMarks(p, filter, d)
          const out = d.slice(0, 7) !== m
          const isToday = d === today
          return (
            <button
              key={d}
              role="gridcell"
              aria-label={`${fmtLong(d)}${mk.meet ? ', competition' : ''}${mk.groups.length ? `, ${mk.groups.length} workouts` : ''}`}
              aria-selected={d === selected}
              onClick={() => onPick(d)}
              className={cx(
                'press relative flex aspect-[1/1.12] flex-col items-center rounded-xl pt-2 sm:aspect-[1/0.9]',
                d === selected ? 'bg-surface-3' : mk.inProgram ? 'bg-surface' : 'bg-transparent',
                out && 'opacity-35',
              )}
            >
              <span
                className={cx(
                  'tabular grid size-7 place-items-center rounded-full text-[15px] font-semibold',
                  isToday ? 'bg-accent text-black' : d < today ? 'text-muted' : 'text-ink',
                )}
              >
                {dayNum(d)}
              </span>
              <span className="mt-auto mb-2 flex h-1.5 items-center gap-[3px]">
                {mk.groups.slice(0, 3).map((g) => <span key={g} className="size-1.5 rounded-full" style={{ background: groupMeta(g).color }} />)}
                {mk.off && <span className="h-[2px] w-2 rounded bg-faint" />}
              </span>
              {(mk.meet || mk.tt) && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-meet" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Legend() {
  const filter = useGroupFilter()
  const items: { color: string; label: string }[] = []
  if (filter === 'both' || filter === 'sprints' || filter === 'all') items.push({ color: groupMeta('sprints').color, label: 'Sprints' })
  if (filter === 'both' || filter === 'mid_d' || filter === 'all') items.push({ color: groupMeta('mid_d').color, label: 'Mid D' })
  if (filter === 'all') items.push({ color: groupMeta('flight_crew').color, label: 'Flight Crew' })
  items.push({ color: 'var(--color-meet)', label: 'Meet / time trial' })
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-[12px] text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5"><GroupDot color={i.color} className="size-1.5" />{i.label}</span>
      ))}
    </div>
  )
}

function WeekList({ start, today, onPick }: { start: string; today: string; onPick: (d: string) => void }) {
  const p = useProgram()
  const filter = useGroupFilter()
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const wk = weekOf(p, start)
  return (
    <div className="space-y-2">
      {wk?.label && <p className="px-1 text-[13px] text-muted">{wk.label}</p>}
      {days.map((d) => {
        const day = dayFor(p, d)
        const ws = visible(day.current, filter)
        const meet = day.events.find((e) => e.display === 'meet')
        const isToday = d === today
        return (
          <Card key={d} className={cx(isToday && 'border-accent/40')}>
            <button onClick={() => onPick(d)} className="press flex w-full gap-3 px-4 py-3.5 text-left">
              <div className="w-11 shrink-0">
                <div className={cx('text-[12px] font-semibold uppercase tracking-wide', isToday ? 'text-accent' : 'text-muted')}>{fmtWeekday(d).slice(0, 3)}</div>
                <div className="tabular text-[22px] font-semibold leading-tight">{dayNum(d)}</div>
              </div>
              <div className="min-w-0 flex-1 space-y-2 pt-0.5">
                {meet && (
                  <div className="flex items-center gap-1.5 text-[14px] font-semibold text-meet">
                    <IconFlag width={15} height={15} /> <span className="line-clamp-2">{meet.text.trim()}</span>
                  </div>
                )}
                {ws.map((w) => (
                  <div key={w.key} className="flex items-start gap-2">
                    <GroupDot color={groupMeta(w.effGroup).color} className="mt-[7px]" />
                    <CoachText text={w.rawText} size="md" className="line-clamp-3" />
                  </div>
                ))}
                {ws.length === 0 && !meet && (
                  <p className="text-[14px] text-faint">{!weekOf(p, d) ? 'Outside program' : p.postedWeeks.has(weekOf(p, d)!.id) ? 'Nothing scheduled' : 'Not posted yet'}</p>
                )}
              </div>
            </button>
          </Card>
        )
      })}
    </div>
  )
}
