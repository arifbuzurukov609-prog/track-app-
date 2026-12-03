import { addDays, todayISO } from '../lib/dates'
import { groupMeta } from '../lib/groups'
import type { Program } from './program'

// Compact snapshot of the schedule for the Scriptable home-screen widget.
// Coach text is copied verbatim; corrections (moved/hidden/regrouped) are already applied.

export const WIDGET_KIND = 'track-widget-v1'

export interface WidgetData {
  kind: typeof WIDGET_KIND
  exportedAt: string
  appUrl: string
  weeks: { start: string; end: string; label?: string; posted: boolean }[]
  days: Record<string, WidgetDay>
}

export interface WidgetDay {
  w: { g: string; n: string; t: string }[] // group key, display name, coach text
  e: { k: 'meet' | 'note'; t: string; ok?: boolean }[]
}

export function buildWidgetData(p: Program, appUrl: string, today = todayISO()): WidgetData {
  const from = addDays(today, -7)
  const days: Record<string, WidgetDay> = {}
  for (const [date, d] of p.days) {
    if (date < from) continue
    const w = d.current.map((x) => ({ g: x.effGroup, n: groupMeta(x.effGroup).name, t: x.rawText.trim() }))
    const e = d.events
      .filter((x) => x.display === 'meet' || x.display === 'note')
      .map((x) => ({
        k: x.display as 'meet' | 'note',
        t: x.text.trim(),
        ...(x.display === 'meet' && x.autoDetected ? { ok: x.confirmed === true } : {}),
      }))
    if (w.length || e.length) days[date] = { w, e }
  }
  return {
    kind: WIDGET_KIND,
    exportedAt: new Date().toISOString(),
    appUrl,
    weeks: p.weeks.map((wk) => ({ start: wk.startDate, end: wk.endDate, label: wk.label, posted: p.postedWeeks.has(wk.id) })),
    days,
  }
}

/**
 * Copy text produced asynchronously. iOS Safari only allows clipboard writes
 * inside the tap itself, so the ClipboardItem is created synchronously with a
 * promise for its contents.
 */
export async function copyAsync(produce: () => Promise<string>): Promise<void> {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    const blob = produce().then((s) => new Blob([s], { type: 'text/plain' }))
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
    return
  }
  await navigator.clipboard.writeText(await produce())
}
