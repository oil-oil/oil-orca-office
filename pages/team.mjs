// The invented team of the online demo. Every name is made up.
// Text comes in pairs: English, then Chinese.
const bot = (name, more = {}) => ({ kind: 'bot', name, agent: 'claude', group: 'Bot', ...more })
const agent = (name, task, lead, more = {}) => ({
  id: name.toLowerCase(),
  kind: 'agent',
  name: task,
  agent: name,
  group: 'acme-app',
  owner: lead,
  busy: true,
  ...more,
})
const space = (name) => ({ kind: 'space', name: [name, name], agent: '', group: 'acme-app' })

export const team = () =>
  [
    bot(['Butler', '管家'], { busy: true }),
    bot(['Frontend', '前端'], { busy: true, tool: 'Edit' }),
    bot(['Backend', '后端'], { busy: true, tool: 'Bash' }),
    bot(['Design', '设计']),
    bot(['Docs', '文档']),
    bot(['Growth', '增长']),
    bot(['QA', '测试'], { asks: 1 }),
    bot(['DevOps', '运维'], { busy: true }),
    bot(['Research', '研究'], { busy: true, tool: 'WebSearch' }),
    bot(['Security', '安全'], { busy: true }),
    bot(['Release', '发布']),
    bot(['Support', '客服']),
    bot(['Architect', '架构']),
    bot(['Community', '社区']),
    bot(['Finance', '财务'], { paused: true }),
    bot(['Video', '视频']),
    agent('Claude', ['Checkout flow', '结账流程'], 'frontend', { tool: 'Edit' }),
    agent('Codex', ['Unit tests', '单元测试'], 'frontend', { tool: 'Bash' }),
    agent('Antigravity', ['Landing page', '落地页'], 'frontend'),
    agent('Kimi', ['Translations', '多语言文案'], 'docs', { tool: 'Write' }),
    agent('OpenCode', ['Query planner', '查询优化'], 'backend'),
    agent('Gemini', ['Release notes', '更新日志'], 'release', { busy: false, recent: true }),
    space('mobile-app'),
    space('landing-page'),
    space('billing'),
    space('playground'),
  ].map((p) => ({
    id: p.name[0].toLowerCase(),
    busy: false,
    asks: 0,
    tool: '',
    owner: '',
    skin: '',
    canOpen: true,
    paused: false,
    recent: false,
    ...p,
  }))

const idle = { busy: false, asks: 0, tool: '', recent: false }
const working = (tool) => ({ ...idle, busy: true, tool })
/** A working day in a loop. Each beat changes a few people, and the last ones
 * bring everybody back to where the first one starts. */
export const beats = [
  { frontend: working('Read'), claude: working('Bash') },
  { qa: working('Bash'), design: { ...idle, asks: 1 } },
  // Done at the long table, so back up the stairs to a desk.
  { codex: { ...idle, recent: true }, research: working('WebFetch') },
  { gemini: working('Write'), release: working('Bash') },
  { design: working('Edit'), backend: working('Grep') },
  // Off through the door, and back in later with a new job.
  { opencode: idle, docs: { ...idle, asks: 1 } },
  { codex: working('Bash'), security: idle },
  { docs: working('Write'), release: idle, kimi: working('Edit') },
  { opencode: working('Read'), qa: { ...idle, asks: 1 } },
  { design: idle, gemini: { ...idle, recent: true }, security: working('Grep') },
  { docs: idle, frontend: working('Edit'), backend: working('Bash') },
]
