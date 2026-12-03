import type { RepSetHint, WorkoutFlag, WorkoutHints } from './types'

// Read-only analysis of a coach's description. Nothing here changes the text.

const REP_RE =
  /(?:(\d+(?:\s*-\s*\d+)?)\s*sets?\s+of\s+)?(\d+(?:\s*-\s*\d+)?)\s*x\s*(?:flying\s+|full\s+|half\s+)?(\d{2,4})\s*(?:m\b|meters?\b|'s\b|s\b)?/gi
const REST_RE =
  /(?:\d+(?:\.\d+)?\s*(?:-\s*\d+)?\s*(?:'|’|min(?:ute)?s?|sec(?:ond)?s?|")\s*(?:r\b|rest\b|recovery\b|between\b)?|\bw(?:ith|\/)\s*\d+\s*(?:sec|min)?\b|\d+\s*'\s*r\b|\(\s*\d+\s*["'’]?\s*\))/gi
const TIME_RE = /\b\d{1,2}:\d{2}(?:\.\d+)?(?:-\d{1,2})?\b/g
const EFFORT_RE =
  /\b\d{2,3}\s*%|\b(?:\d+k|mile|\d{3,4}m?|threshold|tempo|goal mile|race)\s+(?:effort|pace)\b|\bat\s+(?:\d+k|mile|\d{3,4})\s+(?:effort|pace)\b/gi

const FLAG_TESTS: [WorkoutFlag, RegExp][] = [
  ['off', /^\s*off\b/i],
  ['optional', /\bor\b|\boptional\b|\bplan b\b/i],
  ['lift', /\b(lift|weight room|WR)\b/],
  ['time_trial', /time trial|\bTT\b/i],
  ['pre_meet', /pre[\s-]?meet/i],
  ['conditional', /\bif\s+(you\s+)?(rac|not)|\bif racing\b|\bif not\b/i],
  ['same_as_other_group', /\bsame as\b/i],
  ['hills', /\bhills?\b/i],
  ['easy_run', /\beasy\b.*\b(run|miles?|treadmill)\b|\b\d(?:-\d)?\s*(?:mile\s+)?easy\b/i],
]

function uniq(xs: string[]): string[] {
  return [...new Set(xs.map((x) => x.trim()).filter(Boolean))]
}

export function extractHints(text: string): WorkoutHints {
  const repSets: RepSetHint[] = []
  for (const m of text.matchAll(REP_RE)) {
    const dist = Number(m[3])
    repSets.push({
      text: m[0].trim(),
      sets: m[1]?.replace(/\s+/g, ''),
      reps: m[2].replace(/\s+/g, ''),
      distanceM: Number.isFinite(dist) ? dist : undefined,
    })
  }
  return {
    repSets,
    rests: uniq([...text.matchAll(REST_RE)].map((m) => m[0])),
    targets: uniq([...text.matchAll(TIME_RE)].map((m) => m[0])),
    efforts: uniq([...text.matchAll(EFFORT_RE)].map((m) => m[0])),
    flags: FLAG_TESTS.filter(([, re]) => re.test(text)).map(([f]) => f),
  }
}

/** Competition detection. "Pre meet" (the day before) is NOT a meet. */
export function looksLikeMeet(text: string): boolean {
  const t = text.replace(/pre[\s-]?meet/gi, '')
  return /\b(invite|invitational|games|champs?|championships?|states\??|NYS|armory|JV races|relays|meet)\b|@/i.test(t)
}

export function looksLikeTimeTrial(text: string): boolean {
  return /time trial|\bTT\b/i.test(text)
}
