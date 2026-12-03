import { DayView } from '../components/DayView'
import { IconChevronLeft, IconChevronRight } from '../components/icons'
import { GroupSwitch, useSwipe } from '../components/ui'
import { useProgram, weekOf } from '../data/program'
import { addDays, fmtLong, relativeLabel } from '../lib/dates'
import { navigate } from '../lib/router'

export function Day({ date, today }: { date: string; today: string }) {
  const p = useProgram()
  const go = (d: string) => navigate(`/day/${d}`, { replace: true })
  const swipe = useSwipe(() => go(addDays(date, 1)), () => go(addDays(date, -1)))
  const rel = relativeLabel(date, today)
  const wk = weekOf(p, date)

  return (
    <div {...swipe} className="min-h-[70dvh] space-y-5">
      <div className="sticky top-0 z-20 -mx-4 flex items-center justify-between bg-bg/85 px-2 pt-safe backdrop-blur-xl md:static md:mx-0 md:bg-transparent md:px-0 md:backdrop-blur-none">
        <button
          onClick={() => (history.length > 1 ? history.back() : navigate('/calendar'))}
          className="press flex min-h-11 items-center gap-0.5 pr-3 text-[17px] text-accent"
        >
          <IconChevronLeft width={22} height={22} /> Back
        </button>
        <div className="flex">
          <button aria-label="Previous day" onClick={() => go(addDays(date, -1))} className="press grid size-11 place-items-center text-ink-2">
            <IconChevronLeft width={22} height={22} />
          </button>
          <button aria-label="Next day" onClick={() => go(addDays(date, 1))} className="press grid size-11 place-items-center text-ink-2">
            <IconChevronRight width={22} height={22} />
          </button>
        </div>
      </div>

      <header>
        <div className="flex items-baseline justify-between">
          <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-accent">{rel ?? (date < today ? 'Past' : 'Upcoming')}</p>
          {wk?.label && <p className="text-[13px] text-muted">{wk.label}</p>}
        </div>
        <h1 className="mt-0.5 font-display text-[28px] font-bold leading-tight tracking-tight">{fmtLong(date)}</h1>
      </header>

      <GroupSwitch />
      <DayView date={date} />
    </div>
  )
}
