import { CoachText } from '../components/CoachText'
import { DayView } from '../components/DayView'
import { IconChevronRight, IconFlag, IconUpload } from '../components/icons'
import { Button, Card, GroupDot, GroupSwitch, SectionLabel } from '../components/ui'
import { WeekStrip } from '../components/WeekStrip'
import { dayFor, useProgram, visible, weekOf } from '../data/program'
import { addDays, fmtMonthDay, fmtWeekday, relativeLabel } from '../lib/dates'
import { groupMeta, useGroupFilter } from '../lib/groups'
import { href, navigate } from '../lib/router'

export function Today({ today }: { today: string }) {
  const p = useProgram()
  if (!p.loaded) return null
  if (!p.hasData) return <Welcome />

  const wk = weekOf(p, today)
  return (
    <div className="space-y-6">
      <header className="pt-2">
        <div className="flex items-baseline justify-between">
          <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-accent">Today</p>
          {wk?.label && <p className="text-[13px] text-muted">{wk.label}</p>}
        </div>
        <h1 className="mt-0.5 font-display text-[32px] font-bold leading-tight tracking-tight">
          {fmtWeekday(today)}, <span className="text-muted">{fmtMonthDay(today)}</span>
        </h1>
      </header>

      <GroupSwitch />
      <WeekStrip date={today} today={today} />

      <section aria-label="Today's training">
        <DayView date={today} />
      </section>

      <UpNext today={today} />
    </div>
  )
}

function UpNext({ today }: { today: string }) {
  const p = useProgram()
  const filter = useGroupFilter()
  const upcoming: string[] = []
  for (let i = 1; i <= 14 && upcoming.length < 3; i++) {
    const d = addDays(today, i)
    const day = dayFor(p, d)
    if (visible(day.current, filter).length || day.events.some((e) => e.display === 'meet')) upcoming.push(d)
  }
  if (upcoming.length === 0) return null
  return (
    <section>
      <SectionLabel right={<a href={href('/calendar')} className="text-[13px] font-semibold text-accent">Calendar</a>}>Up next</SectionLabel>
      <Card className="divide-y divide-line">
        {upcoming.map((d) => {
          const day = dayFor(p, d)
          const ws = visible(day.current, filter)
          const meet = day.events.find((e) => e.display === 'meet')
          return (
            <button key={d} onClick={() => navigate(`/day/${d}`)} className="press flex w-full items-start gap-3 px-4 py-3.5 text-left">
              <div className="w-12 shrink-0 pt-0.5">
                <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">{relativeLabel(d, today) === 'Tomorrow' ? 'Tmrw' : fmtWeekday(d).slice(0, 3)}</div>
                <div className="tabular text-[20px] font-semibold leading-tight">{Number(d.slice(8))}</div>
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                {meet && (
                  <div className="flex items-center gap-1.5 text-[14px] font-semibold text-meet">
                    <IconFlag width={15} height={15} /> <span className="truncate">{meet.text.trim()}</span>
                  </div>
                )}
                {ws.map((w) => (
                  <div key={w.key} className="flex items-start gap-2">
                    <GroupDot color={groupMeta(w.effGroup).color} className="mt-[7px]" />
                    <CoachText text={w.rawText} size="md" className="line-clamp-2" />
                  </div>
                ))}
              </div>
              <IconChevronRight width={18} height={18} className="mt-1 shrink-0 text-faint" />
            </button>
          )
        })}
      </Card>
    </section>
  )
}

function Welcome() {
  return (
    <div className="flex min-h-[70dvh] flex-col justify-center gap-6 px-2">
      <div>
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-accent">Track</p>
        <h1 className="mt-1 font-display text-[32px] font-bold leading-tight tracking-tight">Load your coach's schedule</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-muted">
          Import the Winter Track Workouts spreadsheet. Everything stays on this device. Nothing is uploaded.
        </p>
      </div>
      <Button variant="primary" onClick={() => navigate('/more')} className="self-start">
        <IconUpload width={20} height={20} /> Import workbook
      </Button>
    </div>
  )
}
