import * as XLSX from 'xlsx'
import { extractHints, looksLikeMeet, looksLikeTimeTrial } from './hints'
import type {
  GroupKey,
  ImportedEvent,
  ImportedWeek,
  ImportedWorkout,
  ImportResult,
  ImportWarning,
  Season,
  SourceRef,
} from './types'

// ---------------------------------------------------------------------------
// Layout knowledge (from inspecting "Winter Track Workouts 26-27.xlsx").
// The parser locates everything by label, never by fixed row number, because
// rows and columns drift between sheets.
// ---------------------------------------------------------------------------

const COL_A = 0
const COL_B = 1
const COL_C = 2

const TEMPLATE_LABELS = new Set([
  'type of training:',
  'purpose:',
  'warm-up / dynamic stretch / drills',
  'week of:',
  'last year',
])

const GROUP_LABELS: Record<string, GroupKey> = {
  sprints: 'sprints',
  'mid d': 'mid_d',
  distance: 'distance',
  'flight crew': 'flight_crew',
  hurdlers: 'hurdlers',
  throwers: 'throwers',
  jumpers: 'jumpers',
}

const SUBGROUP_LINE = /^\s*(hurdlers?|throw(?:s|ers)?|jump(?:s|ers)?)\s*:\s*(.*)$/i

const SHORT_DAY = /^(MON|TUES|WEDS|THUR|FRI|SAT|SUN)$/i
const LONG_DAY = /^(mon|tues|wednes|thurs|fri|satur|sun)day,\s*(\d{1,2})\/(\d{1,2})/i
const WEEKDAY_INDEX: Record<string, number> = {
  mon: 0, tues: 1, wednes: 2, thurs: 3, fri: 4, satur: 5, sun: 6,
}
const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
]
const FULL_DATE = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/

// ---------------------------------------------------------------------------

interface Cell {
  r: number
  c: number
  addr: string
  text: string // exact string content ('' never stored)
  date?: Date
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

function normalizeGroupLabel(label: string): GroupKey | undefined {
  return GROUP_LABELS[norm(label).replace(/:$/, '').trim()]
}

function isoFromUTC(y: number, m: number, d: number): string {
  return new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10)
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return isoFromUTC(y, m - 1, d + days)
}

function parseFullDate(text: string): string | undefined {
  const m = FULL_DATE.exec(text.trim())
  if (!m) return undefined
  const month = MONTHS.indexOf(m[1].toLowerCase())
  if (month < 0) return undefined
  return isoFromUTC(Number(m[3]), month, Number(m[2]))
}

function readCells(ws: XLSX.WorkSheet): Cell[] {
  const cells: Cell[] = []
  for (const addr of Object.keys(ws)) {
    if (addr.startsWith('!')) continue
    const cell = ws[addr] as XLSX.CellObject
    if (cell.v === undefined || cell.v === null) continue
    const { r, c } = XLSX.utils.decode_cell(addr)
    if (cell.v instanceof Date) {
      cells.push({ r, c, addr, text: cell.w ?? cell.v.toISOString(), date: cell.v })
      continue
    }
    const text = typeof cell.v === 'string' ? cell.v : (cell.w ?? String(cell.v))
    if (text.trim() === '') continue
    cells.push({ r, c, addr, text })
  }
  return cells.sort((a, b) => a.r - b.r || a.c - b.c)
}

interface DayBlock {
  season: Season
  start: number // first row (inclusive)
  end: number // last row (inclusive)
  weekday: number
  labelMonth: number
  labelDay: number
  labelAddr: string
}

interface Section {
  season: Season
  start: number
  end: number
}

/** Parse the coach's workbook. Pure: no storage side effects. */
export function parseWorkbook(data: ArrayBuffer | Uint8Array, fileName: string): ImportResult {
  const wb = XLSX.read(data, { type: 'array', cellDates: true })
  const result: ImportResult = {
    fileName,
    importedAt: new Date().toISOString(),
    weeks: [],
    workouts: [],
    events: [],
    warnings: [],
    ignored: [],
  }
  const warn = (w: ImportWarning) => result.warnings.push(w)

  // Season start year: learned from the first sheet that has a full date.
  let seasonStartYear: number | undefined

  wb.SheetNames.forEach((sheetName, order) => {
    const cells = readCells(wb.Sheets[sheetName])
    if (cells.length === 0) {
      warn({ sheet: sheetName, message: 'Empty sheet skipped.' })
      return
    }
    const src = (addr: string): SourceRef => ({ sheet: sheetName, cell: addr })

    // --- sections -----------------------------------------------------------
    const maxRow = Math.max(...cells.map((c) => c.r))
    const lyCell = cells.find((c) => c.c === COL_B && norm(c.text) === 'last year')
    const sections: Section[] = lyCell
      ? [
          { season: 'current', start: 0, end: lyCell.r - 1 },
          { season: 'last_year', start: lyCell.r, end: maxRow },
        ]
      : [{ season: 'current', start: 0, end: maxRow }]

    // --- day blocks -----------------------------------------------------------
    const blocks: DayBlock[] = []
    for (const sec of sections) {
      const longs = cells.filter(
        (c) => c.c === COL_A && c.r >= sec.start && c.r <= sec.end && LONG_DAY.test(c.text.trim()),
      )
      longs.forEach((lc) => {
        const m = LONG_DAY.exec(lc.text.trim())!
        const shortAbove = cells.find(
          (c) => c.c === COL_A && c.r === lc.r - 1 && SHORT_DAY.test(c.text.trim()),
        )
        blocks.push({
          season: sec.season,
          start: shortAbove ? lc.r - 1 : lc.r,
          end: sec.end, // fixed below
          weekday: WEEKDAY_INDEX[m[1].toLowerCase()],
          labelMonth: Number(m[2]),
          labelDay: Number(m[3]),
          labelAddr: lc.addr,
        })
      })
    }
    blocks.sort((a, b) => a.start - b.start)
    blocks.forEach((b, i) => {
      const next = blocks[i + 1]
      if (next && next.season === b.season) b.end = next.start - 1
    })
    if (blocks.length === 0) {
      warn({ sheet: sheetName, message: 'No day headers found; sheet skipped.' })
      return
    }

    // --- week start date --------------------------------------------------------
    const firstBlock = blocks[0].start
    const headerCells = cells.filter((c) => c.r < firstBlock)
    let weekStart: string | undefined
    for (const c of headerCells) {
      weekStart = parseFullDate(c.text)
      if (weekStart) break
    }
    const nameMatch = /^(\d{1,2})\.(\d{1,2})/.exec(sheetName)
    if (weekStart) {
      const [y, mo] = weekStart.split('-').map(Number)
      seasonStartYear ??= mo >= 7 ? y : y - 1
    }
    if (nameMatch && seasonStartYear !== undefined) {
      const mo = Number(nameMatch[1])
      const fromName = isoFromUTC(mo >= 7 ? seasonStartYear : seasonStartYear + 1, mo - 1, Number(nameMatch[2]))
      if (!weekStart) {
        weekStart = fromName
        warn({ sheet: sheetName, message: `No "Week of" date found; using sheet name → ${fromName}.` })
      } else if (weekStart !== fromName) {
        warn({ sheet: sheetName, message: `"Week of" date ${weekStart} differs from sheet name (${fromName}). Using "Week of".` })
      }
    }
    if (!weekStart) {
      warn({ sheet: sheetName, message: 'Could not determine week dates; sheet skipped.' })
      return
    }

    const week: ImportedWeek = {
      id: sheetName,
      sheet: sheetName,
      startDate: weekStart,
      endDate: addDays(weekStart, 6),
      order,
    }
    result.weeks.push(week)

    const pushEvent = (e: Omit<ImportedEvent, 'key' | 'weekId'>) => {
      result.events.push({ ...e, key: `${e.source.sheet}!${e.source.cell}#${e.kind}`, weekId: week.id })
    }

    // --- header / non-block cells -------------------------------------------------
    for (const c of cells) {
      if (blocks.some((b) => c.r >= b.start && c.r <= b.end)) continue
      const n = norm(c.text)
      if (TEMPLATE_LABELS.has(n) || c.date || parseFullDate(c.text) || LONG_DAY.test(c.text.trim())) continue
      const season: Season = lyCell && c.r >= lyCell.r ? 'last_year' : 'current'
      if (c.r === 0 && c.c === COL_B) {
        week.label = c.text.trim()
        pushEvent({ season, kind: 'week_label', text: c.text, source: src(c.addr), autoDetected: false })
      } else {
        pushEvent({ season, kind: 'announcement', text: c.text, source: src(c.addr), autoDetected: false })
      }
    }

    // --- day blocks ---------------------------------------------------------------
    const usedKeys = new Map<string, number>()
    for (const b of blocks) {
      const date = addDays(weekStart, b.weekday)
      if (b.season === 'current') {
        const [, lm, ld] = date.split('-').map(Number)
        if (lm !== b.labelMonth || ld !== b.labelDay) {
          warn({
            sheet: sheetName,
            cell: b.labelAddr,
            message: `Day label says ${b.labelMonth}/${b.labelDay} but week math gives ${date}.`,
          })
        }
      }
      const inBlock = cells.filter((c) => c.r >= b.start && c.r <= b.end)
      const rows = new Map<number, Cell[]>()
      for (const c of inBlock) rows.set(c.r, [...(rows.get(c.r) ?? []), c])
      const consumedRows = new Set<number>()

      for (const [row, rowCells] of [...rows].sort((x, y) => x[0] - y[0])) {
        const at = (col: number) => rowCells.find((c) => c.c === col)
        const bCell = at(COL_B)
        const cCell = at(COL_C)
        const bNorm = bCell ? norm(bCell.text) : ''
        const group = bCell ? normalizeGroupLabel(bCell.text) : undefined
        const isTemplateB = TEMPLATE_LABELS.has(bNorm)
        let rowWorkoutKey: string | undefined

        // B: group label, unknown label, or banner
        if (bCell && !group && !isTemplateB) {
          if (cCell) {
            // Unknown label with content, e.g. "Spring Track:" — keep as its own group.
            const label = bCell.text.trim().replace(/:$/, '')
            warn({ sheet: sheetName, cell: bCell.addr, message: `Unrecognized group label "${label}" kept as its own group.` })
            rowWorkoutKey = addWorkout(`other:${label}`, bCell.text, [cCell, ...continuation(row)])
          } else {
            pushEvent({ season: b.season, date, kind: 'announcement', text: bCell.text, source: src(bCell.addr), autoDetected: false })
          }
        } else if (group) {
          const parts = [...(cCell ? [cCell] : []), ...continuation(row)]
          if (parts.length) rowWorkoutKey = addWorkout(group, bCell!.text, parts)
        } else if (cCell && TEMPLATE_LABELS.has(norm(cCell.text))) {
          result.ignored.push({ source: src(cCell.addr), reason: 'Template label in unexpected column', text: cCell.text })
        } else if (cCell && !consumedRows.has(row)) {
          // Text in C on a day-header row is the day's event (meet names are written here).
          const isHeaderRow = rowCells.some((c) => c.c === COL_A && (SHORT_DAY.test(c.text.trim()) || LONG_DAY.test(c.text.trim())))
          pushEvent({ season: b.season, date, kind: 'day_note', text: cCell.text, source: src(cCell.addr), autoDetected: false })
          const noPractice = /\bno (team )?practice\b/i.test(cCell.text)
          if (!noPractice && (isHeaderRow || looksLikeMeet(cCell.text))) {
            pushEvent({ season: b.season, date, kind: 'meet', text: cCell.text, source: src(cCell.addr), autoDetected: true })
          }
        }

        // D and beyond: side notes (template labels skipped)
        for (const c of rowCells) {
          if (c.c <= COL_C) continue
          if (TEMPLATE_LABELS.has(norm(c.text))) continue
          pushEvent({
            season: b.season, date, kind: 'side_note', text: c.text, source: src(c.addr),
            autoDetected: false, relatedWorkoutKey: rowWorkoutKey,
          })
        }
        // A column beyond the day labels (shouldn't happen) — never drop it.
        const aCell = at(COL_A)
        if (aCell && !SHORT_DAY.test(aCell.text.trim()) && !LONG_DAY.test(aCell.text.trim())) {
          pushEvent({ season: b.season, date, kind: 'day_note', text: aCell.text, source: src(aCell.addr), autoDetected: false })
        }
      }

      /**
       * C cells in the rows right below a group label that have no label of their own
       * (e.g. 11.16 C38–C40: one Flight Crew entry typed across three rows).
       * Stops at the next labelled row or day header.
       */
      function continuation(labelRow: number): Cell[] {
        const out: Cell[] = []
        for (let r = labelRow + 1; r <= b.end; r++) {
          const rc = rows.get(r) ?? []
          if (rc.some((c) => c.c === COL_B || (c.c === COL_A && (SHORT_DAY.test(c.text.trim()) || LONG_DAY.test(c.text.trim()))))) break
          const c = rc.find((x) => x.c === COL_C)
          if (c && !TEMPLATE_LABELS.has(norm(c.text))) {
            out.push(c)
            consumedRows.add(r)
          }
        }
        return out
      }

      function addWorkout(group: GroupKey, groupLabel: string, parts: Cell[]): string | undefined {
        const cell = parts[0]
        const raw = parts.map((p) => p.text).join('\n')
        if (group === 'flight_crew' && isEmptyFlightCrewTemplate(raw)) {
          for (const p of parts) result.ignored.push({ source: src(p.addr), reason: 'Empty Flight Crew template', text: p.text })
          return undefined
        }
        let key = `${b.season}|${date}|${group}`
        const n = (usedKeys.get(key) ?? 0) + 1
        usedKeys.set(key, n)
        if (n > 1) {
          key += `#${n}`
          warn({ sheet: sheetName, cell: cell.addr, message: `Second "${groupLabel.trim()}" entry on ${date}; kept both.` })
        }
        const w: ImportedWorkout = {
          key, weekId: week.id, season: b.season, date, weekday: b.weekday,
          group, groupLabel, rawText: raw, hints: extractHints(raw),
          source: parts.length > 1 ? { ...src(cell.addr), extraCells: parts.slice(1).map((p) => p.addr) } : src(cell.addr),
        }
        result.workouts.push(w)
        if (group === 'flight_crew') splitFlightCrew(w)
        if (looksLikeTimeTrial(raw)) {
          pushEvent({ season: b.season, date, kind: 'time_trial', text: raw, source: src(cell.addr), autoDetected: true, relatedWorkoutKey: key })
        }
        if (looksLikeMeet(raw)) {
          pushEvent({ season: b.season, date, kind: 'meet', text: raw, source: src(cell.addr), autoDetected: true, relatedWorkoutKey: key })
        }
        return key
      }

      function splitFlightCrew(parent: ImportedWorkout) {
        let current: { group: GroupKey; label: string; lines: string[] } | undefined
        const parts: NonNullable<typeof current>[] = []
        for (const line of parent.rawText.split('\n')) {
          const m = SUBGROUP_LINE.exec(line)
          if (m) {
            const k = m[1].toLowerCase()
            const g: GroupKey = k.startsWith('hurdl') ? 'hurdlers' : k.startsWith('throw') ? 'throwers' : 'jumpers'
            current = { group: g, label: m[1], lines: [m[2]] }
            parts.push(current)
          } else if (current) {
            current.lines.push(line)
          }
        }
        for (const p of parts) {
          const text = p.lines.join('\n').trim()
          if (!text) continue
          result.workouts.push({
            ...parent,
            key: `${parent.key}>${p.group}`,
            group: p.group,
            groupLabel: p.label,
            rawText: text,
            parentKey: parent.key,
            hints: extractHints(text),
          })
        }
      }
    }
  })

  return result
}

function isEmptyFlightCrewTemplate(raw: string): boolean {
  return raw
    .split('\n')
    .every((line) => line.trim() === '' || (SUBGROUP_LINE.exec(line)?.[2].trim() ?? 'x') === '')
}
