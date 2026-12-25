import { ownerKey, viewFolder, type Team } from './bots'
import type { Agent, Space, Project, Snapshot, Target, Person, Scene } from './protocol'
import { defaults } from './calendar.mjs'
import type { PluginHooks } from 'orca/worker'
import { createHash } from 'node:crypto'

type Tool = PluginHooks['agent.tool.before']['event']
export class Activity {
  calls: Array<Pick<Tool, 'agent' | 'tool' | 'terminalId' | 'workspaceId' | 'callId'> & { at: number }> =
    []
  change({ agent, tool, terminalId, workspaceId, callId }: Tool, start: boolean) {
    if (start) {
      this.calls.push({ agent, tool, terminalId, workspaceId, callId, at: Date.now() })
      if (this.calls.length > 1024) this.calls.shift()
    } else {
      const i = this.calls.findIndex(
        (c) =>
          c.agent === agent &&
          c.terminalId === terminalId &&
          (callId ? c.callId === callId : c.tool === tool && c.workspaceId === workspaceId),
      )
      if (i >= 0) this.calls.splice(i, 1)
    }
  }
  expire() {
    this.calls = this.calls.filter((c) => Date.now() - c.at < 300_000)
  }
  get(w: Space, a?: Agent) {
    const c = this.calls.findLast(
      (c) =>
        Date.now() - c.at < 300_000 &&
        (c.terminalId && a
          ? c.terminalId === a.terminalId
          : (w.id === c.workspaceId || (w.path && c.workspaceId?.endsWith('::' + w.path))) &&
            (!a || a.agent === c.agent)),
    )
    return c?.tool.slice(0, 64) ?? ''
  }
}

function key(...parts: unknown[]) {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24)
}
export function project(
  spaces: Space[],
  projects: Project[],
  agents: Map<string, Agent[]>,
  team: Team,
  activity: Activity,
  skins: Record<string, string>,
  partial = false,
  theme = '',
  scene: Scene = defaults,
  lang = 'auto',
) {
  const people: Person[] = [],
    targets = new Map<string, Target>()
  const make = (
    id: string,
    kind: Person['kind'],
    name: string,
    agent: string,
    group: string,
  ): Person => ({
    id,
    kind,
    name: name.slice(0, 100),
    agent,
    group: group.slice(0, 100),
    busy: false,
    asks: 0,
    tool: '',
    owner: '',
    skin: skins[id] ?? '',
    canOpen: false,
    paused: false,
    recent: false,
  })
  function link(p: Person, w: Space, terminalId?: string | null) {
    targets.set(p.id, { workspaceId: w.id, terminalId })
    p.canOpen = true
  }
  const bots = new Map(
    team.bots.map((b) => {
      const p = make(key('bot', b.id), 'bot', b.name, b.agent, 'Bot')
      p.paused = !!b.paused
      p.busy = !p.paused && b.running > 0
      p.asks = b.asks
      people.push(p)
      return [b.id, p]
    }),
  )
  const names = new Map(projects.map((p) => [p.id, p.name]))
  for (const w of spaces) {
    // The folder our own wide view lives in is not a colleague.
    if (viewFolder.test(w.path)) continue
    const group = names.get(w.projectId ?? '') || w.project || ''
    const label = group && ['main', 'master', group].includes(w.name) ? group : w.name
    const home = team.bots.find(
      (b) => b.home === w.id || (!b.home && w.kind === 'folder' && w.name === b.name),
    )
    const parent = home && bots.get(home.id)
    const rows = agents.get(w.id) ?? []
    if (parent) link(parent, w)
    const anonymous = new Map<string, number>()
    for (const a of rows) {
      const tool = activity.get(w, a)
      const busy = a.state === 'working' || !!tool
      const asks = Number(a.state === 'blocked' || a.state === 'waiting')
      const dispatched = team.owners.get(ownerKey(w.id, a.agent, a.task?.title))
      const owner = dispatched || team.owners.get(w.id)
      if (parent && !dispatched) {
        parent.busy ||= busy
        parent.asks = Math.max(asks, parent.asks)
        if (tool) parent.tool = tool
        if (busy || asks) link(parent, w, a.terminalId)
        continue
      }
      const base = key('agent', w.id, a.terminalId || a.sessionId || [a.agent, a.task?.title, a.title])
      const index = anonymous.get(base) ?? 0
      anonymous.set(base, index + 1)
      const id = index ? base + '-' + index : base
      const p = make(
        id,
        'agent',
        a.task?.title || a.title || a.agent || label,
        a.agent ?? '',
        [group, label].filter((x, i, a) => x && a.indexOf(x) === i).join(' / '),
      )
      p.tool = tool
      p.asks = asks
      p.busy = busy
      p.recent = !!a.stateStartedAt && Date.now() - a.stateStartedAt < 1_800_000
      p.owner = bots.get(owner ?? '')?.id ?? ''
      link(p, w, a.terminalId)
      people.push(p)
    }
    if (rows.length === 0) {
      const p = parent ?? make(key('space', w.id), 'space', label, '', group)
      p.tool = activity.get(w)
      p.busy ||= w.status?.state === 'working' || !!p.tool
      p.asks = Math.max(p.asks, Number(w.status?.state === 'permission'))
      if (!parent) {
        p.owner = bots.get(team.owners.get(w.id) ?? '')?.id ?? ''
        link(p, w)
        people.push(p)
      }
    }
  }
  const snapshot: Snapshot = {
    people,
    busy: people.filter((p) => p.busy).length,
    asks: people.reduce((n, p) => n + p.asks, 0),
    partial,
    theme,
    scene,
    lang,
  }
  return { snapshot, targets }
}
