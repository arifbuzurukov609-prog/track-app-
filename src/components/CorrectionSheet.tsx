import { useState } from 'react'
import { db } from '../db/schema'
import type { PlanWorkout } from '../data/program'
import type { GroupKey } from '../importer/types'
import { fmtLong } from '../lib/dates'
import { GROUP_ORDER, groupMeta } from '../lib/groups'
import { Button, Sheet } from './ui'

/**
 * Mount only while open, so the form starts from the saved values each time.
 * Fix an import mistake. Corrections are stored separately from the coach's
 * program, so the original stays intact and survives re-imports.
 */
export function CorrectionSheet({ open, onClose, w }: { open: boolean; onClose: () => void; w: PlanWorkout }) {
  const [date, setDate] = useState(w.effDate)
  const [group, setGroup] = useState<GroupKey>(w.effGroup)
  const [hidden, setHidden] = useState(!!w.correction?.hidden)
  const [note, setNote] = useState(w.correction?.note ?? '')

  const save = async () => {
    const changed = date !== w.date || group !== w.group || hidden || note.trim()
    if (!changed) await db.workoutCorrections.delete(w.key)
    else
      await db.workoutCorrections.put({
        workoutKey: w.key,
        date: date !== w.date ? date : undefined,
        group: group !== w.group ? group : undefined,
        hidden: hidden || undefined,
        note: note.trim() || undefined,
        updatedAt: new Date().toISOString(),
      })
    onClose()
  }
  const reset = async () => {
    await db.workoutCorrections.delete(w.key)
    onClose()
  }

  const groups = [...new Set<GroupKey>([...GROUP_ORDER, w.group])]

  return (
    <Sheet open={open} onClose={onClose} title="Workout details">
      <div className="space-y-5">
        <section>
          <div className="mb-1 text-[13px] text-muted">
            From sheet <span className="text-ink-2">{w.source.sheet}</span>, cell <span className="text-ink-2">{w.source.cell}</span>
            {' · '}{w.season === 'current' ? 'This season' : 'Last year (reference)'}
          </div>
          <div className="text-[13px] text-muted">Imported as {groupMeta(w.group).name} on {fmtLong(w.date)}</div>
          <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl bg-bg px-3 py-2.5 font-sans text-[14px] leading-relaxed text-ink-2">{w.rawText}</pre>
        </section>

        {w.history.length > 0 && (
          <section>
            <h3 className="mb-1.5 text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">Earlier versions from coach</h3>
            <div className="space-y-2">
              {w.history.map((h, i) => (
                <div key={i} className="rounded-xl bg-bg px-3 py-2.5">
                  <div className="mb-1 text-[12px] text-faint">Replaced {new Date(h.replacedAt).toLocaleDateString()}</div>
                  <p className="whitespace-pre-wrap text-[14px] text-muted">{h.rawText}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">Fix an import mistake</h3>
          <label className="flex items-center justify-between gap-3">
            <span className="text-[15px]">Date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value || w.date)}
              className="rounded-lg bg-surface-3 px-3 py-2 text-ink [color-scheme:dark]" />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span className="text-[15px]">Group</span>
            <select value={group} onChange={(e) => setGroup(e.target.value as GroupKey)}
              className="rounded-lg bg-surface-3 px-3 py-2 text-ink">
              {groups.map((g) => <option key={g} value={g}>{groupMeta(g).name}</option>)}
            </select>
          </label>
          <label className="flex items-center justify-between gap-3">
            <span className="text-[15px]">Hide from schedule</span>
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} className="size-5 accent-[var(--color-accent)]" />
          </label>
          <label className="block">
            <span className="text-[15px]">Note</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Optional"
              className="mt-1.5 w-full rounded-lg bg-surface-3 px-3 py-2 text-ink placeholder:text-faint" />
          </label>
          <p className="text-[13px] text-faint">The coach's text is never changed. Corrections are saved separately and kept when you re-import.</p>
        </section>

        <div className="flex gap-2">
          {w.correction && <Button variant="ghost" onClick={reset}>Reset</Button>}
          <Button variant="primary" className="flex-1" onClick={save}>Save</Button>
        </div>
      </div>
    </Sheet>
  )
}
