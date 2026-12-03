import { dayFor, useProgram, visible } from '../data/program'
import { addDays, dayNum, fmtWeekdayShort, startOfWeek } from '../lib/dates'
import { groupMeta, useGroupFilter } from '../lib/groups'
import { href } from '../lib/router'
import { cx } from './ui'

/** Mon–Sun strip with a dot per scheduled group. Tap a day to open it. */
export function WeekStrip({ date, today, selected }: { date: string; today: string; selected?: string }) {
  const p = useProgram()
  const filter = useGroupFilter()
  const start = startOfWeek(date)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  return (
    <nav aria-label="This week" className="grid grid-cols-7 gap-1">
      {days.map((d) => {
        const day = dayFor(p, d)
        const ws = visible(day.current, filter).filter((w) => !/^\s*off\s*$/i.test(w.rawText))
        const meet = day.events.some((e) => e.display === 'meet')
        const isToday = d === today
        const isSel = d === (selected ?? today)
        return (
          <a
            key={d}
            href={href(`/day/${d}`)}
            aria-label={d}
            aria-current={isToday ? 'date' : undefined}
            className={cx(
              'press flex flex-col items-center gap-1 rounded-xl py-2',
              isSel ? 'bg-surface-3' : 'active:bg-surface-2',
            )}
          >
            <span className={cx('text-[11px] font-semibold uppercase tracking-wide', isToday ? 'text-accent' : 'text-faint')}>
              {fmtWeekdayShort(d).slice(0, 1)}
            </span>
            <span className={cx('tabular text-[17px] font-semibold', isToday ? 'text-accent' : d < today ? 'text-muted' : 'text-ink')}>
              {dayNum(d)}
            </span>
            <span className="flex h-1.5 items-center gap-[3px]">
              {ws.slice(0, 3).map((w) => (
                <span key={w.key} className="size-1.5 rounded-full" style={{ background: groupMeta(w.effGroup).color }} />
              ))}
              {meet && <span className="size-1.5 rounded-full bg-meet" />}
            </span>
          </a>
        )
      })}
    </nav>
  )
}
