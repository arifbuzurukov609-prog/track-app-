import { useSyncExternalStore } from 'react'

// Tiny hash router: works on GitHub Pages with no server rewrites.
// Routes: #/  #/calendar?view=week&d=2026-12-01  #/day/2026-12-03  #/more  #/more/review

export interface Route {
  path: string[] // e.g. ['day', '2026-12-03']
  query: URLSearchParams
}

function parse(): Route {
  const raw = location.hash.replace(/^#\/?/, '')
  const [p, q = ''] = raw.split('?')
  return { path: p.split('/').filter(Boolean), query: new URLSearchParams(q) }
}

let cached = parse()
let cachedHash = location.hash
const listeners = new Set<() => void>()
window.addEventListener('hashchange', () => {
  cached = parse()
  cachedHash = location.hash
  listeners.forEach((l) => l())
})

export function useRoute(): Route {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => (cachedHash === location.hash ? cached : (cached = parse())),
  )
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  const hash = '#' + (to.startsWith('/') ? to : '/' + to)
  if (opts.replace) history.replaceState(null, '', hash)
  else history.pushState(null, '', hash)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export const href = (to: string) => '#' + (to.startsWith('/') ? to : '/' + to)
