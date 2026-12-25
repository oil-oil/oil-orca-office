import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// The app can start with a shorter PATH than an interactive shell.
const cli =
  [
    '/Applications/Orca.app/Contents/Resources/bin/orca',
    '/usr/local/bin/orca',
    '/opt/homebrew/bin/orca',
  ].find(existsSync) ?? 'orca'

export function run<T>(...args: string[]): Promise<T> {
  return new Promise((resolve, reject) => {
    execFile(
      cli,
      [...args, '--environment', 'local', '--json'],
      { timeout: 10_000, maxBuffer: 12 * 1024 * 1024, windowsHide: true },
      (error, stdout) => {
        if (error) return reject(error)
        try {
          const response = JSON.parse(stdout)
          if (!response.ok) throw Error('Orca CLI unavailable')
          resolve(response.result)
        } catch (e) {
          reject(e)
        }
      },
    )
  })
}

export type Bot = {
  id: string
  name: string
  agent: string
  paused: boolean
  asks: number
  running: number
  home?: string
}
type Tree = {
  worktreeId: string
  identity?: { key: string }
  bot?: string
  botHome?: boolean
  agents?: {
    paneKey: string
    parentPaneKey?: string
    agentType?: string
    state: string
    taskTitle?: string
    stateStartedAt?: number
  }[]
}
export type Team = { bots: Bot[]; owners: Map<string, string> }
export const emptyTeam = (): Team => ({ bots: [], owners: new Map() })
export function treeId(w: Tree) {
  return w.identity?.key ? 'identity:' + w.identity.key : w.worktreeId
}
export function ownerKey(id: string, agent: string | null, task?: string | null) {
  return JSON.stringify([id, agent, task || ''])
}

// Orca can dispatch into a worktree outside the bot's own project. Follow
// parent panes first. Only keep identifiers, never chat or terminal previews.
export function relationships(bots: Bot[], trees: Tree[]): Team {
  const owners = new Map<string, string>()
  const byName = new Map(bots.map((b) => [b.name, b]))
  const panes = new Map<string, { parent?: string; owner?: string }>()
  for (const w of trees) {
    const bot = w.bot && byName.get(w.bot)
    if (bot) {
      if (w.botHome) bot.home = treeId(w)
      owners.set(treeId(w), bot.id)
    }
    for (const a of w.agents ?? [])
      panes.set(a.paneKey, { parent: a.parentPaneKey, owner: bot ? bot.id : undefined })
  }
  for (const w of trees)
    for (const a of w.agents ?? []) {
      if (!a.parentPaneKey || a.state === 'done') continue
      let p = panes.get(a.parentPaneKey)
      for (let i = 0; p?.parent && !p.owner && i < 12; i++) p = panes.get(p.parent)
      if (p?.owner) owners.set(ownerKey(treeId(w), a.agentType ?? null, a.taskTitle), p.owner)
    }
  return { bots, owners }
}

export type Memory = Map<string, { mark: string; at: number; asks: number; running: number }>
const STALE = 180_000

/**
 * Every CLI call is a process, so a round costs two plus one for each bot that
 * may have changed: its chats or agents look different, or its counts are old.
 */
export async function discover(command = run, memory: Memory = new Map()): Promise<Team> {
  try {
    const { bots } = await command<{ bots: Bot[] }>('bot', 'list')
    if (!bots?.length) return emptyTeam()
    const team: Bot[] = bots.map(({ id, name, agent, paused }) => ({
      id,
      name,
      agent,
      paused,
      asks: memory.get(id)?.asks ?? 0,
      running: memory.get(id)?.running ?? 0,
    }))
    const trees = await command<{ worktrees: Tree[] }>('worktree', 'ps', '--limit', '500')
      .then((r) => r.worktrees)
      .catch(() => null)
    const mark = (bot: Bot, i: number) =>
      JSON.stringify([
        bots[i],
        trees
          ?.filter((w) => w.bot === bot.name)
          .map((w) => w.agents?.map((a) => [a.paneKey, a.state, a.stateStartedAt])),
      ])
    const queue = team.flatMap((bot, i) => {
      const known = memory.get(bot.id),
        now = mark(bot, i)
      return known && trees && known.mark === now && Date.now() - known.at < STALE ? [] : [{ bot, now }]
    })
    await Promise.all(
      Array.from({ length: 2 }, async () => {
        for (let next; (next = queue.shift());) {
          const { bot, now } = next
          try {
            const { counts, items } = await command<{
              counts?: Record<string, number>
              items: { status: string }[]
            }>('bot', 'item', 'list', '--bot', bot.id, '--limit', '1')
            const count = (key: string) => counts?.[key] ?? items.filter((x) => x.status === key).length
            bot.asks = count('needs_you')
            bot.running = count('in_progress')
            memory.set(bot.id, { mark: now, at: Date.now(), asks: bot.asks, running: bot.running })
          } catch {
            /* An inaccessible bot does not block the rest. */
          }
        }
      }),
    )
    for (const id of memory.keys()) if (!team.some((b) => b.id === id)) memory.delete(id)
    return relationships(team, trees ?? [])
  } catch {
    return emptyTeam()
  }
}

/** The wide view opens a file of our own, so nobody has to add one to a project. */
export const viewFolder = /[\\/]assets[\\/]view[\\/]Oil Office$/
const viewFile = () =>
  fileURLToPath(new URL('../assets/view/Oil Office/Oil Office.oiloffice', import.meta.url))

/** Show the office in the sidebar or across the window. False without the CLI. */
export async function openOffice(where: 'panel' | 'wide' = 'panel', command = run): Promise<boolean> {
  try {
    const { plugins } = await command<{ plugins: { pluginKey: string; status: string }[] }>(
      'plugin',
      'list',
    )
    const key = plugins.find(
      (p) => p.pluginKey.endsWith('.oil-office') && p.status !== 'disabled',
    )?.pluginKey
    if (!key) return false
    await command(
      'plugin',
      'open',
      key,
      ...(where === 'wide' ? ['--editor', viewFile()] : ['--panel', 'oil-office']),
    )
    return true
  } catch {
    return false
  }
}
