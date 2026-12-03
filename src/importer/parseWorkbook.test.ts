import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { extractHints, looksLikeMeet } from './hints'
import { parseWorkbook } from './parseWorkbook'

// The real workbook is private and git-ignored; these tests run only where it exists.
const WORKBOOK = resolve(__dirname, '../../workouts.xlsx')
const hasWorkbook = existsSync(WORKBOOK)

describe.skipIf(!hasWorkbook)('real workbook import', () => {
  const buf = hasWorkbook ? readFileSync(WORKBOOK) : new Uint8Array()
  const res = parseWorkbook(buf, 'workouts.xlsx')
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true })

  it('finds all 18 weekly sheets with correct Monday start dates', () => {
    expect(res.weeks).toHaveLength(18)
    expect(res.weeks[0]).toMatchObject({ sheet: '11.9-11.15', startDate: '2026-11-09', label: 'OPEN PLAY' })
    expect(res.weeks.find((w) => w.sheet === '12.28-1.3')).toMatchObject({ startDate: '2026-12-28', endDate: '2027-01-03' })
    expect(res.weeks.find((w) => w.sheet === '1.4-1.10')?.startDate).toBe('2027-01-04') // shifted-column sheet
    expect(res.weeks.at(-1)).toMatchObject({ sheet: '3.8-3.14', startDate: '2027-03-08' })
    for (const w of res.weeks) expect(new Date(w.startDate + 'T00:00:00Z').getUTCDay()).toBe(1)
  })

  it('preserves the coach text byte-for-byte', () => {
    for (const w of res.workouts.filter((x) => !x.parentKey)) {
      const cellsText = [w.source.cell, ...(w.source.extraCells ?? [])].map((c) => wb.Sheets[w.source.sheet][c].v)
      expect(cellsText.join('\n')).toBe(w.rawText)
    }
  })

  it('accounts for every non-empty cell (nothing silently dropped)', () => {
    const template = /^(type of training:|purpose:|warm-up \/ dynamic stretch \/ drills|week of:|last year|sprints:|mid d:|distance:|flight crew:?|hurdlers:|throwers:|jumpers:|mon|tues|weds|thur|fri|sat|sun)$/i
    const seen = new Set<string>()
    for (const x of [...res.workouts, ...res.events, ...res.ignored]) {
      seen.add(`${x.source.sheet}!${x.source.cell}`)
      // a group label in column B is covered by the workout in column C of the same row
      if ('rawText' in x) seen.add(`${x.source.sheet}!${x.source.cell.replace(/^C/, 'B')}`)
      for (const c of x.source.extraCells ?? []) seen.add(`${x.source.sheet}!${c}`)
    }
    const missing: string[] = []
    for (const name of wb.SheetNames) {
      const ws = wb.Sheets[name]
      for (const addr of Object.keys(ws)) {
        if (addr.startsWith('!')) continue
        const v = ws[addr].v
        if (v instanceof Date) continue // week-of dates
        const t = String(v ?? '').trim()
        if (!t || template.test(t)) continue
        if (/^\w+day, ?\d{1,2}\/\d{1,2}$/.test(t)) continue // day labels
        if (/^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(t)) continue // week-of dates
        if (!seen.has(`${name}!${addr}`)) missing.push(`${name}!${addr}: ${t.slice(0, 60)}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('keeps last-year workouts separate and aligned to the current week', () => {
    const ly = res.workouts.filter((w) => w.season === 'last_year')
    expect(ly.length).toBeGreaterThan(200)
    for (const w of ly) expect(w.source.cell.match(/\d+/)![0] >= '73' || Number(w.source.cell.slice(1)) >= 73).toBe(true)
    const cur = res.workouts.find((w) => w.season === 'current' && w.date === '2026-11-30' && w.group === 'sprints')
    expect(cur?.rawText).toMatch(/^Mile warm up, plyos, 4x100 strides, 3x40m, 2x flying 40m, 1-2x150m/)
    const prev = res.workouts.find((w) => w.season === 'last_year' && w.date === '2026-11-30' && w.group === 'sprints')
    expect(prev?.rawText).toMatch(/4x200 w\/ 90sec/)
  })

  it('does not invent workouts for blank cells', () => {
    const dec9 = res.workouts.filter((w) => w.season === 'current' && w.date === '2026-12-09')
    expect(dec9).toEqual([])
    expect(res.workouts.some((w) => w.group === 'distance' && w.season === 'current')).toBe(false)
  })

  it('splits combined Flight Crew cells and skips empty templates', () => {
    expect(res.ignored.length).toBeGreaterThan(20)
    for (const i of res.ignored.filter((x) => x.reason === 'Empty Flight Crew template')) expect(i.text.replace(/hurdlers:|throws:|jumps:|\s/gi, '')).toBe('')
    const kids = res.workouts.filter((w) => w.parentKey === 'current|2026-12-03|flight_crew')
    expect(kids.map((k) => k.group)).toEqual(['hurdlers', 'throwers', 'jumpers'])
    expect(kids[0].rawText).toBe('check in - add hurdle drills')
  })

  it('captures meets, time trials and notes in odd places', () => {
    const ev = (kind: string, re: RegExp) => res.events.find((e) => e.kind === kind && re.test(e.text))
    expect(ev('time_trial', /300 TIME TRIAL/)?.date).toBe('2026-11-19')
    expect(ev('meet', /Eastern States/)?.date).toBe('2027-03-02')
    expect(ev('meet', /Millrose/)).toBeDefined()
    expect(res.events.filter((e) => e.text === 'Sanders' && e.kind === 'day_note').map((e) => e.season)).toEqual(['current', 'current', 'last_year', 'last_year'])
    expect(ev('side_note', /Lift at 5:05/)?.date).toBe('2026-12-11')
    expect(ev('announcement', /prospective student/)?.date).toBe('2027-02-17')
    expect(ev('announcement', /THANKSGIVING/)?.date).toBe('2026-11-23')
    expect(res.workouts.some((w) => w.group === 'other:Spring Track' && w.season === 'last_year')).toBe(true)
  })

  it('joins rows that sit under one merged group label', () => {
    const fc = res.workouts.find((w) => w.key === 'current|2026-11-19|flight_crew')
    expect(fc?.rawText).toBe('hurdlers: sprints TT\nthrows: competition throws\nJumps: competition jumps')
    expect(fc?.source.extraCells).toEqual(['C39', 'C40'])
    expect(res.events.some((e) => e.kind === 'day_note' && /competition throws/.test(e.text))).toBe(false)
  })

  it('treats day-header notes as possible meets, except no-practice notes', () => {
    const meets = res.events.filter((e) => e.kind === 'meet' && e.season === 'current').map((e) => e.text.split('\n')[0])
    expect(meets).toEqual(expect.arrayContaining(['Media Day', 'IVY League', 'Millrose Trials', 'HOF Chocolate Milk', 'NYSAIS', 'NBN']))
    expect(res.events.some((e) => e.kind === 'meet' && /No Team Practice/.test(e.text))).toBe(false)
    expect(res.events.some((e) => /Warm-Up/.test(e.text))).toBe(false)
  })

  it('has no date-label mismatches', () => {
    expect(res.warnings.filter((w) => /Day label/.test(w.message))).toEqual([])
  })
})

describe('hints', () => {
  it('reads reps, rest, targets and flags without changing text', () => {
    const t = "2 miles up, drills, 4x100 strides - 3-4 sets of 600, (75\"), 400, (45\"), 200, (3') - boys 1:48, 68, 32"
    const h = extractHints(t)
    expect(h.repSets[0]).toMatchObject({ reps: '4', distanceM: 100 })
    expect(h.targets).toContain('1:48')
    expect(h.rests.length).toBeGreaterThan(0)
    expect(extractHints('Off or 5-8 mile easy run').flags).toEqual(expect.arrayContaining(['off', 'optional', 'easy_run']))
  })
  it('does not treat pre-meet as a meet', () => {
    expect(looksLikeMeet('"Pre meet" - mile warm up')).toBe(false)
    expect(looksLikeMeet('OB Invite (Pent) @ OB')).toBe(true)
  })
})
