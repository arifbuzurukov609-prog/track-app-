import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { IconChevronRight, IconUpload } from '../components/icons'
import { Button, Card, GroupSwitch, SectionLabel } from '../components/ui'
import { importWorkbookFile } from '../data/importFile'
import { useProgram } from '../data/program'
import { db, type ImportRecord } from '../db/schema'
import { navigate } from '../lib/router'

export function More() {
  const p = useProgram()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ImportRecord | null>(null)
  const [error, setError] = useState<string | null>(null)
  const imports = useLiveQuery(() => db.imports.orderBy('importedAt').reverse().toArray(), [])
  const corrections = useLiveQuery(() => db.workoutCorrections.count(), [])
  const [persisted, setPersisted] = useState<boolean | null>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [result])

  const onFile = async (f?: File) => {
    if (!f) return
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      setResult(await importWorkbookFile(f))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="space-y-7">
      <h1 className="pt-2 font-display text-[28px] font-bold tracking-tight">More</h1>

      <section>
        <SectionLabel>Default groups</SectionLabel>
        <GroupSwitch />
        <p className="mt-2 px-1 text-[13px] text-faint">Applies to Today and the calendar. Saved on this device.</p>
      </section>

      <section>
        <SectionLabel>Coach's schedule</SectionLabel>
        <Card className="p-4">
          <p className="text-[15px] leading-relaxed text-ink-2">
            Import the latest version of the workbook whenever your coach adds workouts. New and changed workouts are merged in. Your corrections and logs are never overwritten.
          </p>
          <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden" onChange={(e) => onFile(e.target.files?.[0])} data-testid="file-input" />
          <Button variant="primary" className="mt-4 w-full" disabled={busy} onClick={() => fileRef.current?.click()}>
            <IconUpload width={20} height={20} /> {busy ? 'Importing…' : p.hasData ? 'Import updated workbook' : 'Import workbook'}
          </Button>
          {error && <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p>}
          {result && (
            <div role="status" className="mt-4 rounded-xl bg-surface-2 p-3 text-[14px]">
              <p className="font-semibold text-ink">Imported {result.fileName}</p>
              <ImportStats r={result} />
            </div>
          )}
        </Card>
      </section>

      {p.hasData && (
        <section>
          <SectionLabel>Check the import</SectionLabel>
          <Card className="divide-y divide-line">
            <button onClick={() => navigate('/more/review')} className="press flex w-full items-center justify-between px-4 py-3.5 text-left">
              <span>
                <span className="block text-[16px]">Review imported workouts</span>
                <span className="block text-[13px] text-muted">
                  Every workout with its source cell{corrections ? ` · ${corrections} corrected` : ''}
                </span>
              </span>
              <IconChevronRight width={18} height={18} className="text-faint" />
            </button>
          </Card>
        </section>
      )}

      {imports && imports.length > 0 && (
        <section>
          <SectionLabel>Import history</SectionLabel>
          <Card className="divide-y divide-line">
            {imports.slice(0, 8).map((r) => (
              <div key={r.id} className="px-4 py-3">
                <div className="flex justify-between gap-3 text-[15px]">
                  <span className="truncate">{r.fileName}</span>
                  <span className="shrink-0 text-muted tabular">{new Date(r.importedAt).toLocaleDateString()}</span>
                </div>
                <ImportStats r={r} />
              </div>
            ))}
          </Card>
        </section>
      )}

      <section>
        <SectionLabel>Storage</SectionLabel>
        <Card className="p-4 text-[14px] leading-relaxed text-muted">
          <p>Your data is stored only on this device, in this browser. Nothing is sent anywhere.</p>
          <p className="mt-2">
            Protected from automatic cleanup:{' '}
            <span className="text-ink-2">{persisted === null ? 'unknown' : persisted ? 'yes' : 'not yet (granted after import or when installed to Home Screen)'}</span>
          </p>
          <p className="mt-2 text-faint">Backup and restore files come in a later phase.</p>
        </Card>
      </section>
    </div>
  )
}

function ImportStats({ r }: { r: ImportRecord }) {
  const s = r.stats
  return (
    <p className="mt-1 text-[13px] text-muted tabular">
      {s.added} new · {s.updated} changed · {s.unchanged} unchanged{s.missing ? ` · ${s.missing} removed by coach` : ''}
      {r.warnings?.length ? ` · ${r.warnings.length} warnings` : ''}
    </p>
  )
}
