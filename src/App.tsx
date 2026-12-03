import { useEffect, useState } from 'react'
import { IconCalendar, IconMore, IconToday } from './components/icons'
import { cx } from './components/ui'
import { ProgramContext, useProgramData } from './data/program'
import { todayISO } from './lib/dates'
import { href, useRoute } from './lib/router'
import { Calendar } from './screens/Calendar'
import { Day } from './screens/Day'
import { More } from './screens/More'
import { Review } from './screens/Review'
import { Today } from './screens/Today'

const TABS = [
  { id: '', label: 'Today', Icon: IconToday },
  { id: 'calendar', label: 'Calendar', Icon: IconCalendar },
  { id: 'more', label: 'More', Icon: IconMore },
] as const

/** Current local date; refreshes at midnight and when the app comes back to the foreground. */
function useToday() {
  const [t, setT] = useState(todayISO())
  useEffect(() => {
    const tick = () => setT(todayISO())
    const id = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return t
}

export default function App() {
  const program = useProgramData()
  const route = useRoute()
  const today = useToday()
  const [section, arg] = route.path
  const tab = section === 'day' ? 'calendar' : (section ?? '')

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [section, arg])

  let screen: React.ReactNode
  if (section === 'calendar') screen = <Calendar today={today} />
  else if (section === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(arg ?? '')) screen = <Day date={arg!} today={today} />
  else if (section === 'more' && arg === 'review') screen = <Review />
  else if (section === 'more') screen = <More />
  else screen = <Today today={today} />

  return (
    <ProgramContext.Provider value={program}>
      <div className="min-h-dvh md:flex">
        {/* Desktop sidebar */}
        <nav aria-label="Main" className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-line px-3 py-6 md:flex">
          <div className="mb-6 flex items-center gap-2 px-3">
            <img src="./icons/icon.svg" alt="" className="size-7 rounded-lg" />
            <span className="font-display text-[17px] font-bold tracking-tight">Track</span>
          </div>
          {TABS.map(({ id, label, Icon }) => (
            <a key={id} href={href(`/${id}`)} aria-current={tab === id ? 'page' : undefined}
              className={cx('press mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium',
                tab === id ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink-2')}>
              <Icon width={20} height={20} className={tab === id ? 'text-accent' : undefined} /> {label}
            </a>
          ))}
        </nav>

        <main
          className={cx(
            'mx-auto w-full px-4 pb-[calc(env(safe-area-inset-bottom)+88px)] md:px-8 md:pb-12 md:pt-6',
            section === 'calendar' ? 'max-w-6xl' : 'max-w-2xl',
            section !== 'day' && 'pt-[calc(env(safe-area-inset-top)+8px)]',
          )}
        >
          {screen}
        </main>

        {/* iPhone tab bar */}
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/80 pb-safe backdrop-blur-xl md:hidden">
          <div className="mx-auto flex max-w-md">
            {TABS.map(({ id, label, Icon }) => (
              <a key={id} href={href(`/${id}`)} aria-current={tab === id ? 'page' : undefined}
                className={cx('press flex flex-1 flex-col items-center gap-0.5 pt-2 pb-1.5 text-[10.5px] font-medium',
                  tab === id ? 'text-accent' : 'text-faint')}>
                <Icon width={25} height={25} strokeWidth={tab === id ? 2 : 1.7} />
                {label}
              </a>
            ))}
          </div>
        </nav>
      </div>
    </ProgramContext.Provider>
  )
}
