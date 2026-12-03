import { applyImport, fingerprint } from '../db/applyImport'
import { db, type ImportRecord } from '../db/schema'

/** Parse and merge a workbook chosen by the user. The parser (SheetJS) loads on demand. */
export async function importWorkbookFile(file: File): Promise<ImportRecord> {
  const buf = await file.arrayBuffer()
  const { parseWorkbook } = await import('../importer/parseWorkbook')
  const parsed = parseWorkbook(buf, file.name)
  if (parsed.weeks.length === 0) throw new Error('No weekly sheets found in this file. Is it the coach’s workbook?')
  const rec = await applyImport(db, parsed, await fingerprint(buf))
  // Ask the browser to keep this data (avoids eviction under storage pressure).
  try {
    await navigator.storage?.persist?.()
  } catch {
    /* not supported */
  }
  return rec
}
