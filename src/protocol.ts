import type { HostResult } from 'orca/host'
export type Space = HostResult<'workspace.list'>['workspaces'][number]
export type Project = HostResult<'project.list'>['projects'][number]
export type Agent = HostResult<'agents.list'>['agents'][number]
export type Person = {
  id: string
  kind: 'bot' | 'agent' | 'space'
  name: string
  agent: string
  group: string
  busy: boolean
  asks: number
  tool: string
  owner: string
  skin: string
  canOpen: boolean
  paused: boolean
  /** Finished within the last half hour. */
  recent: boolean
}
export type Scene = { time: string; season: string; festival: string }
export type Snapshot = {
  people: Person[]
  busy: number
  asks: number
  partial: boolean
  theme: string
  scene: Scene
  /** The chosen language: auto, zh or en. */
  lang: string
}
export type Target = { workspaceId: string; terminalId?: string | null }
declare module 'orca' {
  interface PluginRequests {
    'office.get': { output: Snapshot }
    'office.open': { input: { id: string }; output: boolean }
    'office.theme': { input: { theme: string }; output: boolean }
    'office.scene': { input: Partial<Scene>; output: boolean }
    'office.lang': { input: { lang: string }; output: boolean }
    /** Opens the full-width office. False when Orca's CLI cannot be reached. */
    'office.wide': { output: boolean }
    /** Claims a perk ordered from the command palette, or ''. */
    'office.take': { output: string }
    'office.presence': { input: { id: string; state: string; locale?: string }; output: number }
    'office.skin': { input: { id: string; skin: string }; output: Snapshot }
  }
  interface PluginPanelEvents {
    'office.changed': null
    'office.perk': null
  }
}
