import { Fragment } from 'react'
import { cx } from './ui'

// Shows the coach's words exactly as written. The only change is visual:
// rep schemes, times and rest periods are set in a brighter weight so they
// are easy to spot mid-workout. No text is added, removed or reordered.

const EMPHASIS =
  /(\d+(?:\s*-\s*\d+)?\s*sets?\s+of\s+\d+(?:\s*-\s*\d+)?\s*x\s*\d*\s*(?:m\b)?|\d+(?:\s*-\s*\d+)?\s*x\s*(?:flying\s+|full\s+|half\s+)?\d*\s*(?:m\b|'s\b)?|\d{1,2}:\d{2}(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:'|’|")\s*r?\b|\d+\s*(?:sec|min)\b|\d{2,3}\s*%)/gi

export function CoachText({ text, className, size = 'lg' }: { text: string; className?: string; size?: 'lg' | 'md' }) {
  const display = text.replace(/^\s+|\s+$/g, '')
  const parts = display.split(EMPHASIS)
  return (
    <p
      className={cx(
        'whitespace-pre-line text-ink-2 [overflow-wrap:anywhere]',
        size === 'lg' ? 'text-[17px] leading-[1.55]' : 'text-[15px] leading-[1.5]',
        className,
      )}
    >
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="font-semibold text-ink tabular">{part}</span>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </p>
  )
}
