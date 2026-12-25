import { registry } from './models.mjs'
import { stage } from './stage.mjs'
import { assignModels, selectedSkin, onSite } from './registry.mjs'
import { themes, themeOf } from './themes.mjs'
import { TIMES, SEASONS, FESTIVALS, moment, tidy } from './calendar.mjs'
import { LANGS, spoken } from './language.mjs'
const $ = (s) => document.querySelector(s)
const host = window.orca
// Orca hands editors a document. The sidebar panel has none, and is the one to widen.
const sidebar = !host?.document
const locale = host?.locale || navigator.language
let chinese = spoken('auto', locale) === 'zh'
const tr = (cn, en) => (chinese ? cn : en)
const icons = {
  skin: 'M8 3 3 6.5 5 11l2.500-1V21h9V10l2.500 1 2-4.500L16 3a4 4 0 0 1-8 0Z',
  close: 'M6 6l12 12M6 18 18 6',
  wide: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  go: 'M7 17 17 7M9 7h8v8',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  roster:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.4-4 3-6 6.500-6s6.100 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.300M18 14.500c2 .8 3.200 2.700 3.500 5.500',
  theme:
    'M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.700-2.200-.4-1.500.5-2.800 2.100-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10ZM7.500 12.500v.01M9.500 8v.01M14.500 7.500v.01',
  treats:
    'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C9 7 7 6 7 4.500S9 2.500 12 7ZM12 7c3 0 5-1 5-2.500S15 2.500 12 7Z',
}
function el(tag, text, css) {
  const e = document.createElement(tag)
  if (text) e.textContent = text
  if (css) e.className = css
  return e
}
const svg = (icon) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  icons[icon] +
  '"/></svg>'
function control(id, icon, title, show = false) {
  const b = $('#' + id)
  b.title = title
  b.setAttribute('aria-label', title)
  b.innerHTML = svg(icon)
  if (show) b.append(el('span', title))
  b.dataset.icon = icon
  return b
}
function button(label, action, css) {
  const b = el('button', label, css)
  b.onclick = action
  return b
}
// Every layer opens and closes the same way: CSS animates `data-open`, and
// `inert` keeps the closing one out of reach.
function open(node, on) {
  node.dataset.open = on
  node.inert = !on
}
for (const node of document.querySelectorAll('.pop')) open(node, false)
const card = $('#card'),
  content = $('#content'),
  quick = $('#quick')
let timeout
function notify(text) {
  const node = $('#toast')
  node.textContent = text
  open(node, true)
  clearTimeout(timeout)
  timeout = setTimeout(() => open(node, false), 2600)
}
// Everything the room says. The stage keeps these very objects, so a change of
// language fills them again instead of replacing them.
const treats = [],
  lines = {},
  spotNames = {},
  remarks = {}
function phrases() {
  document.documentElement.lang = tr('zh-CN', 'en')
  treats.splice(
    0,
    treats.length,
    ...[
      [
        'coffee',
        'treat-coffee',
        '请喝咖啡',
        '每人一杯，当场喝上',
        'Coffee round',
        'A cup for every desk',
      ],
      ['pizza', 'treat-pizza', '下午茶披萨', '热乎的，管够', 'Pizza time', 'Hot, and plenty of it'],
      [
        'confetti',
        'treat-confetti',
        '撒花发奖金',
        '全员起立鼓掌',
        'Bonus day',
        'Everybody on their feet',
      ],
      ['vinyl', 'treat-vinyl', '黑胶时刻', '放张唱片，松一松', 'Put a record on', 'The room loosens up'],
      ['whip', 'treat-whip', '鞭子督工', '全员抽一遍进度', 'Crack the whip', 'Progress, from everyone'],
      ['boss', 'treat-boss-key', '老板巡视', '看谁在摸鱼', 'Walk the floor', 'See who is slacking'],
    ].map(([id, file, cn, cnNote, en, enNote]) => ({
      id,
      file,
      name: tr(cn, en),
      note: tr(cnNote, enNote),
    })),
  )
  Object.assign(
    lines,
    tr(
      {
        coffee: [
          '谢谢老板！',
          '续命成功 ☕',
          '冰美式太及时了',
          '老板懂我',
          '这杯值得加班',
          '好香啊',
          '满血复活',
          '还是热的！',
        ],
        pizza: ['谢谢老板！', '冲冲冲！', '我要两块', '减肥明天再说', '芝士拉丝了！', '下午茶万岁'],
        confetti: [
          '谢谢老板发红包！',
          '老板大气！',
          '发财了发财了',
          '爱上班！',
          '今晚加鸡腿',
          '再干五百年',
        ],
        vinyl: ['这首好听', '有品位', '跟着摇', '灵感来了', '再放一遍'],
        whip: [
          '别打了马上写完！',
          '已经在跑测试了！',
          '这就提 PR！',
          '老板饶命 💦',
          '在写了在写了！',
          '键盘都冒烟了 💦',
          '我错了我错了',
        ],
        christmas: [
          '圣诞快乐 🎄',
          '平安夜来杯热红酒！',
          '树下有我的礼物吗？',
          '铃儿响叮当～',
          '今天可以早点下班吗',
          'Merry Christmas！',
        ],
        cny: [
          '新年快乐！',
          '恭喜发财，红包拿来 🧧',
          '万事如意！',
          '龙马精神！',
          '代码无 bug！',
          '早生贵子……发错群了',
        ],
        halloween: [
          '不给糖就捣蛋 🎃',
          '南瓜在看我',
          '今晚谁值夜班？',
          '生产环境闹鬼了',
          '那只幽灵也要咖啡',
        ],
        newyear: ['新年快乐 ✨', '三、二、一！', '明年一定不加班', '干杯！', '新的一年，新的 bug'],
        boss: [
          '在忙在忙！',
          '刚跑完测试！',
          '马上提交！',
          '正在改 bug',
          '我一直在写代码',
          '开会呢开会呢',
        ],
      },
      {
        coffee: [
          'Thanks, boss!',
          'Back to life ☕',
          'Perfect timing',
          'Just how I like it',
          'Smells great',
          'Still hot!',
        ],
        pizza: [
          'Thanks, boss!',
          'Two slices, please',
          'Diet starts tomorrow',
          'So much cheese',
          'Best meeting ever',
        ],
        confetti: [
          'Thanks for the bonus!',
          'Best boss!',
          'We did it!',
          'I love Mondays',
          'Drinks on me',
        ],
        vinyl: ['Great track', 'Good taste', 'This one again', 'Ideas incoming'],
        whip: [
          'Almost done, I swear!',
          'Tests are running!',
          'PR is coming!',
          'Mercy, boss 💦',
          'Typing! Typing!',
          'My keys are smoking 💦',
        ],
        christmas: [
          'Merry Christmas 🎄',
          'Mulled wine, anyone?',
          'Is one of those for me?',
          'Jingle all the way',
          'Early finish today?',
        ],
        cny: [
          'Happy New Year!',
          'Red envelopes, please 🧧',
          'Prosperity to all!',
          'May your builds be green',
        ],
        halloween: [
          'Trick or treat 🎃',
          'That pumpkin blinked',
          'Production is haunted',
          'The ghost wants coffee too',
        ],
        newyear: ['Happy New Year ✨', 'Three, two, one!', 'Cheers!', 'New year, new bugs'],
        boss: [
          'Super busy!',
          'Tests just passed!',
          'Pushing it now!',
          'Fixing a bug',
          'Was coding all along',
        ],
      },
    ),
  )
  Object.assign(
    spotNames,
    Object.fromEntries([
      ...treats.map((t) => [t.id, t.name]),
      ['lan', tr('全员开黑', 'LAN party')],
      ['festive', tr('点亮节日', 'Light it up')],
    ]),
  )
  Object.assign(
    remarks,
    Object.fromEntries(
      [
        ['game', '偷偷打游戏', 'Gaming'],
        ['cats', '看猫猫', 'Cat pictures'],
        ['video', '刷视频', 'Scrolling'],
        ['stocks', '看行情', 'Watching stocks'],
        ['compile', '假装编译', '"Compiling"'],
        ['boss', '认真工作中！', 'Working hard!'],
        ['pair', '一起看屏', 'Pairing'],
        ['arcade', '玩街机', 'At the arcade'],
        ['coffee', '喝咖啡', 'Coffee'],
        ['window', '看风景', 'Sightseeing'],
        ['rail', '发呆', 'Daydreaming'],
        ['sofa', '躺平', 'On the sofa'],
        ['caught', '被抓包！老板键已按下', 'Caught! Boss key pressed'],
        ['asks', '等你处理 · ', 'Needs you · '],
      ].map(([key, cn, en]) => [key, tr(cn, en)]),
    ),
  )
}
phrases()
let office,
  manifest,
  snapshot,
  mode = 0,
  drawer = false,
  menu = '',
  assigned = new Map(),
  shown = '',
  hovered = '',
  pinned = false
const state = (p) =>
  p.asks
    ? remarks.asks + p.asks
    : p.tool || (p.busy ? tr('工作中', 'Busy') : p.paused ? tr('已暂停', 'Paused') : tr('空闲', 'Idle'))
const lookup = (id) => snapshot.people.find((p) => p.id === id)
const owner = (p) => lookup(p.owner)?.name || ''
const portrait = (model, size) => {
  const img = el('img', '', 'portrait')
  img.src = '../assets/portraits/' + model.id + '.webp'
  img.alt = ''
  img.width = img.height = size
  img.draggable = false
  return img
}
const tone = (p) => (p.asks ? 'ask' : p.busy ? 'busy' : '')
async function jump(id) {
  try {
    if (await host.plugin.request('office.open', { id })) {
      closeCard()
      closeQuick()
      return
    }
  } catch {}
  notify(tr('暂时无法打开这个工作区', 'Workspace unavailable'))
}

// ---- The menu over somebody's head. It follows them, holds still under the
// pointer and allows a moment to cross the gap.
let opening, closing, following
function hover(id, pin = false) {
  clearTimeout(opening)
  clearTimeout(closing)
  if (pin) {
    pinned = true
    return openQuick(id)
  }
  if (!id) {
    if (!pinned) closing = setTimeout(closeQuick, 340)
    return
  }
  if (id === hovered) return
  if (!pinned) opening = setTimeout(() => openQuick(id), hovered ? 220 : 110)
}
quick.onpointerenter = () => {
  clearTimeout(opening)
  clearTimeout(closing)
  quick.dataset.held = true
}
quick.onpointerleave = () => {
  delete quick.dataset.held
  hover('')
}
function openQuick(id) {
  const p = lookup(id)
  if (!p) return
  const fresh = hovered !== id
  hovered = id
  if (fresh) fillQuick(p)
  open(quick, true)
  cancelAnimationFrame(following)
  follow()
}
function fillQuick(p) {
  const head = el('div', '', 'who ' + tone(p)),
    text = el('div'),
    line = el('small')
  line.append(
    el('i'),
    el('span', [state(p), p.agent, owner(p) && '↳ ' + owner(p)].filter(Boolean).join(' · ')),
  )
  text.append(el('strong', p.name), line)
  const model = assigned.get(p.id)
  if (model) head.append(portrait(model, 38))
  head.append(text)
  const acts = el('div', '', 'acts')
  const add = (label, icon, action) => {
    const b = button('', action)
    b.setAttribute('role', 'menuitem')
    if (icon.endsWith('.webp')) {
      const img = el('img')
      img.src = '../assets/treats/' + icon
      img.alt = ''
      b.append(img)
    } else b.innerHTML = svg(icon)
    b.append(el('span', label))
    acts.append(b)
    return b
  }
  add(tr('打开', 'Open'), 'go', () => jump(p.id)).disabled = !p.canOpen
  add(tr('换装', 'Outfit'), 'skin', () => {
    closeQuick()
    wardrobe(p.id)
  })
  add(tr('请咖啡', 'Coffee'), 'treat-coffee.webp', () => office.perform('coffee', p.id))
  add(tr('抽一鞭', 'Whip'), 'treat-whip.webp', () => office.perform('whip', p.id))
  quick.replaceChildren(head, acts)
}
function follow() {
  if (!hovered) return
  const at = office.anchor(hovered)
  if (!at) return closeQuick()
  if (!quick.dataset.held) {
    const w = quick.offsetWidth,
      h = quick.offsetHeight
    const x = Math.max(10, Math.min(innerWidth - w - 10, at.x - w / 2))
    // Without room above the head, sit beside it instead of on the face.
    const above = at.y - h - 12,
      roomy = above > 58
    const side = at.x + at.half + 12 + w < innerWidth ? at.x + at.half + 12 : at.x - at.half - 12 - w
    quick.style.translate =
      Math.round(roomy ? x : Math.max(10, side)) +
      'px ' +
      Math.round(roomy ? above : Math.max(58, at.y - 6)) +
      'px'
    quick.style.setProperty('--tip', roomy ? at.x - x + 'px' : '-99px')
  }
  following = requestAnimationFrame(follow)
}
function closeQuick() {
  clearTimeout(opening)
  clearTimeout(closing)
  cancelAnimationFrame(following)
  hovered = ''
  pinned = false
  delete quick.dataset.held
  open(quick, false)
}

// ---- Wardrobe and details, in one card beside the room.
function closeCard() {
  shown = ''
  open(card, false)
}
function wardrobe(id) {
  const p = lookup(id)
  if (!p) return
  if (menu) openMenu(menu)
  if (narrow()) toggleDrawer(false)
  shown = id
  const current = selectedSkin(manifest.models, p.skin)?.id ?? ''
  const auto = assignModels(
    manifest.models,
    snapshot.people.map((x) => (x.id === id ? { ...x, skin: '' } : x)),
  ).get(id)
  const head = el('div', '', 'who large ' + tone(p)),
    text = el('div'),
    line = el('small'),
    face = portrait(assigned.get(id) ?? auto, 60)
  line.append(el('i'), el('span', [state(p), p.agent, p.group].filter(Boolean).join(' · ')))
  text.append(el('strong', p.name), line)
  head.append(face, text)
  if (p.canOpen) {
    const go = button('', () => jump(id), 'go')
    go.title = tr('打开工作区', 'Open workspace')
    go.setAttribute('aria-label', go.title)
    go.innerHTML = svg('go')
    head.append(go)
  }
  const racks = el('div', '', 'racks')
  racks.setAttribute('role', 'radiogroup')
  racks.setAttribute('aria-label', tr('角色外观', 'Appearance'))
  const tile = (model, value, name) => {
    const b = button('', () => choose(value), 'skin')
    b.setAttribute('role', 'radio')
    b.setAttribute('aria-checked', value === current)
    b.dataset.skin = value
    b.append(portrait(model, 58), el('span', name))
    b.insertAdjacentHTML('beforeend', svg('check'))
    return b
  }
  const rack = (title, tiles) => {
    const grid = el('div', '', 'rack')
    grid.append(...tiles)
    racks.append(el('h3', title), grid)
  }
  const short = (m) => tr(m.name, m.en ?? m.name).split(' · ')[0]
  const roles = manifest.models.filter((m) => !m.agent)
  rack(tr('团队伙伴', 'Team'), [
    tile(auto, '', tr('自动', 'Auto')),
    ...roles.map((m) => tile(m, m.id, short(m))),
  ])
  rack(
    tr('Agent 机型', 'Agents'),
    manifest.models.filter((m) => m.agent).map((m) => tile(m, m.id, short(m))),
  )
  async function choose(value) {
    const mark = (v) =>
      racks
        .querySelectorAll('.skin')
        .forEach((b) => b.setAttribute('aria-checked', b.dataset.skin === v))
    const before = racks.querySelector('[aria-checked=true]')?.dataset.skin ?? ''
    if (value === before) return
    mark(value)
    face.src = portrait(manifest.models.find((m) => m.id === value) ?? auto, 60).src
    try {
      await host.plugin.request('office.skin', { id, skin: value })
      await refresh()
    } catch {
      mark(before)
      notify(tr('保存失败', 'Save failed'))
    }
  }
  content.replaceChildren(head, racks)
  open(card, true)
}
// Two small menus hang under the header. Only one is open at a time.
function openMenu(kind) {
  menu = menu === kind ? '' : kind
  const node = $('#menu')
  open(node, !!menu)
  for (const id of ['treats', 'theme']) $('#' + id).setAttribute('aria-expanded', menu === id)
  if (!menu) return
  node.className = 'pop ' + menu
  toggleDrawer(false)
  closeCard()
  closeQuick()
  node.replaceChildren(...entries())
}
function entries() {
  return menu === 'treats'
    ? treats.map((t) => {
        const b = button('', () => act(t.id), 'treat')
        const img = el('img')
        img.src = '../assets/treats/' + t.file + '.webp'
        img.alt = ''
        img.width = img.height = 92
        b.append(img, el('strong', t.name), el('small', t.note))
        return b
      })
    : wardrobeOfTheHouse()
}
const words = {
  auto: ['自动', 'Auto'],
  day: ['白天', 'Day'],
  dusk: ['夕阳', 'Sunset'],
  night: ['夜晚', 'Night'],
  morning: ['清晨', 'Morning'],
  afternoon: ['午后', 'Afternoon'],
  spring: ['春', 'Spring'],
  summer: ['夏', 'Summer'],
  autumn: ['秋', 'Autumn'],
  winter: ['冬', 'Winter'],
  christmas: ['圣诞', 'Xmas'],
  cny: ['春节', 'Lunar'],
  halloween: ['万圣', 'Spooky'],
  newyear: ['跨年', 'New Year'],
  off: ['关闭', 'Off'],
  zh: ['中文', 'ZH'],
  en: ['EN', 'EN'],
}
const word = (key) => tr(...words[key])
// Theme, hour, season and holiday. It stays open while you try things on.
function wardrobeOfTheHouse() {
  const finishes = el('div', '', 'finishes')
  finishes.setAttribute('role', 'radiogroup')
  finishes.setAttribute('aria-label', tr('主题', 'Theme'))
  for (const t of themes) {
    const b = button('', () => wear(t.id), 'finish')
    b.setAttribute('role', 'radio')
    b.dataset.value = t.id
    const swatch = el('span', '', 'swatch')
    for (const color of t.swatch) {
      const chip = el('i')
      chip.style.background = color
      swatch.append(chip)
    }
    b.title = tr(...t.note)
    b.append(swatch, el('strong', tr(...t.name)))
    b.insertAdjacentHTML('beforeend', svg('check'))
    finishes.append(b)
  }
  const segment = (key, label, values) => {
    const row = el('div', '', 'dial'),
      head = el('div', '', 'dial-head'),
      track = el('div', '', 'track')
    head.append(el('span', label), el('small'))
    track.setAttribute('role', 'radiogroup')
    track.setAttribute('aria-label', label)
    track.dataset.key = key
    track.style.setProperty('--n', values.length)
    track.append(el('i', '', 'thumb'))
    for (const value of values) {
      const b = button(word(value), () => (key === 'lang' ? talk(value) : tune(key, value)))
      b.setAttribute('role', 'radio')
      b.dataset.value = value
      track.append(b)
    }
    row.append(head, track)
    return row
  }
  const rows = [
    finishes,
    segment('time', tr('时间', 'Time'), TIMES),
    segment('season', tr('季节', 'Season'), SEASONS),
    segment('festival', tr('节日', 'Holiday'), FESTIVALS),
  ]
  const tongue = segment('lang', tr('语言 / Language', 'Language'), LANGS)
  tongue.classList.add('quiet')
  rows.push(tongue)
  mark(rows)
  return rows
}
function mark(rows = [...$('#menu').children]) {
  if (!snapshot) return
  const scene = tidy(snapshot.scene),
    now = moment(scene),
    dark = themeOf(snapshot.theme).dark
  for (const row of rows) {
    const track = row.querySelector('.track')
    const chosen = !track
      ? themeOf(snapshot.theme).id
      : track.dataset.key === 'lang'
        ? (snapshot.lang ?? 'auto')
        : scene[track.dataset.key]
    const all = [...row.querySelectorAll('[role=radio]')]
    for (const b of all) b.setAttribute('aria-checked', b.dataset.value === chosen)
    if (!track) continue
    const key = track.dataset.key
    track.style.setProperty(
      '--at',
      all.findIndex((b) => b.dataset.value === chosen),
    )
    row.querySelector('small').textContent =
      key === 'time' && dark
        ? tr('这个主题一直是夜晚', 'This theme is always night')
        : chosen !== 'auto'
          ? ''
          : key === 'lang'
            ? tr('跟随 Orca', 'Same as Orca')
            : tr('现在是', 'Now: ') +
              (key === 'time'
                ? word(now.phase)
                : key === 'season'
                  ? word(now.season) + tr('天', '')
                  : now.festival
                    ? word(now.festival)
                    : tr('平常日子', 'an ordinary day'))
  }
}
function act(kind) {
  if (menu) openMenu(menu)
  office.perform(kind)
}
function dress(id) {
  const theme = themeOf(id),
    now = moment(snapshot?.scene)
  document.body.dataset.theme = theme.id
  document.body.dataset.night = !!theme.dark || now.phase === 'night'
  office.dress(theme.id, now)
}
/** Change one dial at once, then save it. */
async function tune(key, value) {
  const before = tidy(snapshot.scene)
  if (before[key] === value) return
  snapshot.scene = { ...before, [key]: value }
  mark()
  dress(snapshot.theme)
  try {
    await host.plugin.request('office.scene', { [key]: value })
  } catch {
    snapshot.scene = { ...tidy(snapshot.scene), [key]: before[key] }
    mark()
    dress(snapshot.theme)
    notify(tr('没有保存成功', 'That was not saved'))
  }
}
/** Speak another language on the spot. Nobody loses their seat over it. */
function speak(choice) {
  const next = spoken(choice, locale) === 'zh'
  if (next === chinese) return
  chinese = next
  phrases()
  labels()
  office.relabel()
  if (menu) $('#menu').replaceChildren(...entries())
  if (shown) wardrobe(shown)
  if (hovered && lookup(hovered)) fillQuick(lookup(hovered))
  roster()
}
async function talk(choice) {
  const before = snapshot.lang ?? 'auto'
  if (before === choice) return
  snapshot.lang = choice
  speak(choice)
  mark()
  try {
    await host.plugin.request('office.lang', { lang: choice })
  } catch {
    snapshot.lang = before
    speak(before)
    mark()
    notify(tr('没有保存成功', 'That was not saved'))
  }
}
async function wear(id) {
  const before = snapshot.theme
  snapshot.theme = id
  mark()
  dress(id)
  try {
    await host.plugin.request('office.theme', { theme: id })
  } catch {
    snapshot.theme = before
    mark()
    dress(before)
    notify(tr('主题没有保存成功', 'The theme was not saved'))
  }
}
// The view has no buttons, so mention the way back once.
let told = false
function moved() {
  if (!pinned) closeQuick()
  if (told) return
  told = true
  notify(tr('双击空白处，回到全景', 'Double-click empty space to see it all again'))
}
const chord = /mac/i.test(navigator.platform) ? '⌘⇧X' : 'Ctrl+Shift+X'
function labels() {
  control('close', 'close', tr('关闭', 'Close'))
  control('treats', 'treats', tr('老板道具', 'Perks'), true)
  control('theme', 'theme', tr('主题', 'Theme'), true)
  control('roster', 'roster', tr('名册', 'Roster'))
  control('wide', 'wide', tr('宽屏展开', 'Open wide view') + ' (' + chord + ')')
  control('drawer-close', 'close', tr('关闭名册', 'Close roster'))
  $('#drawer-title').textContent = tr('成员名册', 'Roster')
  $('#card-title').textContent = tr('换装', 'Outfit')
  $('#search').placeholder = tr('搜索成员、工作区或项目', 'Search people, workspaces, projects')
  $('#search').setAttribute('aria-label', $('#search').placeholder)
}
async function widen() {
  if (await host.plugin.request('office.wide').catch(() => false)) return
  notify(
    tr('没能打开宽屏，可以从新建文件里选择 Oil Office', 'Could not open it. Try New File → Oil Office'),
  )
}
function controls() {
  labels()
  $('#close').onclick = () => closeCard()
  $('#treats').onclick = () => openMenu('treats')
  $('#theme').onclick = () => openMenu('theme')
  $('#wide').hidden = !sidebar
  $('#wide').onclick = widen
  $('#roster').onclick = () => {
    if (menu) openMenu(menu)
    closeCard()
    closeQuick()
    toggleDrawer(!drawer)
  }
  $('#drawer-close').onclick = () => toggleDrawer(false)
  $('#search').oninput = roster
  addEventListener('pointerdown', (e) => {
    if (menu && !e.target.closest('#menu, #tools')) openMenu(menu)
    if (hovered && !e.target.closest('#quick')) closeQuick()
    if (shown && !e.target.closest('#card, #quick, #drawer')) closeCard()
  })
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (hovered) closeQuick()
      else if (shown) closeCard()
      else if (menu) openMenu(menu)
      else if (drawer) toggleDrawer(false)
    }
    if (e.target.closest('input')) return
    if (e.key === '0') office.magnify(0)
    if (e.key === '+' || e.key === '=') office.magnify(1.2)
    if (e.key === '-') office.magnify(0.83)
  })
}
const narrow = () => innerWidth < 720
// Walk the camera to somebody in the office. Quiet workspaces open their details.
function find(id) {
  if (!office.focus(id)) return wardrobe(id)
  if (narrow()) toggleDrawer(false)
}
function toggleDrawer(on, next = mode) {
  drawer = on
  mode = next
  open($('#drawer'), on)
  $('#roster').setAttribute('aria-expanded', on)
  if (!on) {
    $('#search').value = ''
    return
  }
  roster()
  if (!narrow()) $('#search').focus()
}
function roster() {
  if (!drawer || !snapshot) return
  const site = onSite(snapshot.people)
  const lists = [
    site,
    snapshot.people.filter((p) => p.kind === 'agent'),
    snapshot.people.filter((p) => p.kind !== 'bot' && !site.includes(p)),
  ]
  const filters = $('#filters')
  filters.replaceChildren(
    ...tr(['办公室里', 'Agent', '历史工作区'], ['In office', 'Agents', 'Quiet']).map((name, i) => {
      const b = button(name + ' ' + lists[i].length, () => {
        mode = i
        $('#people').scrollTop = 0
        roster()
      })
      b.setAttribute('aria-pressed', mode === i)
      return b
    }),
  )
  const query = $('#search').value.trim().toLowerCase()
  // A search covers everybody, whichever tab is open.
  const list = (query ? snapshot.people : lists[mode])
    .filter((p) => !query || [p.name, p.agent, p.group].join(' ').toLowerCase().includes(query))
    .sort((a, b) => b.asks - a.asks || Number(b.busy) - Number(a.busy))
  const node = $('#people'),
    top = node.scrollTop
  node.replaceChildren(
    ...list.slice(0, 200).map((p) => {
      const line = el('div', '', 'person ' + (p.asks ? 'ask' : p.busy ? 'busy' : ''))
      const main = button('', () => find(p.id), 'row')
      const text = el('span')
      text.append(
        el('strong', p.name),
        el('small', [state(p), p.agent, p.group].filter(Boolean).join(' · ')),
      )
      const model = assigned.get(p.id)
      if (model) main.append(portrait(model, 34))
      main.append(text)
      line.append(main)
      if (p.canOpen) {
        const go = button('', () => jump(p.id), 'go')
        go.title = tr('打开工作区', 'Open workspace')
        go.setAttribute('aria-label', go.title + ' ' + p.name)
        go.innerHTML = svg('go')
        line.append(go)
      }
      return line
    }),
  )
  if (!list.length) node.append(el('p', tr('没有匹配的成员', 'No matches')))
  node.scrollTop = top
}
function render() {
  if (!snapshot) return
  const { people } = snapshot
  speak(snapshot.lang)
  // Models are assigned over everybody, before choosing who is in the room.
  assigned = assignModels(manifest.models, people)
  const site = onSite(people)
  dress(snapshot.theme)
  if (menu === 'theme') mark()
  office.show(site.map((p) => ({ ...p, lead: p.owner, owner: owner(p), model: assigned.get(p.id) })))
  if (!site.length)
    reveal(tr('打开工作区后，成员会出现在这里', 'Open a workspace to populate the office'))
  roster()
  if (hovered && lookup(hovered)) {
    if (!quick.dataset.held) fillQuick(lookup(hovered))
  } else if (hovered) closeQuick()
}
// Fade the finished room in once, rather than showing an empty floor first.
function reveal(note = '') {
  clearTimeout(late)
  $('main').classList.remove('loading')
  $('#load').hidden = true
  $('#message').hidden = !note
  $('#note').textContent = note
  setTimeout(attach, 700)
  setTimeout(claim, 500)
}
/** Somebody ordered a perk from the command palette. The first office on screen serves it. */
async function claim() {
  if (mode3d === 'hidden' || $('main').classList.contains('loading')) return
  const kind = await host.plugin.request('office.take').catch(() => '')
  if (!kind || typeof kind !== 'string') return
  const serve = () => office.perform(kind) || setTimeout(serve, 300)
  serve()
}
// Orca treats an editor as drawn once it asks for its document. The office never
// reads the file, so it asks when the room is on screen, or after 3.5 seconds.
let attached = false
function attach() {
  if (attached) return
  attached = true
  host?.document?.onDidChange(() => {})
}
let late
function progress(count, total) {
  if (!$('main').classList.contains('loading')) return
  $('#note').textContent = tr('大家正在到岗 ', 'Everyone is arriving ') + count + '/' + total
  $('#load').max = Math.max(1, total)
  $('#load').value = count
  if (total && count === total) reveal()
  else late ??= setTimeout(reveal, 7000)
}
let inFlight = false,
  again = false,
  lastText = ''
// Out of sight nothing is fetched or drawn. Coming back starts with a fetch.
let mode3d = 'live',
  behind = false,
  waiting
const frameId = crypto.randomUUID()
function attend(state) {
  const back = mode3d === 'hidden'
  mode3d = state
  void host.plugin.request('office.presence', { id: frameId, state, locale }).catch(() => {})
  if (state === 'hidden') {
    clearTimeout(waiting)
    behind ||= !!waiting
    waiting = undefined
    closeQuick()
  } else if (back) {
    dress(snapshot?.theme)
    if (menu === 'theme') mark()
    if (behind) void refresh()
  }
}
/** Gather a burst of changes, more patiently when nobody is looking closely. */
function changed() {
  if (mode3d === 'hidden') behind = true
  else
    waiting ??= setTimeout(
      () => {
        waiting = undefined
        void refresh()
      },
      mode3d === 'live' ? 150 : 1200,
    )
}
async function refresh() {
  behind = false
  if (inFlight) {
    again = true
    return
  }
  inFlight = true
  try {
    const next = await host.plugin.request('office.get'),
      text = JSON.stringify(next)
    if (text === lastText) return
    lastText = text
    snapshot = next
    render()
  } catch (e) {
    if (snapshot) throw e
    $('#load').hidden = true
    $('#note').textContent = tr('连接 Orca 失败，点击重试', 'Connection failed. Click to retry.')
    $('#message').onclick = refresh
    $('#message').hidden = false
  } finally {
    inFlight = false
    if (again) {
      again = false
      void refresh()
    }
  }
}
async function boot() {
  const first = host.plugin.request('office.get')
  first.catch(() => {})
  manifest = await registry()
  office = stage(manifest, {
    hover,
    spotNames,
    remarks,
    lines,
    act,
    moved,
    progress,
    attend,
  })
  controls()
  setTimeout(attach, 3500)
  // The house keeps its own time, and tells the worker it is still on screen.
  setInterval(() => {
    if (!snapshot || mode3d === 'hidden') return
    dress(snapshot.theme)
    if (menu === 'theme') mark()
    attend(mode3d)
  }, 60_000)
  addEventListener('pagehide', () => {
    attend('hidden')
    office.close()
  })
  attend(mode3d)
  host.plugin.on('office.changed', changed)
  host.plugin.on('office.perk', claim)
  window.addEventListener('resize', render)
  await first.then((data) => {
    snapshot ??= data
    render()
  }, refresh)
}
boot().catch((e) => {
  $('#message').hidden = false
  $('#load').hidden = true
  $('#note').textContent = tr(
    '无法打开 3D 视图，请检查 WebGL2 和 Orca 桌面隔离框架。',
    'Check WebGL2 and Orca desktop isolated frames.',
  )
  console.error(e)
})
