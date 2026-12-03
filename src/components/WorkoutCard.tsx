import { useState } from 'react'
import type { PlanWorkout } from '../data/program'
import { groupMeta } from '../lib/groups'
import { CoachText } from './CoachText'
import { CorrectionSheet } from './CorrectionSheet'
import { IconDots } from './icons'
import { Badge, Card, cx, GroupDot } from './ui'

export function WorkoutCard({
  w, variant = 'full', onOpen, muted,
}: {
  w: PlanWorkout
  variant?: 'full' | 'preview'
  onOpen?: () => void
  muted?: boolean
}) {
  const [fixOpen, setFixOpen] = useState(false)
  const meta = groupMeta(w.effGroup)
  const moved = w.correction?.date && w.correction.date !== w.date
  const regrouped = w.correction?.group && w.correction.group !== w.group
  const hasSubs = w.children.length > 0
  const h = w.hints

  return (
    <Card className={cx('overflow-hidden', muted && 'bg-surface/60')}>
      <div className="flex items-center gap-2.5 pl-4 pr-1.5 pt-3">
        <GroupDot color={meta.color} />
        <span className="text-[13px] font-semibold uppercase tracking-[0.06em]" style={{ color: meta.color }}>
          {meta.name}
        </span>
        <div className="flex flex-1 flex-wrap gap-1.5">
          {w.coachUpdatedAt && <Badge tone="accent">Updated by coach</Badge>}
          {(moved || regrouped) && <Badge>Corrected</Badge>}
          {h.flags.includes('time_trial') && <Badge tone="meet">Time trial</Badge>}
          {h.flags.includes('pre_meet') && <Badge>Pre-meet</Badge>}
        </div>
        <button
          aria-label={`Options for ${meta.name} workout`}
          onClick={(e) => {
            e.stopPropagation()
            setFixOpen(true)
          }}
          className="press grid size-10 place-items-center rounded-full text-faint active:text-ink-2"
        >
          <IconDots width={20} height={20} />
        </button>
      </div>

      <div
        className={cx('px-4 pb-4 pt-1', onOpen && 'press cursor-pointer')}
        onClick={onOpen}
        role={onOpen ? 'button' : undefined}
        tabIndex={onOpen ? 0 : undefined}
        onKeyDown={onOpen ? (e) => e.key === 'Enter' && onOpen() : undefined}
      >
        {hasSubs && variant === 'full' ? (
          <SubGroups w={w} />
        ) : (
          <CoachText text={w.rawText} size={variant === 'preview' ? 'md' : 'lg'} className={variant === 'preview' ? 'line-clamp-3' : undefined} />
        )}

        {variant === 'full' && (h.repSets.length > 0 || h.rests.length > 0 || h.targets.length > 0) && (
          <AtAGlance w={w} />
        )}
        {w.correction?.note && variant === 'full' && (
          <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-[14px] text-muted">
            <span className="font-semibold text-ink-2">Your note: </span>
            {w.correction.note}
          </p>
        )}
      </div>
      {fixOpen && <CorrectionSheet open onClose={() => setFixOpen(false)} w={w} />}
    </Card>
  )
}

function SubGroups({ w }: { w: PlanWorkout }) {
  // Lines before the first sub-group label (e.g. "Same as sprints") stay on top, verbatim.
  const lines = w.rawText.split('\n')
  const firstSub = lines.findIndex((x) => /^\s*(hurdlers?|throw(?:s|ers)?|jump(?:s|ers)?)\s*:/i.test(x))
  const lead = (firstSub === -1 ? lines : lines.slice(0, firstSub)).join('\n').trim()
  return (
    <div className="space-y-3">
      {lead && <CoachText text={lead} />}
      {w.children.map((c) => (
        <div key={c.key}>
          <div className="mb-0.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">{groupMeta(c.group).name}</div>
          <CoachText text={c.rawText} />
        </div>
      ))}
    </div>
  )
}

/** Machine-read summary. Clearly labelled; the coach text above is the source of truth. */
function AtAGlance({ w }: { w: PlanWorkout }) {
  const [open, setOpen] = useState(false)
  const h = w.hints
  const reps = h.repSets.map((r) => r.text)
  return (
    <div className="mt-3 border-t border-line pt-2.5">
      <button onClick={(e) => { e.stopPropagation(); setOpen(!open) }} className="press flex w-full items-center justify-between py-1 text-[13px] text-muted">
        <span>At a glance <span className="text-faint">· auto-read</span></span>
        <span className="text-faint">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <dl className="mt-1.5 grid grid-cols-[72px_1fr] gap-x-3 gap-y-1.5 text-[14px]">
          {reps.length > 0 && <Row k="Reps" v={reps.join(' · ')} />}
          {h.rests.length > 0 && <Row k="Rest" v={h.rests.join(' · ')} />}
          {h.targets.length > 0 && <Row k="Targets" v={h.targets.join(' · ')} />}
          {h.efforts.length > 0 && <Row k="Effort" v={h.efforts.join(' · ')} />}
        </dl>
      )}
    </div>
  )
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <>
    <dt className="text-faint">{k}</dt>
    <dd className="tabular text-ink-2">{v}</dd>
  </>
)
