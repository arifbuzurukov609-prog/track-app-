import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useMemo } from 'react'
import { db, type EventCorrection, type ScheduledEvent, type ScheduledWorkout, type WeekRow, type WorkoutCorrection } from '../db/schema'
import type { GroupKey } from '../importer/types'
import { filterIncludes, groupRank, type GroupFilter } from '../lib/groups'

// A read model over the coach's program with your corrections applied.
// The stored program itself is never modified here.

export interface PlanWorkout extends ScheduledWorkout {
  effDate: string
  effGroup: GroupKey
  correction?: WorkoutCorrection
  children: ScheduledWorkout[] // Flight Crew sub-groups
}

export type DisplayEventKind = 'meet' | 'time_trial' | 'note' | 'week_label'

export interface PlanEvent extends ScheduledEvent {
  effDate?: string
  display: DisplayEventKind
  confirmed?: boolean // only meaningful for auto-detected meets / time trials
  correction?: EventCorrection
}

export interface PlanDay {
  date: string
  current: PlanWorkout[]
  lastYear: PlanWorkout[]
  events: PlanEvent[] // current season
  lastYearEvents: PlanEvent[]
}

export interface Program {
  loaded: boolean
  hasData: boolean
  weeks: WeekRow[]
  days: Map<string, PlanDay>
  /** Weeks where the coach has posted at least one current-season workout. */
  postedWeeks: Set<string>
  allWorkouts: PlanWorkout[]
  allEvents: PlanEvent[]
  workoutCorrections: Map<string, WorkoutCorrection>
}

export function useProgramData(): Program {
  const data = useLiveQuery(async () => {
    const [weeks, workouts, events, wc, ec] = await Promise.all([
      db.weeks.orderBy('startDate').toArray(),
      db.workouts.toArray(),
      db.events.toArray(),
      db.workoutCorrections.toArray(),
      db.eventCorrections.toArray(),
    ])
    return { weeks, workouts, events, wc, ec }
  })

  return useMemo(() => buildProgram(data), [data])
}

export function buildProgram(data?: {
  weeks: WeekRow[]
  workouts: ScheduledWorkout[]
  events: ScheduledEvent[]
  wc: WorkoutCorrection[]
  ec: EventCorrection[]
}): Program {
  const empty: Program = {
    loaded: !!data, hasData: false, weeks: [], days: new Map(), postedWeeks: new Set(),
    allWorkouts: [], allEvents: [], workoutCorrections: new Map(),
  }
  if (!data || data.weeks.length === 0) return empty

  const wcMap = new Map(data.wc.map((c) => [c.workoutKey, c]))
  const ecMap = new Map(data.ec.map((c) => [c.eventKey, c]))
  const days = new Map<string, PlanDay>()
  const day = (date: string) => {
    let d = days.get(date)
    if (!d) days.set(date, (d = { date, current: [], lastYear: [], events: [], lastYearEvents: [] }))
    return d
  }

  const childrenOf = new Map<string, ScheduledWorkout[]>()
  for (const w of data.workouts) {
    if (w.parentKey) childrenOf.set(w.parentKey, [...(childrenOf.get(w.parentKey) ?? []), w])
  }

  const allWorkouts: PlanWorkout[] = []
  const postedWeeks = new Set<string>()
  for (const w of data.workouts) {
    if (w.parentKey) continue
    const c = wcMap.get(w.key)
    const pw: PlanWorkout = {
      ...w,
      effDate: c?.date ?? w.date,
      effGroup: c?.group ?? w.group,
      correction: c,
      children: childrenOf.get(w.key) ?? [],
    }
    allWorkouts.push(pw)
    if (c?.hidden || !w.inLatestImport) continue
    if (w.season === 'current') {
      day(pw.effDate).current.push(pw)
      postedWeeks.add(w.weekId)
    } else day(pw.effDate).lastYear.push(pw)
  }

  // Events: a day note that was also detected as a meet is shown once, as the meet.
  const autoBySource = new Set(
    data.events.filter((e) => e.autoDetected).map((e) => `${e.source.sheet}!${e.source.cell}`),
  )
  const allEvents: PlanEvent[] = []
  for (const e of data.events) {
    const c = ecMap.get(e.key)
    let display: DisplayEventKind
    if (e.kind === 'meet') display = 'meet'
    else if (e.kind === 'time_trial') display = 'time_trial'
    else if (e.kind === 'week_label') display = 'week_label'
    else display = 'note'
    if (c?.kind === 'meet') display = 'meet'
    const pe: PlanEvent = { ...e, effDate: c?.date ?? e.date, display, correction: c, confirmed: c?.confirmed }
    allEvents.push(pe)
    if (!e.inLatestImport || !pe.effDate || display === 'week_label') continue
    if (e.kind === 'day_note' && autoBySource.has(`${e.source.sheet}!${e.source.cell}`) && c?.confirmed !== false) {
      continue // shown as the detected meet instead
    }
    if (e.autoDetected && c?.confirmed === false) {
      // dismissed: a dismissed meet from a note still shows as a plain note; one inside a workout disappears
      if (e.relatedWorkoutKey) continue
      pe.display = 'note'
    }
    if (e.season === 'current') day(pe.effDate).events.push(pe)
    else day(pe.effDate).lastYearEvents.push(pe)
  }

  for (const d of days.values()) {
    d.current.sort((a, b) => groupRank(a.effGroup) - groupRank(b.effGroup))
    d.lastYear.sort((a, b) => groupRank(a.effGroup) - groupRank(b.effGroup))
  }

  return {
    loaded: true, hasData: true, weeks: data.weeks, days, postedWeeks, allWorkouts, allEvents,
    workoutCorrections: wcMap,
  }
}

export const ProgramContext = createContext<Program>(buildProgram())
export const useProgram = () => useContext(ProgramContext)

// ---- selectors -------------------------------------------------------------

export function dayFor(p: Program, date: string): PlanDay {
  return p.days.get(date) ?? { date, current: [], lastYear: [], events: [], lastYearEvents: [] }
}

export function visible(ws: PlanWorkout[], filter: GroupFilter): PlanWorkout[] {
  return ws.filter((w) => filterIncludes(filter, w.effGroup))
}

export function weekOf(p: Program, date: string): WeekRow | undefined {
  return p.weeks.find((w) => date >= w.startDate && date <= w.endDate)
}

/** Why a day has nothing to show — never guess a workout. */
export function emptyReason(p: Program, date: string): 'not_in_program' | 'not_posted' | 'none_for_group' {
  const wk = weekOf(p, date)
  if (!wk) return 'not_in_program'
  if (!p.postedWeeks.has(wk.id)) return 'not_posted'
  return 'none_for_group'
}

export function isOffDay(ws: PlanWorkout[]): boolean {
  return ws.length > 0 && ws.every((w) => /^\s*off\s*$/i.test(w.rawText))
}
