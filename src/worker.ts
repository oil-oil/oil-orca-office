import type { OrcaWorkerApi } from 'orca/worker'
import type { Space, Agent, Project, Scene } from './protocol'
import { defaults, tidy, valid } from './calendar.mjs'
import { LANGS, notes, spoken } from './language.mjs'
import { Activity, project } from './office'
import { discover, emptyTeam, openOffice, type Memory } from './bots'
let cleanup = () => {}
export function deactivate() {
  cleanup()
}

export default function activate(orca: OrcaWorkerApi) {
  return start(orca)
}
export function start(orca: OrcaWorkerApi, readTeam = discover, open = openOffice) {
  let spaces: Space[] = [],
    projects: Project[] = [],
    team = emptyTeam()
  const agents = new Map<string, Agent[]>(),
    activity = new Activity()
  let skins: Record<string, string> = {},
    partial = false,
    theme = '',
    scene: Scene = defaults,
    lang = 'auto',
    // Only frames know Orca's language. Remember the last one for the status bar.
    locale = '',
    closed = false,
    lastStatus = ''
  const view = () =>
    project(spaces, projects, agents, team, activity, skins, partial, theme, scene, lang)
  const words = () => notes[spoken(lang, locale) as 'zh' | 'en']
  let current = view()
  let publishTimer: ReturnType<typeof setTimeout> | undefined
  // Tool events come in bursts. Work the picture out when somebody asks for it,
  // or once per burst, never once per event.
  let stale = false
  function fresh() {
    if (stale) {
      stale = false
      activity.expire()
      current = view()
    }
    return current
  }
  // Frames say when they are on screen. A crashed frame falls silent and expires.
  const watchers = new Map<string, number>()
  const watched = () => {
    for (const [id, until] of watchers) if (until < Date.now()) watchers.delete(id)
    return watchers.size > 0
  }
  function publish() {
    if (closed) return
    stale = true
    publishTimer ??= setTimeout(announce, watched() ? 120 : 1000)
  }
  function announce() {
    publishTimer = undefined
    if (closed) return
    const { busy, asks } = fresh().snapshot
    const text = words().status(busy, asks)
    if (text !== lastStatus) {
      lastStatus = text
      void orca.host
        .call('statusBar.update', {
          id: 'office',
          text,
          tooltip: 'Oil Office',
          tone: asks ? 'warning' : busy ? 'accent' : 'neutral',
        })
        .catch(() => {
          lastStatus = ''
        })
    }
    // A small invalidation also fits very large offices.
    orca.panels.post('office.changed', null)
  }
  const memory: Memory = new Map()
  let poll: ReturnType<typeof setTimeout> | undefined,
    polling = false,
    polledAt = 0
  /** Once a minute with the office on screen. Otherwise only the status bar needs it. */
  const pause = () => (watched() && team.bots.length ? 60_000 : 600_000)
  async function bots() {
    if (polling || closed) return
    polling = true
    clearTimeout(poll)
    team = await readTeam(undefined, memory).catch(emptyTeam)
    polling = false
    polledAt = Date.now()
    if (closed) return
    publish()
    poll = setTimeout(bots, pause())
  }
  orca.panels.handle('office.presence', ({ id, state, locale: now }) => {
    if (typeof id !== 'string' || id.length > 64) throw Error('Invalid frame')
    if (typeof now === 'string' && now !== locale && /^[A-Za-z0-9-]{2,35}$/.test(now)) {
      locale = now
      void orca.storage.set('locale', now).catch(() => {})
      publish()
    }
    const before = watched()
    if (state === 'hidden') watchers.delete(id)
    else watchers.set(id, Date.now() + 150_000)
    if (watched() !== before && !polling) {
      clearTimeout(poll)
      poll = setTimeout(bots, Math.max(0, polledAt + (before ? 600_000 : 45_000) - Date.now()))
    }
    return watchers.size
  })
  let fetching = false,
    queued = false,
    refreshTimer: ReturnType<typeof setTimeout> | undefined
  const failed = new Set<string>()
  const dirty = new Set<string>()
  async function refresh() {
    if (fetching) {
      queued = true
      return
    }
    fetching = true
    try {
      const [result, list] = await Promise.all([
        orca.host.call('workspace.list', { includeStatus: true }),
        orca.host.call('project.list'),
      ])
      if (closed) return
      spaces = result.workspaces
      projects = list.projects
      const live = new Set(spaces.map((w) => w.id))
      for (const id of agents.keys()) if (!live.has(id)) agents.delete(id)
      for (const id of failed) if (!live.has(id)) failed.delete(id)
      const pending = spaces.filter((w) => dirty.has(w.id) || failed.has(w.id) || !agents.has(w.id))
      dirty.clear()
      pending.sort(
        (a, b) =>
          Number(!b.status || b.status.state !== 'inactive') -
          Number(!a.status || a.status.state !== 'inactive'),
      )
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let w; !closed && (w = pending.shift());) {
            try {
              agents.set(w.id, (await orca.host.call('agents.list', { workspaceId: w.id })).agents)
              failed.delete(w.id)
            } catch {
              failed.add(w.id)
            }
          }
        }),
      )
      partial = !!(result.truncated || result.statusTruncated || list.truncated || failed.size)
    } catch {
      partial = true
    } finally {
      fetching = false
      publish()
      if (queued && !closed) {
        queued = false
        schedule()
      }
    }
  }
  function schedule(id?: string) {
    if (closed) return
    if (id) dirty.add(id)
    if (!refreshTimer)
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined
        void refresh()
      }, 300)
  }
  orca.events.on('workspace.changed', ({ context }) => schedule(context?.workspaceId))
  orca.events.on('workspace.created', (e) => schedule(e.workspaceListId ?? e.workspaceId))
  orca.events.on('workspace.removed', (e) => schedule(e.workspaceListId ?? e.workspaceId))
  orca.events.on('agent.status.changed', (e) => {
    const w = spaces.find(
      (s) => s.id === (e.workspaceListId ?? e.workspaceId) || e.workspaceId?.endsWith('::' + s.path),
    )
    const a = (w ? agents.get(w.id) : [...agents.values()].flat())?.find(
      (a) =>
        (e.terminalId && e.terminalId === a.terminalId) || (e.sessionId && e.sessionId === a.sessionId),
    )
    if (a) {
      a.state = e.state
      if (e.state === 'done' && e.terminalId)
        activity.calls = activity.calls.filter((c) => c.terminalId !== e.terminalId)
      publish()
    }
    schedule(w?.id ?? e.workspaceListId)
  })
  for (const hook of ['agent.tool.before', 'agent.tool.after'] as const) {
    orca.hooks.on(hook, (e) => {
      activity.change(e, hook === 'agent.tool.before')
      queueMicrotask(publish)
    })
  }
  const show = async (where: 'panel' | 'wide' = 'panel') => ((await open(where)) ? '' : words().lost)
  orca.commands.register('office.open', () => show())
  orca.commands.register('office.wide', () => show('wide'))
  orca.panels.handle('office.wide', () => open('wide'))
  // A perk from the palette goes to whichever office is on screen. If none claims
  // it, open the sidebar, and that one will.
  let perk = '',
    perkUntil = 0
  const treat = async (kind: string) => {
    perk = kind
    perkUntil = Date.now() + 20_000
    orca.panels.post('office.perk', null)
    await new Promise((done) => setTimeout(done, 600))
    return perk && !closed ? show() : ''
  }
  orca.commands.register('office.coffee', () => treat('coffee'))
  orca.commands.register('office.whip', () => treat('whip'))
  orca.panels.handle('office.take', () => {
    const kind = Date.now() < perkUntil ? perk : ''
    perk = ''
    return kind
  })
  orca.panels.handle('office.open', async ({ id }) => {
    const target = fresh().targets.get(id)
    if (!target) return false
    const { terminalId, workspaceId } = target
    if (
      terminalId &&
      (await orca.host
        .call('terminal.focus', { terminalId })
        .then((r) => r.focused)
        .catch(() => false))
    )
      return true
    return orca.host
      .call('workspace.open', { workspaceId })
      .then((r) => r.opened)
      .catch(() => false)
  })
  let write = Promise.resolve()
  orca.panels.handle('office.skin', async ({ id, skin }) => {
    await ready
    if (
      !fresh().snapshot.people.some((p) => p.id === id) ||
      typeof skin !== 'string' ||
      !/^[a-z0-9_-]{0,60}$/.test(skin)
    )
      throw Error('Invalid selection')
    const next = write.then(async () => {
      const copy = { ...skins }
      if (skin) copy[id] = skin
      else delete copy[id]
      await orca.storage.set('skins', copy)
      skins = copy
      publish()
    })
    write = next.catch(() => {})
    await next
    return fresh().snapshot
  })
  orca.panels.handle('office.theme', async ({ theme: next }) => {
    await ready
    if (typeof next !== 'string' || !/^[a-z]{1,20}$/.test(next)) throw Error('Invalid theme')
    await orca.storage.set('theme', next)
    theme = next
    publish()
    return true
  })
  orca.panels.handle('office.lang', async ({ lang: next }) => {
    await ready
    if (!LANGS.includes(next)) throw Error('Invalid language')
    await orca.storage.set('lang', next)
    lang = next
    publish()
    return true
  })
  let saving = Promise.resolve()
  orca.panels.handle('office.scene', async (patch) => {
    await ready
    if (!valid(patch)) throw Error('Invalid scene')
    // One at a time, so quick taps on different rows all survive.
    const next = saving.then(async () => {
      const merged = tidy({ ...scene, ...patch }) as Scene
      await orca.storage.set('scene', merged)
      scene = merged
      publish()
    })
    saving = next.catch(() => {})
    await next
    return true
  })
  const ready = Promise.all([
    refresh(),
    orca.storage
      .get('scene')
      .catch(() => null)
      .then((value) => {
        scene = tidy(value) as Scene
      }),
    orca.storage
      .get('lang')
      .catch(() => null)
      .then((value) => {
        if (LANGS.includes(value as string)) lang = value as string
      }),
    orca.storage
      .get('locale')
      .catch(() => null)
      .then((value) => {
        if (typeof value === 'string') locale = value
      }),
    orca.storage
      .get('theme')
      .catch(() => null)
      .then((value) => {
        if (typeof value === 'string') theme = value
      }),
    orca.storage
      .get('skins')
      .catch(() => null)
      .then((value) => {
        if (value && typeof value === 'object' && !Array.isArray(value))
          skins = Object.fromEntries(
            Object.entries(value).filter(([, v]) => typeof v === 'string'),
          ) as Record<string, string>
      }),
  ]).then(publish)
  // Hold the first view until the team is known. Otherwise the office opens
  // with a few strangers and is rebuilt seconds later.
  const firstTeam = bots()
  const patience = new Promise<void>((done) => setTimeout(done, 6000).unref())
  orca.panels.handle('office.get', async () => {
    await ready
    await Promise.race([firstTeam, patience])
    return fresh().snapshot
  })
  const retry = setInterval(() => {
    if (partial) schedule()
    else if (activity.calls.length) publish()
  }, 30000)
  cleanup = () => {
    closed = true
    clearTimeout(poll)
    clearTimeout(refreshTimer)
    clearTimeout(publishTimer)
    clearInterval(retry)
  }
}
