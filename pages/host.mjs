// Stands in for Orca on the web. The office itself is the plugin's own code from
// src/. This answers its requests, keeps choices in this browser, and lets the
// invented team get on with its day.
import { tidy, valid } from '../src/calendar.mjs'
import { LANGS, spoken } from '../src/language.mjs'
import { team, beats } from './team.mjs'

const REPO = 'https://github.com/oil-oil/oil-orca-office'
const KEY = 'oil-office-demo'
const BEAT = 11_000
const locale = navigator.language

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {}
  } catch {
    return {}
  }
}
const stored = load()
const saved = {
  theme: typeof stored.theme === 'string' ? stored.theme : '',
  lang: LANGS.includes(stored.lang) ? stored.lang : 'auto',
  scene: tidy(stored.scene),
  skins: { ...stored.skins },
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {
    // Private windows may refuse. The choice still holds until the page closes.
  }
}

const people = team()
const chinese = () => spoken(saved.lang, locale) === 'zh'
const tr = (en, zh) => (chinese() ? zh : en)
const snapshot = () => ({
  people: people.map((p) => ({ ...p, name: tr(...p.name), skin: saved.skins[p.id] ?? '' })),
  busy: people.filter((p) => p.busy).length,
  asks: people.reduce((n, p) => n + p.asks, 0),
  partial: false,
  theme: saved.theme,
  scene: { ...saved.scene },
  lang: saved.lang,
})

const listeners = {}
function changed() {
  save()
  for (const fn of listeners['office.changed'] ?? []) fn(null)
}
const answers = {
  'office.get': snapshot,
  'office.take': () => '',
  'office.presence': () => 1,
  'office.open': ({ id }) => {
    const name = tr(...people.find((p) => p.id === id).name)
    hint(
      tr(
        `In Orca, this takes you straight to ${name}'s workspace and terminal.`,
        `装进 Orca 后，点这里会直接跳到「${name}」的工作区和终端。`,
      ),
    )
    return true
  },
  'office.wide': () => {
    hint(
      tr(
        'You already have the wide view. In Orca, this opens it from the sidebar.',
        '你看到的已经是宽屏啦。在 Orca 里，这个按钮会从侧边栏展开到整个窗口。',
      ),
    )
    return true
  },
  'office.theme': ({ theme }) => {
    saved.theme = theme
    changed()
    return true
  },
  'office.scene': (patch) => {
    if (!valid(patch)) throw Error('Invalid scene')
    saved.scene = tidy({ ...saved.scene, ...patch })
    changed()
    return true
  },
  'office.lang': ({ lang }) => {
    if (!LANGS.includes(lang)) throw Error('Invalid language')
    saved.lang = lang
    caption()
    changed()
    return true
  },
  'office.skin': ({ id, skin }) => {
    if (skin) saved.skins[id] = skin
    else delete saved.skins[id]
    changed()
    return snapshot()
  },
}
window.orca = {
  locale,
  plugin: {
    request: async (name, input) => answers[name](input),
    on: (name, fn) => (listeners[name] ??= []).push(fn),
  },
}

// ---- The day goes on, but only while somebody is watching.
let beat = 0
setInterval(() => {
  if (document.hidden) return
  for (const [id, change] of Object.entries(beats[beat++ % beats.length]))
    Object.assign(
      people.find((p) => p.id === id),
      change,
    )
  changed()
}, BEAT)

// ---- What the page adds around the office: a link home and a hint.
const $ = (id) => document.getElementById(id)
const box = $('hint')
let timer
function hint(text) {
  $('hint-text').textContent = text
  $('hint-go').textContent = tr('Get the plugin', '安装插件')
  $('hint-go').href = REPO + tr('#install', '/blob/main/README.zh-CN.md#安装使用')
  $('hint-close').setAttribute('aria-label', tr('Close', '关闭'))
  show(true)
}
function show(on) {
  box.dataset.open = on
  box.inert = !on
  clearTimeout(timer)
  if (on) timer = setTimeout(show, 9000, false)
}
$('hint-close').onclick = () => show(false)
function caption() {
  $('repo').title = tr('Oil Office on GitHub', '在 GitHub 上查看 Oil Office')
  $('repo').href = REPO + tr('', '/blob/main/README.zh-CN.md')
}
caption()

// ---- Browser habits a desktop panel never meets.
// The office frees its graphics memory on the way out, so a page brought back
// by the Back button has to start again.
addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})
// Not every phone turns two taps into a double click.
let tapped = { at: 0, x: 0, y: 0 }
$('art').addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch') return
  const again =
    e.timeStamp - tapped.at < 320 && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 24
  tapped = again ? { at: 0, x: 0, y: 0 } : { at: e.timeStamp, x: e.clientX, y: e.clientY }
  if (again) $('art').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
})
