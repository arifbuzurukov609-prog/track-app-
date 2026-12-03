import type { ImportResult } from '../importer/types'
import type { ImportRecord, ScheduledEvent, ScheduledWorkout, TrackDB } from './schema'

export async function fingerprint(data: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  const hash = await crypto.subtle.digest('SHA-256', bytes as BufferSource)
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Merge a parsed workbook into the database.
 * - New workouts are added.
 * - Changed coach text is updated, and the old text is kept in `history`.
 * - Workouts missing from the new file are flagged, never deleted.
 * - Your sessions, reps, races, journal and corrections are not touched.
 */
export async function applyImport(db: TrackDB, parsed: ImportResult, fp: string): Promise<ImportRecord> {
  return db.transaction('rw', [db.imports, db.weeks, db.workouts, db.events], async () => {
    const record: ImportRecord = {
      fileName: parsed.fileName,
      fingerprint: fp,
      importedAt: parsed.importedAt,
      stats: { added: 0, updated: 0, unchanged: 0, missing: 0 },
      warnings: parsed.warnings,
      ignored: parsed.ignored,
    }
    const importId = (await db.imports.add(record)) as number
    record.id = importId

    await db.weeks.bulkPut(parsed.weeks.map((w) => ({ ...w, lastImportId: importId })))

    // --- workouts ---
    const existing = new Map((await db.workouts.toArray()).map((w) => [w.key, w]))
    const seen = new Set<string>()
    const toPut: ScheduledWorkout[] = []
    for (const w of parsed.workouts) {
      seen.add(w.key)
      const prev = existing.get(w.key)
      if (!prev) {
        record.stats.added++
        toPut.push({ ...w, firstImportId: importId, lastImportId: importId, inLatestImport: true, history: [] })
      } else if (prev.rawText !== w.rawText) {
        record.stats.updated++
        toPut.push({
          ...w,
          firstImportId: prev.firstImportId,
          lastImportId: importId,
          inLatestImport: true,
          history: [...prev.history, { rawText: prev.rawText, importId: prev.lastImportId, replacedAt: parsed.importedAt }],
          coachUpdatedAt: parsed.importedAt,
        })
      } else {
        record.stats.unchanged++
        toPut.push({ ...prev, ...w, history: prev.history, coachUpdatedAt: prev.coachUpdatedAt, firstImportId: prev.firstImportId, lastImportId: importId, inLatestImport: true })
      }
    }
    for (const [key, prev] of existing) {
      if (!seen.has(key) && prev.inLatestImport) {
        record.stats.missing++
        toPut.push({ ...prev, inLatestImport: false })
      }
    }
    await db.workouts.bulkPut(toPut)

    // --- events ---
    const prevEvents = new Map((await db.events.toArray()).map((e) => [e.key, e]))
    const evPut: ScheduledEvent[] = parsed.events.map((e) => ({
      ...e,
      firstImportId: prevEvents.get(e.key)?.firstImportId ?? importId,
      lastImportId: importId,
      inLatestImport: true,
    }))
    const newKeys = new Set(parsed.events.map((e) => e.key))
    for (const [key, prev] of prevEvents) if (!newKeys.has(key)) evPut.push({ ...prev, inLatestImport: false })
    await db.events.bulkPut(evPut)

    await db.imports.update(importId, { stats: record.stats })
    return record
  })
}
