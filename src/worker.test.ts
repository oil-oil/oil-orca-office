import { assert, test, mockHost, mountWorker } from 'orca/testing'
import { readFileSync } from 'node:fs'
import { start, deactivate } from './worker'
import { discover, emptyTeam, openOffice, relationships, type Bot, run } from './bots'
import { Activity, project } from './office'
import { LANGS, notes, spoken } from './language.mjs'
import { assignModels, match, onSite } from './registry.mjs'
import { daylight, defaults, festivalOf, moment, seasonOf, valid } from './calendar.mjs'
import { dressed } from './ambience.mjs'
import { themes } from './themes.mjs'
import { floorPlan, navigator, exitOf, assignDesks, gather, shoulderOf, RISE } from './plan.mjs'
import type { OrcaWorkerApi } from 'orca/worker'
import type { Space, Agent } from './protocol'
const space: Space = {
  id: 'w',
  name: 'main',
  kind: 'worktree',
  branch: 'main',
  path: '/test',
  hostId: 'local',
  projectId: 'p',
}
const agent: Agent = {
  terminalId: 't',
  state: 'working',
  agent: 'codex',
  title: 'Editor',
  stateStartedAt: 1,
}
const bot: Bot = { id: 'b', name: 'Assistant', agent: 'kimi', paused: false, running: 1, asks: 2 }
let opened: string[] = [],
  reachable = true
const main = {
  default: (api: OrcaWorkerApi) =>
    start(
      api,
      async () => emptyTeam(),
      async (where = 'panel') => (opened.push(where), reachable),
    ),
  deactivate,
}
function hostWith(storage = {}) {
  return mockHost({
    storage,
    results: {
      'workspace.list': { workspaces: [space], truncated: false },
      'project.list': {
        projects: [{ name: 'Sample', id: 'p', path: '/test', kind: 'git', hostId: 'local' }],
        truncated: false,
      },
      'agents.list': { agents: [{ ...agent }] },
      'terminal.focus': { focused: true },
      'workspace.open': { opened: true },
      'statusBar.update': { ok: true },
    },
  })
}
test('Host normalization, status, hooks, focus, skin persistence and reset', async () => {
  const host = hostWith()
  const worker = await mountWorker(main, { host })
  try {
    const s = await worker.request('office.get')
    assert.equal(s.people.length, 1)
    const p = s.people[0]
    assert.equal(p.group, 'Sample')
    assert.equal(s.busy, 1)
    assert.deepEqual(host.callsOf('workspace.list'), [{ includeStatus: true }])
    assert.deepEqual(host.callsOf('agents.list'), [{ workspaceId: 'w' }])
    opened = []
    assert.equal(await worker.command('office.open'), '')
    assert.equal(await worker.command('office.wide'), '')
    assert.equal(await worker.request('office.wide'), true)
    assert.deepEqual(opened, ['panel', 'wide', 'wide'])
    assert.equal(await worker.request('office.open', { id: p.id }), true)
    assert.deepEqual(host.callsOf('terminal.focus'), [{ terminalId: 't' }])
    const e = {
      terminalId: 't',
      agent: 'codex',
      workspaceId: 'w',
      tool: 'Read',
      input: 'private',
      callId: 'R',
    }
    assert.deepEqual(await worker.hooks.fire('agent.tool.before', e), { kind: 'continue', event: e })
    await worker.hooks.fire('agent.tool.before', { ...e, tool: 'Write', callId: 'W' })
    await worker.hooks.fire('agent.tool.after', { ...e, output: 'private' })
    const data = await worker.request('office.get')
    assert.equal(data.people[0].tool, 'Write')
    assert.ok(!JSON.stringify(data).includes('private'))
    await worker.hooks.fire('agent.tool.after', { ...e, tool: 'Write', callId: 'W' })
    assert.equal((await worker.request('office.get')).people[0].tool, '')
    host.respond('agents.list', { agents: [{ ...agent, state: 'blocked' }] })
    await worker.emit('agent.status.changed', {
      workspaceId: 'w',
      terminalId: 't',
      paneKey: 'p',
      state: 'blocked',
      receivedAt: 2,
    })
    assert.equal((await worker.request('office.get')).asks, 1)
    assert.equal(await worker.request('office.presence', { id: 'frame', state: 'live' }), 1)
    // All of the above came within a second, so the status bar hears of it once.
    const status = () => host.callsOf('statusBar.update').map((c) => (c as { text: string }).text)
    for (let i = 0; i < 60 && !status().length; i++) await new Promise((done) => setTimeout(done, 50))
    assert.deepEqual(status(), ['0 busy · 1 needs you'])
    assert.equal(await worker.request('office.presence', { id: 'frame', state: 'hidden' }), 0)
    await worker.request('office.skin', { id: p.id, skin: 'kimi' })
    assert.deepEqual(host.data().storage, { skins: { [p.id]: 'kimi' } })
    assert.deepEqual(worker.refusals, [])
  } finally {
    await worker.deactivate()
  }
  const again = await mountWorker(main, { host })
  try {
    const p = (await again.request('office.get')).people[0]
    assert.equal(p.skin, 'kimi')
    await again.request('office.skin', { id: p.id, skin: '' })
    assert.deepEqual(host.data().storage, { skins: {} })
  } finally {
    await again.deactivate()
  }
})
test('The office speaks your language, in the panel and in the status bar', async () => {
  assert.equal(spoken('auto', 'zh-Hans-CN'), 'zh')
  assert.equal(spoken('auto', 'en-US'), 'en')
  assert.equal(spoken('auto', 'fr'), 'en')
  assert.equal(spoken('zh', 'en-US'), 'zh')
  assert.equal(spoken('en', 'zh-CN'), 'en')
  assert.deepEqual(LANGS, ['auto', 'zh', 'en'])
  assert.ok(!/[\u3400-\u9fff]/.test(notes.en.status(1, 1) + notes.en.lost))
  const host = hostWith()
  const worker = await mountWorker(main, { host })
  const text = async () => {
    await new Promise((done) => setTimeout(done, 1100))
    return (host.callsOf('statusBar.update').at(-1) as { text: string }).text
  }
  try {
    assert.equal((await worker.request('office.get')).lang, 'auto')
    assert.equal(await text(), '1 busy · 0 need you')
    // The frame brings Orca's own language along.
    await worker.request('office.presence', { id: 'f', state: 'hidden', locale: 'zh-CN' })
    assert.equal(await text(), '1 人在忙 · 0 件等你')
    await worker.request('office.lang', { lang: 'en' })
    assert.equal(await text(), '1 busy · 0 need you')
    await assert.rejects(worker.request('office.lang', { lang: 'klingon' }))
    assert.deepEqual(host.data().storage, { locale: 'zh-CN', lang: 'en' })
    reachable = false
    assert.equal(await worker.command('office.wide'), notes.en.lost)
  } finally {
    reachable = true
    await worker.deactivate()
  }
})
test('Characters and themes have an English name', () => {
  const english = [
    ...rosterModels.map((m: { en: string }) => m.en),
    ...themes.flatMap((t) => [t.name[1], t.note[1]]),
  ]
  for (const text of english) assert.match(text, /^[ -~·]+$/)
})
test('A perk from the palette is served once, and opens the office if nobody is looking', async () => {
  const worker = await mountWorker(main, { host: hostWith() })
  try {
    opened = []
    const order = worker.command('office.coffee')
    await new Promise((done) => setTimeout(done, 50))
    assert.equal(await worker.request('office.take'), 'coffee')
    assert.equal(await worker.request('office.take'), '')
    assert.equal(await order, '')
    assert.deepEqual(opened, [])
    assert.equal(await worker.command('office.whip'), '')
    assert.deepEqual(opened, ['panel'])
    assert.equal(await worker.request('office.take'), 'whip')
  } finally {
    await worker.deactivate()
  }
})
test('The wide view opens a file of our own and never joins the team', async () => {
  const calls: string[][] = []
  const cli = (async (...args: string[]) => {
    calls.push(args)
    return { plugins: [{ pluginKey: 'oil-oil.oil-office', status: 'running' }] }
  }) as typeof run
  assert.equal(await openOffice('wide', cli), true)
  const [verb, action, key, flag, file] = calls[1]
  assert.deepEqual([verb, action, key, flag], ['plugin', 'open', 'oil-oil.oil-office', '--editor'])
  assert.equal(readFileSync(file, 'utf8'), '')
  assert.equal(
    await openOffice('panel', (async () => ({ plugins: [] })) as unknown as typeof run),
    false,
  )
  const own = { ...space, id: 'own', path: file.replace(/[\\/][^\\/]+$/, '') }
  const { snapshot } = project([space, own], [], new Map(), emptyTeam(), new Activity(), {})
  assert.equal(snapshot.people.length, 1)
})
test('Missing CLI, empty bot list and folder-only installations', async () => {
  assert.deepEqual(
    await discover(async () => {
      throw Error('ENOENT')
    }),
    emptyTeam(),
  )
  assert.deepEqual(await discover(async <T>() => ({ bots: [] }) as T), emptyTeam())
  const host = hostWith()
  host.respond('agents.list', { agents: [] })
  const w = await mountWorker(main, { host })
  try {
    const p = (await w.request('office.get')).people[0]
    assert.equal(p.kind, 'space')
    assert.equal(p.name, 'Sample')
    await w.request('office.open', { id: p.id })
    assert.deepEqual(host.callsOf('workspace.open'), [{ workspaceId: 'w' }])
  } finally {
    await w.deactivate()
  }
})
test('Bot items and cross-worktree dispatch via parent panes', async () => {
  const team = await discover(async <T>(...args: string[]) => {
    if (args[1] === 'list') return { bots: [bot] } as T
    if (args[1] === 'item') {
      assert.ok(args.includes('b'))
      return { counts: { needs_you: 2, in_progress: 1 }, items: [] } as T
    }
    return {
      worktrees: [
        { worktreeId: 'folder:b', bot: bot.name, botHome: true, agents: [{ paneKey: 'boss' }] },
        {
          worktreeId: 'w',
          agents: [{ paneKey: 'worker', parentPaneKey: 'boss', agentType: 'codex', state: 'working' }],
        },
      ],
    } as T
  })
  const home: Space = { ...space, kind: 'folder', id: 'folder:b' }
  const { snapshot } = project(
    [space, home],
    [],
    new Map([
      ['w', [agent]],
      ['folder:b', [agent]],
    ]),
    team,
    new Activity(),
    {},
  )
  assert.equal(snapshot.people.length, 2)
  assert.equal(snapshot.asks, 2)
  assert.equal(snapshot.busy, 2)
  assert.equal(snapshot.people[1].owner, snapshot.people[0].id)
  assert.equal(
    relationships([bot], [{ worktreeId: 'raw', identity: { key: 'wt2:x' }, bot: bot.name }]).owners.get(
      'identity:wt2:x',
    ),
    'b',
  )
})
test('Registry, keyword and hash matching, overrides', () => {
  const { models } = JSON.parse(
    readFileSync(new URL('../assets/models/manifest.json', import.meta.url), 'utf8'),
  )
  for (const agent of ['kimi', 'opencode', 'gemini', 'claude', 'codex', 'antigravity'])
    assert.equal(match(models, { kind: 'agent', agent, name: 'design' }).id, agent)
  assert.equal(match(models, { name: '默认助理' }).id, 'butler')
  assert.equal(match(models, { name: '默认助理', skin: 'codex' }).id, 'codex')
  assert.equal(match(models, { name: 'Yo' }).id, match(models, { name: 'Yo' }).id)
})

test('Only bots and live or recent agents enter the room, in a stable order', () => {
  const make = (id: string, kind: string, more = {}) => ({
    id,
    kind,
    busy: false,
    asks: 0,
    recent: false,
    ...more,
  })
  const quiet = Array.from({ length: 60 }, (_, i) => make('w' + i, i % 2 ? 'space' : 'agent'))
  const people = [
    make('b1', 'bot'),
    ...quiet,
    make('b2', 'bot'),
    make('a', 'agent', { busy: true }),
    make('r', 'agent', { recent: true }),
  ]
  assert.deepEqual(
    onSite(people).map((p) => p.id),
    ['b1', 'b2', 'a', 'r'],
  )
  assert.deepEqual(
    onSite(people.map((p) => (p.id === 'b2' ? { ...p, asks: 3 } : p))).map((p) => p.id),
    ['b1', 'b2', 'a', 'r'],
  )
  assert.equal(onSite(quiet).length, 8)
  const crowd = Array.from({ length: 80 }, (_, i) => make('x' + i, 'agent', { busy: true }))
  assert.equal(onSite([make('b', 'bot'), ...crowd]).length, 25)
})

const onStairs = ({ stairs }: ReturnType<typeof floorPlan>, x: number, z: number) =>
  Math.abs(x - stairs.x) < 1.2 && z > stairs.top - 0.7 && z < stairs.foot + 0.6

test('One floor plan seats everybody, with a walkable route between all destinations', () => {
  for (const narrow of [false, true])
    for (const n of [0, 1, 5, 13, 16, 17, 25, 37]) {
      const plan = floorPlan(n, narrow)
      const nav = navigator(plan)
      assert.ok(plan.desks.length >= n)
      assert.deepEqual([...new Set(plan.desks.map((s) => s.floor))], [0, 1])
      const places = [...plan.desks, ...plan.meeting].map(exitOf)
      places.push(
        ...plan.coffee,
        ...plan.views,
        ...plan.desks.map(shoulderOf),
        plan.door,
        ...plan.sofa.map((s) => ({ ...s, z: s.z + 0.9 })),
      )
      for (const p of places)
        assert.ok(Math.abs(p.x) < plan.width / 2 - 0.2 && Math.abs(p.z) < plan.depth / 2 - 0.2)
      for (const p of places) {
        const path = nav.route(plan.door, p)
        assert.ok(path)
        const [x, z] = path.at(-2) ?? [p.x, p.z]
        if (path.length > 1) assert.ok(Math.hypot(x - p.x, z - p.z) < 1.1)
        // Everything before the last approach stays clear of the furniture.
        for (const [x, z, y] of path.slice(0, -1)) {
          if (y === 0 || y === RISE) if (!onStairs(plan, x, z)) assert.ok(!nav.hit(x, z, y / RISE))
        }
      }
    }
})

test('Desks stay put, workers sit by their lead and one team shares the long table', () => {
  const { desks } = floorPlan(16)
  const person = (id: string, lead = '', busy = false) => ({ id, lead, busy })
  const bots = Array.from({ length: 13 }, (_, i) => person('b' + i))
  const first = assignDesks(desks, bots)
  assert.equal(new Set(first.values()).size, 13)
  const team = [...bots, person('w1', 'b12', true), person('w2', 'b12', true)]
  const next = assignDesks(desks, team, first)
  for (const b of bots) assert.equal(next.get(b.id), first.get(b.id))
  assert.deepEqual(gather(team), ['b12', 'w1', 'w2'])
  assert.deepEqual(gather(team.slice(0, 14)), [])
  const fresh = assignDesks(desks, [person('a'), person('b'), person('w', 'a', true)])
  assert.equal(fresh.get('w'), 1)
})

const local = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min)
test('Today, Christmas Eve, is winter with the tree up', () => {
  const eve = moment(undefined, local(2026, 12, 24, 20))
  assert.equal(eve.season, 'winter')
  assert.equal(eve.festival, 'christmas')
  assert.equal(eve.phase, 'night')
  assert.equal(moment(defaults, local(2026, 12, 24, 14)).phase, 'afternoon')
})

test('Every month has its season and every hour its light', () => {
  const seasons = Array.from({ length: 12 }, (_, i) => seasonOf(local(2026, i + 1, 15)))
  assert.deepEqual(seasons, [
    ...['winter', 'winter', 'spring', 'spring', 'spring', 'summer'],
    ...['summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'],
  ])
  const phases = [0, 5, 8, 11, 14, 16, 18, 21, 23].map((h) => daylight(local(2026, 6, 1, h)).phase)
  assert.deepEqual(phases, [
    ...['night', 'night', 'morning', 'morning', 'afternoon', 'afternoon'],
    ...['dusk', 'night', 'night'],
  ])
  // Every minute of the day blends two named lights, with no jump between minutes.
  let last = daylight(local(2026, 6, 1, 0))
  for (let m = 1; m < 1440; m++) {
    const now = daylight(local(2026, 6, 1, 0, m))
    assert.ok(now.k >= 0 && now.k <= 1)
    if (now.from === last.from && now.to === last.to) assert.ok(Math.abs(now.k - last.k) < 0.05)
    else assert.ok(now.k < 0.05)
    last = now
  }
})

test('Holidays start and end on the right days', () => {
  const spans = {
    christmas: [local(2026, 12, 20), local(2026, 12, 26)],
    newyear: [local(2026, 12, 31), local(2027, 1, 3)],
    halloween: [local(2026, 10, 28), local(2026, 11, 1)],
  }
  const shift = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12)
  const check = (name: string, from: Date, to: Date) => {
    for (const d of [from, to]) assert.equal(festivalOf(d), name)
    for (const d of [shift(from, -1), shift(to, 1)]) assert.notEqual(festivalOf(d), name)
  }
  for (const [name, [from, to]] of Object.entries(spans)) check(name, from, to)
  // New Year's Day by the lunar calendar, 2025 to 2035. The lantern festival is
  // two weeks later. The 28th comes two or three days before, by month length.
  const newYears = [
    ...[
      [1, 29],
      [2, 17],
      [2, 6],
      [1, 26],
      [2, 13],
      [2, 3],
    ],
    ...[
      [1, 23],
      [2, 11],
      [1, 31],
      [2, 19],
      [2, 8],
    ],
  ]
  for (const [i, [m, d]] of newYears.entries()) {
    const day = local(2025 + i, m, d)
    for (const n of [-2, 0, 14]) assert.equal(festivalOf(shift(day, n)), 'cny')
    for (const n of [-4, 15]) assert.equal(festivalOf(shift(day, n)), '')
  }
  assert.equal(festivalOf(local(2026, 6, 1)), '')
  assert.equal(moment(defaults, local(2026, 12, 31)).year, 2027)
  assert.equal(moment(defaults, local(2027, 1, 1)).year, 2027)
})

test('Manual choices beat the clock, one dial at a time', () => {
  const eve = local(2026, 12, 24, 20)
  const spring = moment({ season: 'spring', time: 'day' }, eve)
  assert.deepEqual([spring.phase, spring.season, spring.festival], ['afternoon', 'spring', 'christmas'])
  assert.equal(moment({ festival: 'off' }, eve).festival, '')
  assert.equal(moment({ festival: 'cny' }, eve).festival, 'cny')
  assert.equal(moment({ time: 'nonsense', season: 'monsoon' }, eve).season, 'winter')
  assert.ok(!valid({ time: 'noon' }) && !valid({}) && !valid(null) && !valid({ theme: 'loft' }))
  // The midnight theme never sees daylight. The others do.
  for (const theme of themes) {
    const look = dressed(theme, moment({ time: 'day' }, eve))
    assert.equal(look.phase, theme.id === 'midnight' ? 'night' : 'afternoon')
    assert.ok(look.garden.snow && look.garden.mix.length === 3)
  }
})

test('The dials are saved together and survive a restart', async () => {
  const host = hostWith({ scene: { time: 'dusk', season: 'bogus' } })
  const worker = await mountWorker(main, { host })
  try {
    assert.deepEqual((await worker.request('office.get')).scene, { ...defaults, time: 'dusk' })
    await Promise.all([
      worker.request('office.scene', { season: 'spring' }),
      worker.request('office.scene', { festival: 'off' }),
    ])
    const saved = { time: 'dusk', season: 'spring', festival: 'off' }
    assert.deepEqual((await worker.request('office.get')).scene, saved)
    await assert.rejects(worker.request('office.scene', { season: '../x' }))
  } finally {
    await worker.deactivate()
  }
})

test('The theme survives a restart and rejects nonsense', async () => {
  const host = hostWith({ theme: 'midnight' })
  const worker = await mountWorker(main, { host })
  try {
    assert.equal((await worker.request('office.get')).theme, 'midnight')
    await worker.request('office.theme', { theme: 'california' })
    assert.equal((await worker.request('office.get')).theme, 'california')
    await assert.rejects(worker.request('office.theme', { theme: '../x' }))
  } finally {
    await worker.deactivate()
  }
})

test('A quiet round costs two processes and asks only about bots that moved', async () => {
  const calls: string[] = []
  let state = 'working'
  const command = async (...args: string[]) => {
    calls.push(args.slice(0, 2).join(' '))
    if (args[1] === 'list') return { bots: ['a', 'b', 'c'].map((id) => ({ ...bot, id, name: id })) }
    if (args[0] === 'worktree')
      return { worktrees: [{ worktreeId: 'w', bot: 'b', agents: [{ paneKey: 'p', state }] }] }
    return { counts: { needs_you: 2, in_progress: 1 }, items: [] }
  }
  const memory = new Map()
  const round = async () => {
    calls.length = 0
    const team = await discover(command as typeof run, memory)
    assert.deepEqual(
      team.bots.map((b) => b.asks),
      [2, 2, 2],
    )
    return calls.length
  }
  assert.equal(await round(), 5)
  assert.equal(await round(), 2)
  state = 'done'
  assert.equal(await round(), 3)
  // Counts are never trusted for more than three minutes.
  for (const m of memory.values()) m.at -= 180_001
  assert.equal(await round(), 5)
})

test('Rounds never overlap, and frames on screen are counted', async () => {
  let running = 0,
    most = 0,
    rounds = 0
  const slow = {
    default: (api: OrcaWorkerApi) =>
      start(api, async () => {
        rounds++
        most = Math.max(most, ++running)
        await new Promise((done) => setTimeout(done, 40))
        running--
        return emptyTeam()
      }),
    deactivate,
  }
  const worker = await mountWorker(slow, { host: hostWith() })
  try {
    const say = (id: string, state: string) => worker.request('office.presence', { id, state })
    assert.equal(await say('a', 'live'), 1)
    assert.equal(await say('b', 'ambient'), 2)
    assert.equal(await say('a', 'hidden'), 1)
    assert.equal(await say('b', 'hidden'), 0)
    for (let i = 0; i < 10; i++) await say('a', i % 2 ? 'hidden' : 'live')
    await new Promise((done) => setTimeout(done, 150))
    assert.equal(most, 1)
    assert.ok(rounds <= 2)
    await assert.rejects(worker.request('office.presence', { id: 7, state: 'live' } as never))
  } finally {
    await worker.deactivate()
  }
})

test('A lost terminal falls back to its workspace and unlisted targets are ignored', async () => {
  const host = hostWith()
  host.respond('terminal.focus', { focused: false })
  const worker = await mountWorker(main, { host })
  try {
    const { people } = await worker.request('office.get')
    assert.equal(await worker.request('office.open', { id: 'invented' }), false)
    assert.equal(await worker.request('office.open', { id: people[0].id }), true)
    assert.deepEqual(host.callsOf('workspace.open'), [{ workspaceId: 'w' }])
  } finally {
    await worker.deactivate()
  }
})
test('An unavailable workspace still shows its permission state and no data leaks', async () => {
  const host = hostWith()
  host.respond('agents.list', () => {
    throw Error('unavailable')
  })
  host.respond('workspace.list', {
    workspaces: [
      { ...space, status: { state: 'permission', unread: true, terminalCount: 1, lastActivityAt: 1 } },
    ],
    truncated: false,
  })
  const worker = await mountWorker(main, { host })
  try {
    const s = await worker.request('office.get')
    assert.ok(s.partial)
    assert.equal(s.asks, 1)
    assert.ok(!JSON.stringify(s).includes(space.path))
  } finally {
    await worker.deactivate()
  }
})

test('All new skins resolve to shipped rigs, including old saved choices and cross-role dressing', async () => {
  const location = new URL('../assets/models/', import.meta.url)
  const { models } = JSON.parse(readFileSync(new URL('manifest.json', location), 'utf8'))
  const roles = {
    通用助理: 'orca-butler',
    'Studio 视频制作': 'blue-puppy',
    UI: 'purple-rabbit',
    'Book 内容研究': 'panda-editor',
    社媒运营管理: 'coral-octopus',
    QA: 'red-crab',
    'GitHub 仓库管理员': 'mint-robot',
    产品规划: 'gold-shiba',
    Slide: 'gold-shiba',
  }
  for (const [name, file] of Object.entries(roles))
    assert.equal(match(models, { name }).file, 'bots/bot-' + file + '.glb')
  assert.equal(match(models, { name: '', skin: 'ops' }).id, 'ops')
  assert.equal(match(models, { name: '', skin: 'speaker' }).id, 'planner')
  assert.equal(match(models, { name: '', skin: 'studio' }).id, 'studio')
  assert.equal(match(models, { name: '', skin: 'growth' }).id, 'growth')
  assert.equal(match(models, { name: '', skin: 'search' }).id, 'search')
  assert.equal(match(models, { name: '', skin: 'review' }).id, 'review')
  const host = hostWith()
  const worker = await mountWorker(main, { host })
  try {
    const p = (await worker.request('office.get')).people[0]
    const files = new Set()
    for (const spec of models) {
      const updated = await worker.request('office.skin', { id: p.id, skin: spec.id })
      assert.equal(match(models, updated.people[0]).id, spec.id)
      assert.deepEqual(host.data().storage, { skins: { [p.id]: spec.id } })
      assert.equal(spec.sharedWalk, true)
      if (spec.agent) assert.equal(spec.file, 'workers/worker-' + spec.agent + '.glb')
      const glb = readFileSync(new URL(spec.file, location))
      assert.equal(glb.toString('utf8', 0, 4), 'glTF')
      assert.equal(glb.length, glb.readUInt32LE(8))
      const info = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
      assert.equal(info.skins[0].joints.length, 24)
      assert.ok(info.extensionsRequired.includes('KHR_draco_mesh_compression'))
      assert.ok(info.extensionsRequired.includes('EXT_texture_webp'))
      files.add(spec.file)
    }
    assert.equal(files.size, 31)
  } finally {
    await worker.deactivate()
  }
})

const rosterModels = JSON.parse(
  readFileSync(new URL('../assets/models/manifest.json', import.meta.url), 'utf8'),
).models
function members(names: string[], kind = 'bot') {
  return names.map((name, i) => ({ id: kind + i, name, kind, skin: '' }))
}

test('Twenty-five distinct job roles keep their own sculpts, including overlapping keywords', () => {
  const roles = {
    Butler: 'butler',
    'GitHub 仓库': 'builder',
    'Social media': 'social',
    'Growth 数据运营': 'growth',
    Docs: 'reader',
    'Slide deck': 'planner',
    'Podcast studio': 'studio',
    'UI design': 'painter',
    QA: 'review',
    'SEO research': 'search',
    'DevOps 运维': 'ops',
    Illustration: 'image',
    'Video editing': 'editor',
    Release: 'release',
    'Bug 调试': 'debug',
    '法务 Legal': 'strategy',
    社区活动: 'community',
    'On-call 告警': 'oncall',
    'Cloud infra': 'cloud',
    'Support 客服': 'support',
    'Backend database': 'backend',
    调研情报: 'intel',
    系统设计: 'architect',
    Security: 'security',
    'Finance 预算': 'finance',
  }
  const people = members(Object.keys(roles))
  const mapping = assignModels(rosterModels, people)
  const ids = people.map((p) => mapping.get(p.id).id)
  assert.deepEqual(ids, Object.values(roles))
  assert.equal(new Set(ids).size, 25)
})

test('Random names, duplicate names and same-role teams exhaust the pool before repeating', () => {
  let seed = 419
  for (const kind of ['bot', 'space']) {
    for (const prefix of ['', 'QA', 'identical']) {
      const people = members(
        Array.from({ length: 50 }, () => {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
          return prefix === 'identical' ? prefix : prefix + ' ' + seed.toString(36)
        }),
        kind,
      )
      const all = assignModels(rosterModels, people)
      for (const batch of [people.slice(0, 25), people.slice(25)]) {
        const first = assignModels(rosterModels, batch)
        assert.equal(new Set(batch.map((p) => all.get(p.id).id)).size, 25)
        assert.deepEqual(first, assignModels(rosterModels, [...batch].reverse()))
        assert.deepEqual(first, new Map(batch.map((p) => [p.id, all.get(p.id)])))
      }
    }
  }
})

test('A new outfit for one person hardly touches the others', () => {
  const people = members(Array.from({ length: 12 }, (_, i) => 'Someone ' + i * 7))
  const before = assignModels(rosterModels, people)
  for (const [i, p] of people.entries()) {
    const dressed = people.map((q) => (q === p ? { ...q, skin: 'claude' } : q))
    const after = assignModels(rosterModels, dressed)
    // At most a short chain moves into the character that just came free.
    const moved = people.filter((q, j) => j !== i && after.get(q.id).id !== before.get(q.id).id)
    assert.ok(moved.length <= 3, moved.length + ' others changed')
  }
})

test('Manual skins reserve the pool before keyword and fallback allocation', () => {
  const people = members(['QA', 'QA', 'Code', ...Array(22).fill('misc')])
  people[24].skin = 'review'
  const active = assignModels(rosterModels, [...members(['QA'], 'space'), ...people])
  assert.equal(active.get('bot24').id, 'review')
  assert.equal(active.get('bot2').id, 'builder')
  assert.equal(new Set(people.map((p) => active.get(p.id).id)).size, 25)
  people[23].skin = 'review'
  const pinned = assignModels(rosterModels, people)
  assert.equal(pinned.get('bot23').id, 'review')
  assert.equal(pinned.get('bot24').id, 'review')
  assert.equal(new Set(pinned.values()).size, 24)
})

test('Unknown agent providers cannot displace the first round of bots and workspaces', () => {
  const roster = [...members(['SEO', 'Video', 'Slide']), ...members(Array(22).fill('QA'), 'space')]
  const others = members(['QA', 'developer', 'document'], 'agent')
  const mixed = assignModels(rosterModels, [...others, ...roster])
  const original = assignModels(rosterModels, roster)
  for (const p of roster) assert.equal(mixed.get(p.id), original.get(p.id))
  assert.equal(new Set(roster.map((p) => mixed.get(p.id).id)).size, 25)
})

const localRoster = process.env.OIL_OFFICE_TEST_ROSTER
if (localRoster)
  test('A local bot roster of up to 25 gets unique models', () => {
    const people = members(JSON.parse(localRoster))
    assert.ok(people.length <= 25)
    const assignments = assignModels(rosterModels, people)
    assert.equal(new Set(people.map((p) => assignments.get(p.id).id)).size, people.length)
  })
