// Track — home screen widget for Scriptable (https://scriptable.app)
//
// SETUP (once)
//   1. In the Track app: More → Widget → "Copy Scriptable script".
//   2. In Scriptable: tap +, paste, name it "Track". Done.
//
// UPDATE THE SCHEDULE (whenever you import a new workbook)
//   1. In the Track app: More → Widget → "Copy schedule".
//   2. Open Scriptable and tap the "Track" script. It saves the data.
//
// ADD THE WIDGET
//   Long-press Home Screen → + → Scriptable → pick a size → Add.
//   Long-press the widget → Edit Widget → Script: Track.
//   Parameter (optional): sprints | mid d | both | all   (default: both)
//
// Everything stays on your phone. No accounts, no API keys.

const KIND = "track-widget-v1"
const FILE = "track-widget-data.json"

const C = {
  bg: new Color("#0A0B0D"),
  ink: new Color("#F2F3F5"),
  ink2: new Color("#C4C8CF"),
  muted: new Color("#8B9099"),
  faint: new Color("#5C616B"),
  accent: new Color("#C8F04B"),
  meet: new Color("#F5B83D"),
  sprints: new Color("#FF7A45"),
  mid_d: new Color("#5AC8FA"),
  other: new Color("#BF8CFF"),
}

const fm = FileManager.local()
const dataPath = fm.joinPath(fm.documentsDirectory(), FILE)

// ---------- data ----------

function loadData() {
  if (!fm.fileExists(dataPath)) return null
  try {
    const d = JSON.parse(fm.readString(dataPath))
    return d && d.kind === KIND ? d : null
  } catch (e) {
    return null
  }
}

async function importFromClipboard() {
  const text = Pasteboard.paste()
  let d = null
  try { d = JSON.parse(text || "") } catch (e) {}
  if (d && d.kind === KIND) {
    fm.writeString(dataPath, text)
    const n = Object.keys(d.days).length
    const a = new Alert()
    a.title = "Schedule saved"
    a.message = `${n} days of workouts. Your widget will update shortly.`
    a.addAction("OK")
    await a.present()
    return true
  }
  return false
}

// ---------- dates (local) ----------

function iso(dt) {
  const p = (n) => String(n).padStart(2, "0")
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`
}
function addDays(dt, n) {
  const x = new Date(dt)
  x.setDate(x.getDate() + n)
  return x
}
function weekdayLabel(dt) {
  return dt.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase()
}
function monthDay(dt) {
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

// ---------- selection ----------

function groupFilter() {
  const p = String(args.widgetParameter || "both").toLowerCase().replace(/[^a-z ]/g, "").trim()
  if (p.startsWith("sprint")) return (g) => g === "sprints"
  if (p.startsWith("mid")) return (g) => g === "mid_d"
  if (p === "all") return () => true
  return (g) => g === "sprints" || g === "mid_d"
}

function dayInfo(data, date, include) {
  const d = data.days[date] || { w: [], e: [] }
  const workouts = d.w.filter((w) => include(w.g))
  const meets = d.e.filter((e) => e.k === "meet")
  const notes = d.e.filter((e) => e.k === "note")
  let empty = null
  if (workouts.length === 0) {
    const wk = data.weeks.find((w) => date >= w.start && date <= w.end)
    empty = !wk ? "Outside the training program" : !wk.posted ? "Coach hasn't posted this week yet" : "Nothing scheduled"
  }
  const wk = data.weeks.find((w) => date >= w.start && date <= w.end)
  return { workouts, meets, notes, empty, weekLabel: wk && wk.label }
}

const isOff = (t) => /^\s*off\s*$/i.test(t)
const colorFor = (g) => C[g] || C.other

// ---------- rendering ----------

function addText(stack, text, font, color, lines) {
  const t = stack.addText(text)
  t.font = font
  t.textColor = color
  if (lines) t.lineLimit = lines
  t.minimumScaleFactor = 0.85
  return t
}

function renderDay(stack, info, family, budget) {
  for (const m of info.meets) {
    const row = stack.addStack()
    row.centerAlignContent()
    addText(row, m.ok === false ? "Possible meet · " : "Meet · ", Font.semiboldSystemFont(12), C.meet)
    addText(row, m.t.replace(/\n+/g, " · "), Font.mediumSystemFont(12), C.meet, 1)
    stack.addSpacer(4)
  }
  if (info.workouts.length === 0) {
    addText(stack, info.empty, Font.systemFont(14), C.muted, 2)
    return
  }
  if (info.workouts.every((w) => isOff(w.t))) {
    addText(stack, "Rest day", Font.semiboldSystemFont(15), C.ink2)
    return
  }
  const each = Math.max(2, Math.floor(budget / info.workouts.length))
  info.workouts.forEach((w, i) => {
    if (i > 0) stack.addSpacer(family === "small" ? 4 : 6)
    if (family !== "small" || info.workouts.length > 1) {
      addText(stack, w.n.toUpperCase(), Font.semiboldSystemFont(10), colorFor(w.g))
      stack.addSpacer(1)
    }
    addText(stack, w.t, Font.systemFont(family === "small" ? 12 : 13), C.ink, each)
  })
}

function buildWidget(data) {
  const family = config.widgetFamily || "large"
  const w = new ListWidget()
  w.backgroundColor = C.bg
  w.setPadding(14, 15, 12, 15)

  const now = new Date()
  const today = iso(now)
  // refresh just after midnight
  const midnight = new Date(now)
  midnight.setHours(24, 1, 0, 0)
  w.refreshAfterDate = midnight

  if (!data) {
    addText(w, "TRACK", Font.semiboldSystemFont(11), C.accent)
    w.addSpacer(6)
    addText(w, "No schedule yet", Font.semiboldSystemFont(15), C.ink)
    w.addSpacer(4)
    addText(w, "Track app → More → Copy schedule, then run this script in Scriptable.", Font.systemFont(12), C.muted, 4)
    return w
  }

  const include = groupFilter()
  const info = dayInfo(data, today, include)
  w.url = `${data.appUrl}#/day/${today}`

  const head = w.addStack()
  head.centerAlignContent()
  addText(head, `${weekdayLabel(now)} · ${monthDay(now).toUpperCase()}`, Font.semiboldSystemFont(11), C.accent)
  head.addSpacer()
  if (info.weekLabel && family !== "small") addText(head, info.weekLabel, Font.mediumSystemFont(11), C.muted, 1)
  w.addSpacer(family === "small" ? 5 : 7)

  const budget = family === "small" ? 7 : family === "medium" ? 6 : 12
  renderDay(w, info, family, budget)

  if (family === "large") {
    const tmrw = addDays(now, 1)
    const t = dayInfo(data, iso(tmrw), include)
    w.addSpacer()
    addText(w, `TOMORROW · ${monthDay(tmrw).toUpperCase()}`, Font.semiboldSystemFont(10), C.muted)
    w.addSpacer(3)
    const preview = t.meets.length ? "Meet: " + t.meets[0].t.split("\n")[0]
      : t.workouts.length ? t.workouts.map((x) => (t.workouts.length > 1 ? x.n + ": " : "") + x.t).join("\n")
      : t.empty
    addText(w, preview, Font.systemFont(12), C.ink2, 3)
  } else {
    w.addSpacer()
  }
  return w
}

// ---------- main ----------

if (config.runsInWidget) {
  Script.setWidget(buildWidget(loadData()))
} else {
  const imported = await importFromClipboard()
  const data = loadData()
  if (!imported && !data) {
    const a = new Alert()
    a.title = "No schedule found"
    a.message = "In the Track app, go to More → Widget → Copy schedule. Then run this script again."
    a.addAction("OK")
    await a.present()
  }
  await buildWidget(data).presentLarge()
}
Script.complete()
