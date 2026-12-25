// Resolve saved IDs before any automatic allocation. Current IDs take
// precedence over legacy aliases when an old role gets its own sculpt.
export function selectedSkin(models, id) {
  return id && (models.find((m) => m.id === id) ?? models.find((m) => m.aliases?.includes(id)))
}

function hash(text) {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619)
  return h >>> 0
}

/** Every matching word counts once. Between equals, the longest word is the more
 * telling one: "database" beats the "data" inside it. */
function keywordHits({ name, words }, role) {
  const found = (role.keywords ?? [])
    .map((key) => key.toLowerCase())
    .filter((k) => (/^[a-z]{2,3}$/.test(k) ? words.includes(k) : name.includes(k)))
  return found.length && found.length + Math.max(...found.map((k) => k.length)) / 100
}

// Allocate before filtering, sorting by activity or slicing into rooms. Bots
// get the first round, so idle workspaces cannot displace the visible team.
export function assignModels(models, people) {
  const roles = models.filter((m) => !m.agent)
  const assigned = new Map()
  const pending = []
  let free = new Set(roles)
  for (const person of people) {
    const type = person.kind === 'agent' && person.agent?.toLowerCase().replace(/2$/, '')
    const fixed = selectedSkin(models, person.skin) || (type && models.find((m) => m.agent === type))
    if (fixed) {
      assigned.set(person.id, fixed)
      free.delete(fixed)
    } else {
      const name = person.name.trim().toLowerCase()
      const priority = person.kind === 'bot' ? 0 : person.kind === 'agent' ? 2 : 1
      pending.push({ id: person.id, name, words: name.split(/[^a-z0-9]+/), priority })
    }
  }
  pending.sort((a, b) => a.priority - b.priority)
  for (let offset = 0; offset < pending.length;) {
    if (!free.size) free = new Set(roles)
    if (!free.size) throw Error('The registry needs a default bot model')
    const batch = pending.slice(offset, offset + free.size)
    offset += batch.length
    // An explicit ID breaks ties between otherwise identical display names.
    batch.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    const candidates = []
    for (const p of batch)
      for (const role of free) {
        const hits = keywordHits(p, role)
        if (hits) candidates.push({ p, role, hits })
      }
    // Strongest matches first. Ties for one member follow registry order.
    candidates.sort((a, b) => b.hits - a.hits)
    for (const { p, role } of candidates) {
      if (!assigned.has(p.id) && free.delete(role)) assigned.set(p.id, role)
    }
    for (const p of batch) {
      if (assigned.has(p.id)) continue
      // Everybody ranks the characters in an order of their own, so a change of
      // outfit across the room leaves the others as they were.
      let role,
        best = -1
      for (const r of free) {
        const rank = hash(p.name + '\n' + r.id)
        if (rank > best) [role, best] = [r, rank]
      }
      assigned.set(p.id, role)
      free.delete(role)
    }
  }
  return assigned
}

export function match(models, person) {
  return assignModels(models, [person]).get(person.id)
}

/**
 * People with a reason to be in the room: every bot, plus agents that are
 * working, waiting for you or finished moments ago. Quiet workspaces stay in
 * the roster. Input order is kept, so status changes never reshuffle desks.
 */
export function onSite(people, limit = 24) {
  const bots = people.filter((p) => p.kind === 'bot')
  const weight = (p) => (p.busy ? 4 : 0) + (p.asks ? 2 : 0) + (p.recent ? 1 : 0)
  let others = people.filter((p) => p.kind !== 'bot' && weight(p))
  if (!bots.length && !others.length) others = people.slice(0, 8)
  const chosen = new Set([...others].sort((a, b) => weight(b) - weight(a)).slice(0, limit))
  return [...bots, ...others.filter((p) => chosen.has(p))]
}
