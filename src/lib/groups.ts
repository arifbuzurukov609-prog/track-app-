import { useSyncExternalStore } from 'react'
import type { GroupKey } from '../importer/types'

export const GROUP_META: Record<string, { name: string; short: string; color: string }> = {
  sprints: { name: 'Sprints', short: 'SPR', color: 'var(--color-sprints)' },
  mid_d: { name: 'Mid D', short: 'MID', color: 'var(--color-midd)' },
  distance: { name: 'Distance', short: 'DIST', color: 'var(--color-ink-2)' },
  flight_crew: { name: 'Flight Crew', short: 'FC', color: 'var(--color-flight)' },
  hurdlers: { name: 'Hurdlers', short: 'HUR', color: 'var(--color-flight)' },
  throwers: { name: 'Throwers', short: 'THR', color: 'var(--color-flight)' },
  jumpers: { name: 'Jumpers', short: 'JMP', color: 'var(--color-flight)' },
}

export function groupMeta(g: GroupKey) {
  if (GROUP_META[g]) return GROUP_META[g]
  const name = g.replace(/^other:/, '')
  return { name, short: name.slice(0, 3).toUpperCase(), color: 'var(--color-ink-2)' }
}

/** Display order: your groups first. */
export const GROUP_ORDER: GroupKey[] = ['sprints', 'mid_d', 'distance', 'flight_crew', 'hurdlers', 'throwers', 'jumpers']
export const groupRank = (g: GroupKey) => {
  const i = GROUP_ORDER.indexOf(g)
  return i < 0 ? 99 : i
}

// ---- Group filter preference (per device) ----------------------------------

export type GroupFilter = 'both' | 'sprints' | 'mid_d' | 'all'
export const FILTER_OPTIONS: { id: GroupFilter; label: string }[] = [
  { id: 'both', label: 'Both' },
  { id: 'sprints', label: 'Sprints' },
  { id: 'mid_d', label: 'Mid D' },
  { id: 'all', label: 'All' },
]

const KEY = 'track.groupFilter'
const listeners = new Set<() => void>()

function read(): GroupFilter {
  const v = localStorage.getItem(KEY)
  return v === 'sprints' || v === 'mid_d' || v === 'all' ? v : 'both'
}

export function setGroupFilter(f: GroupFilter) {
  localStorage.setItem(KEY, f)
  listeners.forEach((l) => l())
}

export function useGroupFilter(): GroupFilter {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    read,
    () => 'both' as GroupFilter,
  )
}

/** Top-level groups shown for a filter. Flight Crew sub-groups show inside their parent. */
export function filterIncludes(filter: GroupFilter, g: GroupKey): boolean {
  if (filter === 'all') return true
  if (filter === 'both') return g === 'sprints' || g === 'mid_d'
  return g === filter
}
