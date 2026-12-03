import Dexie, { type EntityTable } from 'dexie'
import type { EventKind, GroupKey, ImportedEvent, ImportedWeek, ImportedWorkout, ImportResult, ImportWarning, Season } from '../importer/types'

// ---------------------------------------------------------------------------
// Coach's program (from the workbook). Re-imports update these; nothing here
// is ever edited by hand. Your fixes live in the *Corrections tables.
// ---------------------------------------------------------------------------

export interface ImportRecord {
  id?: number
  fileName: string
  fingerprint: string // SHA-256 of the file
  importedAt: string
  stats: { added: number; updated: number; unchanged: number; missing: number }
  warnings?: ImportWarning[]
  ignored?: ImportResult['ignored']
}

export type WeekRow = ImportedWeek & { lastImportId: number }

export interface ScheduledWorkout extends ImportedWorkout {
  firstImportId: number
  lastImportId: number
  /** Present in the most recent import? (false = coach removed it; kept for history) */
  inLatestImport: boolean
  /** Earlier versions of the coach's text, oldest first. */
  history: { rawText: string; importId: number; replacedAt: string }[]
  coachUpdatedAt?: string
}

export interface ScheduledEvent extends ImportedEvent {
  firstImportId: number
  lastImportId: number
  inLatestImport: boolean
}

/** Your fixes to import mistakes. Applied on display; survive re-imports. */
export interface WorkoutCorrection {
  workoutKey: string
  date?: string
  group?: GroupKey
  hidden?: boolean // e.g. mis-detected row
  note?: string
  updatedAt: string
}

export interface EventCorrection {
  eventKey: string
  confirmed?: boolean // true = real meet/TT, false = dismissed
  kind?: EventKind
  date?: string
  title?: string
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Your training (never touched by imports).
// ---------------------------------------------------------------------------

export type SessionStatus = 'completed' | 'partial' | 'skipped'

export interface Session {
  id?: number
  date: string
  /** The scheduled workout this session follows (optional: free sessions allowed). */
  scheduledKey?: string
  /** Copy of the coach's text at the time you logged — the plan as you saw it. */
  plannedTextSnapshot?: string
  group?: GroupKey
  title?: string
  status: SessionStatus
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface SetRow {
  id?: number
  sessionId: number
  order: number
  label?: string // e.g. "Set 2", "600-400-200"
  restAfterSec?: number
}

export interface Rep {
  id?: number
  sessionId: number
  setId: number
  order: number
  distanceM: number
  timeSec?: number // undefined = not timed
  restAfterSec?: number
  splitsSec?: number[] // cumulative split times
  effort?: string // "90%", "mile pace" …
  notes?: string
}

export type RaceKind = 'race' | 'time_trial'

/** Official results only. Practice reps never land here automatically. */
export interface RaceResult {
  id?: number
  date: string
  kind: RaceKind
  event: string // "300m", "Mile", custom
  distanceM: number
  timeSec: number
  meet?: string
  venue?: string
  indoor?: boolean
  place?: string
  notes?: string
  eventKey?: string // link to a ScheduledEvent
  sessionId?: number // link to a Session (e.g. time trial day)
  createdAt: string
}

export interface JournalEntry {
  id?: number
  date: string
  energy?: number // 1–5
  fatigue?: number // 1–5
  soreness?: number // 1–5
  sleepHours?: number
  notes?: string
  sessionId?: number
  updatedAt: string
}

export interface Setting {
  key: string
  value: unknown
}

export class TrackDB extends Dexie {
  imports!: EntityTable<ImportRecord, 'id'>
  weeks!: EntityTable<WeekRow, 'id'>
  workouts!: EntityTable<ScheduledWorkout, 'key'>
  events!: EntityTable<ScheduledEvent, 'key'>
  workoutCorrections!: EntityTable<WorkoutCorrection, 'workoutKey'>
  eventCorrections!: EntityTable<EventCorrection, 'eventKey'>
  sessions!: EntityTable<Session, 'id'>
  sets!: EntityTable<SetRow, 'id'>
  reps!: EntityTable<Rep, 'id'>
  races!: EntityTable<RaceResult, 'id'>
  journal!: EntityTable<JournalEntry, 'id'>
  settings!: EntityTable<Setting, 'key'>

  constructor(name = 'track-app') {
    super(name)
    this.version(1).stores({
      imports: '++id, importedAt, fingerprint',
      weeks: 'id, startDate',
      workouts: 'key, date, [season+date], group, weekId, parentKey',
      events: 'key, date, kind, weekId, season',
      workoutCorrections: 'workoutKey',
      eventCorrections: 'eventKey',
      sessions: '++id, date, scheduledKey, status',
      sets: '++id, sessionId',
      reps: '++id, sessionId, setId, distanceM',
      races: '++id, date, distanceM, event, kind',
      journal: '++id, date, sessionId',
      settings: 'key',
    })
  }
}

export const db = new TrackDB()

export type { Season }
