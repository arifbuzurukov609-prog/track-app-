import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { CorrectionSheet } from '../components/CorrectionSheet'
import { IconChevronLeft } from '../components/icons'
import { Badge, Card, GroupDot, Segmented, SectionLabel } from '../components/ui'
import { useProgram, type PlanWorkout } from '../data/program'
import { db } from '../db/schema'
import type { Season } from '../importer/types'
import { fmtMonthDay, fmtWeekday } from '../lib/dates'
import { groupMeta } from '../lib/groups'
import { navigate } from '../lib/router'

/** Inspect every imported workout next to its source cell, and fix mistakes. */
export function Review() {
  const p = useProgram()
  const [season, setSeason] = useState<Season>('current')
  const [editing, setEditing] = useState<PlanWorkout | null>(null)
  const last = useLiveQuery(() => db.imports.orderBy('importedAt').last(), [])

  const byWeek = useMemo(() => {
    const m = new Map<string, PlanWorkout[]>()
    for (const w of p.allWorkouts.filter((x) => x.season === season)) m.set(w.weekId, [...(m.get(w.weekId) ?? []), w])
    for (const ws of m.values()) ws.sort((a, b) => a.date.localeCompare(b.date) || a.source.cell.localeCompare(b.source.cell, undefined, { numeric: true }))
    return m
  }, [p.allWorkouts, season])

  return (
    <div className="space-y-5">
      <button onClick={() => navigate('/more')} className="press -ml-1 flex min-h-11 items-center text-[17px] text-accent">
        <IconChevronLeft width={22} height={22} /> More
      </button>
      <h1 className="font-display text-[28px] font-bold tracking-tight">Review import</h1>
      <p className="text-[15px] leading-relaxed text-muted">
        Each workout shows the sheet and cell it came from. Tap one to correct its date or group, or hide it. The coach's text itself is never edited.
      </p>

      {last && (last.warnings?.length || last.ignored?.length) ? (
        <Card className="space-y-2 p-4 text-[14px]">
          {last.warnings?.map((w, i) => (
            <p key={i} className="text-ink-2"><Badge tone="meet">Note</Badge> <span className="text-muted">{w.sheet}{w.cell ? ` ${w.cell}` : ''}:</span> {w.message}</p>
          ))}
          {last.ignored?.length ? (
            <p className="text-muted">{last.ignored.length} empty Flight Crew templates (“hurdlers: / throws: / Jumps:” with nothing filled in) were skipped.</p>
          ) : null}
        </Card>
      ) : null}

      <Segmented label="Season" value={season} onChange={setSeason}
        options={[{ id: 'current', label: 'This season' }, { id: 'last_year', label: 'Last year' }]} />

      {p.weeks.map((wk) => {
        const ws = byWeek.get(wk.id) ?? []
        return (
          <section key={wk.id}>
            <SectionLabel right={<span className="text-[12px] text-faint tabular">{ws.length}</span>}>
              {wk.sheet}{wk.label ? ` · ${wk.label}` : ''}
            </SectionLabel>
            {ws.length === 0 ? (
              <p className="px-1 text-[14px] text-faint">No workouts in this block.</p>
            ) : (
              <Card className="divide-y divide-line">
                {ws.map((w) => (
                  <button key={w.key} onClick={() => setEditing(w)} className="press flex w-full gap-3 px-4 py-3 text-left">
                    <div className="w-14 shrink-0 text-[12px] leading-tight text-muted">
                      <div className="font-semibold uppercase">{fmtWeekday(w.effDate).slice(0, 3)}</div>
                      <div className="tabular">{fmtMonthDay(w.effDate)}</div>
                      <div className="mt-1 font-mono text-[11px] text-faint">{w.source.cell}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-0.5 flex flex-wrap items-center gap-1.5">
                        <GroupDot color={groupMeta(w.effGroup).color} />
                        <span className="text-[13px] font-semibold">{groupMeta(w.effGroup).name}</span>
                        {w.correction?.hidden && <Badge tone="danger">Hidden</Badge>}
                        {w.correction && !w.correction.hidden && <Badge>Corrected</Badge>}
                        {w.coachUpdatedAt && <Badge tone="accent">Updated</Badge>}
                        {!w.inLatestImport && <Badge tone="danger">Removed by coach</Badge>}
                      </div>
                      <p className="line-clamp-2 whitespace-pre-line text-[14px] text-ink-2">{w.rawText.trim()}</p>
                    </div>
                  </button>
                ))}
              </Card>
            )}
          </section>
        )
      })}
      {editing && <CorrectionSheet open onClose={() => setEditing(null)} w={editing} />}
    </div>
  )
}
