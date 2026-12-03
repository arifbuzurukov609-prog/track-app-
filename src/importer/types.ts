/** Which block of a weekly sheet a record came from. */
export type Season = 'current' | 'last_year'

/** Canonical group keys. Unknown labels are kept verbatim under `other:<label>`. */
export type GroupKey =
  | 'sprints'
  | 'mid_d'
  | 'distance'
  | 'flight_crew'
  | 'hurdlers'
  | 'throwers'
  | 'jumpers'
  | `other:${string}`

/** Exact location in the workbook, so every record can be traced back. */
export interface SourceRef {
  sheet: string
  cell: string // e.g. "C45"
  /** Continuation cells merged into this record (label cell spans several rows). */
  extraCells?: string[]
}

export interface ImportedWeek {
  id: string // sheet name
  sheet: string
  startDate: string // ISO yyyy-mm-dd (Monday)
  endDate: string
  label?: string // e.g. "Winter Break Week 1", "OPEN PLAY"
  order: number
}

export interface ImportedWorkout {
  /** Stable key used to match records across re-imports. */
  key: string
  weekId: string
  season: Season
  /**
   * Current season: the real calendar date.
   * Last year: the current-season date this reference sits under
   * (the workbook does not record reliable last-year dates).
   */
  date: string
  weekday: number // 0 = Monday … 6 = Sunday
  group: GroupKey
  groupLabel: string // label exactly as written in the sheet
  /** Coach's text exactly as in the cell. Never modified. */
  rawText: string
  source: SourceRef
  /** Set when this workout was split out of a combined Flight Crew cell. */
  parentKey?: string
  hints: WorkoutHints
}

export type EventKind =
  | 'week_label' // B1 tags like "WEEK 1", "Winter Break Week 2"
  | 'announcement' // banners in the group-label column
  | 'day_note' // text written in a day header row
  | 'side_note' // text to the right of a workout (column D+)
  | 'meet' // detected competition (needs user confirmation)
  | 'time_trial' // detected time trial

export interface ImportedEvent {
  key: string
  weekId: string
  season: Season
  date?: string // undefined = applies to the whole week
  kind: EventKind
  text: string // verbatim
  source: SourceRef
  /** Auto-detected kinds (meet / time_trial) start unconfirmed. */
  autoDetected: boolean
  relatedWorkoutKey?: string
}

/** Machine-read hints. Always secondary to rawText; may be incomplete. */
export interface WorkoutHints {
  repSets: RepSetHint[]
  rests: string[]
  targets: string[]
  efforts: string[]
  flags: WorkoutFlag[]
}

export interface RepSetHint {
  text: string // the matched fragment, verbatim
  sets?: string // "2-3"
  reps?: string // "4" or "6-8"
  distanceM?: number
}

export type WorkoutFlag =
  | 'off'
  | 'optional'
  | 'lift'
  | 'time_trial'
  | 'pre_meet'
  | 'conditional'
  | 'same_as_other_group'
  | 'hills'
  | 'easy_run'

export interface ImportWarning {
  sheet: string
  cell?: string
  message: string
}

export interface ImportResult {
  fileName: string
  importedAt: string
  weeks: ImportedWeek[]
  workouts: ImportedWorkout[]
  events: ImportedEvent[]
  warnings: ImportWarning[]
  /** Cells deliberately ignored (template labels, empty Flight Crew templates). */
  ignored: { source: SourceRef; reason: string; text: string }[]
}
