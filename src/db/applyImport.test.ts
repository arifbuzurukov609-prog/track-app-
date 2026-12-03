import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ImportedWorkout, ImportResult } from '../importer/types'
import { applyImport } from './applyImport'
import { TrackDB } from './schema'

const hints = { repSets: [], rests: [], targets: [], efforts: [], flags: [] }
const wo = (key: string, rawText: string): ImportedWorkout => ({
  key, weekId: '11.30-12.6', season: 'current', date: key.split('|')[1], weekday: 0,
  group: 'sprints', groupLabel: 'Sprints:', rawText, source: { sheet: '11.30-12.6', cell: 'C5' }, hints,
})
const file = (workouts: ImportedWorkout[]): ImportResult => ({
  fileName: 'w.xlsx', importedAt: new Date().toISOString(), weeks: [], workouts, events: [], warnings: [], ignored: [],
})

let db: TrackDB
beforeEach(async () => {
  db = new TrackDB(`test-${Math.random()}`)
  await db.open()
})

describe('applyImport', () => {
  it('adds, updates with history, flags removed, and never touches your logs', async () => {
    await applyImport(db, file([wo('current|2026-11-30|sprints', '5x300'), wo('current|2026-12-01|sprints', 'hills')]), 'a')
    const sessionId = await db.sessions.add({
      date: '2026-11-30', scheduledKey: 'current|2026-11-30|sprints', plannedTextSnapshot: '5x300',
      status: 'completed', createdAt: '', updatedAt: '',
    })
    await db.workoutCorrections.put({ workoutKey: 'current|2026-12-01|sprints', note: 'fix', updatedAt: '' })

    const rec = await applyImport(db, file([wo('current|2026-11-30|sprints', '6x300'), wo('current|2026-12-02|sprints', 'lift')]), 'b')
    expect(rec.stats).toEqual({ added: 1, updated: 1, unchanged: 0, missing: 1 })

    const changed = await db.workouts.get('current|2026-11-30|sprints')
    expect(changed?.rawText).toBe('6x300')
    expect(changed?.history.map((h) => h.rawText)).toEqual(['5x300'])
    expect((await db.workouts.get('current|2026-12-01|sprints'))?.inLatestImport).toBe(false)

    expect((await db.sessions.get(sessionId))?.plannedTextSnapshot).toBe('5x300')
    expect(await db.workoutCorrections.count()).toBe(1)
  })

  it('re-importing the same file changes nothing', async () => {
    const f = file([wo('current|2026-11-30|sprints', '5x300')])
    await applyImport(db, f, 'a')
    const rec = await applyImport(db, f, 'a')
    expect(rec.stats).toEqual({ added: 0, updated: 0, unchanged: 1, missing: 0 })
    expect((await db.workouts.get('current|2026-11-30|sprints'))?.history).toEqual([])
  })
})
