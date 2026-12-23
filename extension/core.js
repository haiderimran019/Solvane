// Solvane core: pure functions shared by the content script, popup and tests.
// No DOM, no chrome.* calls, no network.
(function (root) {
  const MARK_START = '[SOLVANE]'
  const MARK_END = '[/SOLVANE]'
  const DEFAULT_NAME = 'Untitled project'
  const HISTORY_LIMIT = 20

  const LIST_FIELDS = ['decisions', 'constraints', 'tried', 'questions']
  const TEXT_FIELDS = ['project', 'goal', 'status', 'next']

  // Labels an AI might use for each field, lowercase.
  const ALIASES = {
    project: ['project', 'project name'],
    goal: ['goal', 'objective', 'aim'],
    status: ['status', 'where we are', 'current state', 'progress', 'done so far'],
    next: ['next step', 'next steps', 'next'],
    decisions: ['decisions', 'decisions so far', 'key decisions'],
    constraints: ['constraints', 'requirements'],
    tried: ['already tried', 'tried', 'do not repeat', "don't repeat", 'dead ends'],
    questions: ['open questions', 'questions', 'unknowns']
  }
  const KEY_TO_FIELD = {}
  Object.entries(ALIASES).forEach(([field, keys]) => keys.forEach((k) => { KEY_TO_FIELD[k] = field }))

  const PLACEHOLDER = /^(?:-|–|—|\.{3}|…|n\/?a|none|tbd|nothing yet)$/i
  const BULLET = /^(?:[-*•‣▪]|\d+[.)])\s+/

  const emptySummary = () => ({
    project: '', goal: '', status: '', next: '',
    decisions: [], constraints: [], tried: [], questions: []
  })

  const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value)

  // Accepts loose input (edited forms, imports) and returns a well-formed summary.
  function normalizeSummary (input) {
    const out = emptySummary()
    if (!input || typeof input !== 'object') return out
    TEXT_FIELDS.forEach((f) => {
      const v = typeof input[f] === 'string' ? input[f].replace(/\s+/g, ' ').trim() : ''
      out[f] = PLACEHOLDER.test(v) ? '' : clip(v, 600)
    })
    LIST_FIELDS.forEach((f) => {
      const raw = Array.isArray(input[f]) ? input[f] : typeof input[f] === 'string' ? input[f].split('\n') : []
      out[f] = raw
        .map((item) => String(item).replace(BULLET, '').replace(/\s+/g, ' ').trim())
        .filter((item) => item && !PLACEHOLDER.test(item))
        .slice(0, 15)
        .map((item) => clip(item, 300))
    })
    return out
  }

  const hasContent = (s) => Boolean(s && (s.goal || s.status || s.next))

  function buildSummaryRequest () {
    return [
      'Please summarise this project so I can continue it in another AI chat.',
      'Reply with only the block below, inside a code block, filled in from our conversation. Keep each line short and specific. Leave out any section that doesn\'t apply.',
      '',
      MARK_START,
      'Project: ',
      'Goal: ',
      'Status: ',
      'Next step: ',
      'Decisions:',
      '- ',
      'Constraints:',
      '- ',
      'Already tried:',
      '- ',
      'Open questions:',
      '- ',
      MARK_END
    ].join('\n')
  }

  // Reads a summary from an AI reply. Works with the raw block, a code block,
  // or rendered markdown where bullets have been turned into plain lines.
  // Returns null when there's nothing usable (e.g. the empty request template).
  function parseSummary (text) {
    if (typeof text !== 'string' || !text.trim()) return null
    let body = text
    const start = body.lastIndexOf(MARK_START)
    if (start !== -1) {
      body = body.slice(start + MARK_START.length)
      const end = body.indexOf(MARK_END)
      if (end !== -1) body = body.slice(0, end)
    }

    const found = emptySummary()
    let current = null
    let sawKey = false
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.trim().replace(/^```\w*$/, '').replace(/^#+\s*/, '')
      if (!line) continue
      const unstyled = line.replace(/\*\*|__/g, '')
      const keyMatch = unstyled.match(/^([A-Za-z][A-Za-z' ]{0,30}?)\s*:\s*(.*)$/)
      const field = keyMatch && KEY_TO_FIELD[keyMatch[1].trim().toLowerCase()]
      if (field) {
        sawKey = true
        current = field
        const value = keyMatch[2].trim()
        if (LIST_FIELDS.includes(field)) {
          if (value) found[field].push(value)
        } else {
          found[field] = value
        }
        continue
      }
      if (!current) continue
      if (LIST_FIELDS.includes(current)) found[current].push(unstyled)
      else found[current] = `${found[current]} ${unstyled}`.trim()
    }
    if (!sawKey) return null
    const summary = normalizeSummary(found)
    return hasContent(summary) ? summary : null
  }

  // ---------- Secrets ----------

  const TOKEN_PATTERNS = [
    /\b(?:sk-(?:proj-|ant-)?[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{30,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|glpat-[A-Za-z0-9_-]{20,})\b/g,
    /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
    /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g
  ]
  const ENV_LINE = /^(\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD)[A-Za-z0-9_]*\s*[=:]\s*)(["']?)(?!\[REDACTED\])\S.*$/gim
  const URL_PASSWORD = /\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)[^\s@/]+@/gi

  function redact (text) {
    if (typeof text !== 'string' || !text) return { text: text || '', count: 0 }
    let count = 0
    let out = text
    TOKEN_PATTERNS.forEach((pattern) => {
      out = out.replace(pattern, () => { count += 1; return '[REDACTED]' })
    })
    out = out.replace(ENV_LINE, (_, prefix, quote) => { count += 1; return `${prefix}${quote}[REDACTED]${quote}` })
    out = out.replace(URL_PASSWORD, (_, prefix) => { count += 1; return `${prefix}[REDACTED]@` })
    return { text: out, count }
  }

  // ---------- Handoff text ----------

  // Keeps the newest messages that fit in the character budget.
  function trimTranscript (messages, budget) {
    const list = (messages || []).filter((m) => m && m.text && m.text.trim())
    const kept = []
    let used = 0
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const text = list[i].text.trim()
      if (used + text.length <= budget) {
        kept.unshift({ role: list[i].role, text })
        used += text.length
        continue
      }
      if (!kept.length) {
        // A single message longer than the budget: keep its end, which is usually the freshest part.
        kept.unshift({ role: list[i].role, text: `…${text.slice(text.length - Math.max(budget - 1, 0))}` })
      }
      break
    }
    return { messages: kept, omitted: list.length - kept.length }
  }

  const speaker = (role, sourceName) => (role === 'user' ? 'Me' : sourceName)

  function formatTranscript (messages, sourceName) {
    return messages.map((m) => `${speaker(m.role, sourceName)}: ${m.text}`).join('\n\n')
  }

  function formatSummary (summary, projectName) {
    const s = normalizeSummary(summary)
    const lines = []
    const name = s.project || projectName
    if (name && name !== DEFAULT_NAME) lines.push(`Project: ${name}`)
    if (s.goal) lines.push(`Goal: ${s.goal}`)
    if (s.status) lines.push(`Where we are: ${s.status}`)
    if (s.next) lines.push(`Next step: ${s.next}`)
    const list = (label, items) => { if (items.length) lines.push(`${label}\n${items.map((i) => `- ${i}`).join('\n')}`) }
    list('Decisions so far:', s.decisions)
    list('Constraints:', s.constraints)
    list("Already tried (don't suggest these again):", s.tried)
    list('Open questions:', s.questions)
    return lines.join('\n')
  }

  // Builds the text inserted into the next AI. With a saved summary it leads with that;
  // otherwise it carries the end of the conversation and lets the next AI catch up.
  // The summary request and the AI's [SOLVANE] reply are bookkeeping, not conversation.
  const isSolvaneMessage = (m) => typeof m.text === 'string' && m.text.includes(MARK_START)

  function buildHandoff ({ sourceName = 'another AI', project = null, messages: all = [], note = '', budget = 12000, includeRecent = true } = {}) {
    const parts = []
    const messages = all.filter((m) => !isSolvaneMessage(m))
    const summary = project && hasContent(project.summary) ? project.summary : null
    if (summary) {
      parts.push(`I'm continuing a project from ${sourceName}. Here's where it stands. Read it, reply with the next step in a sentence or two, and then we'll carry on.`)
      parts.push(formatSummary(summary, project.name))
      if (includeRecent && messages.length) {
        const recent = trimTranscript(messages.slice(-6), Math.floor(budget / 2))
        if (recent.messages.length) parts.push(`The latest messages from ${sourceName}:\n\n${formatTranscript(recent.messages, sourceName)}`)
      }
    } else if (messages.length) {
      const t = trimTranscript(messages, budget)
      const left = t.omitted ? ` (${t.omitted} earlier ${t.omitted === 1 ? 'message is' : 'messages are'} left out)` : ''
      parts.push(`I'm continuing a conversation from ${sourceName}. Below is the end of it${left}. Read it, give me a short summary of where we are and the next step, and then we'll carry on.`)
      parts.push(`--- From ${sourceName} ---\n\n${formatTranscript(t.messages, sourceName)}\n\n--- End ---`)
    } else if (note && note.trim()) {
      parts.push(`I'm continuing a project from ${sourceName}.`)
    }
    if (note && note.trim()) parts.push(`My note: ${note.trim()}`)
    return redact(parts.join('\n\n')).text
  }

  // ---------- Projects ----------

  const newId = () => {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') return `p_${root.crypto.randomUUID().slice(0, 8)}`
    return `p_${Math.random().toString(36).slice(2, 10)}`
  }

  function createProject (name, now = Date.now()) {
    return { id: newId(), name: (name || '').trim() || DEFAULT_NAME, summary: null, history: [], createdAt: now, updatedAt: now }
  }

  // Saves a new summary and keeps the previous one in history so it can be restored.
  function applySummary (project, summary, now = Date.now()) {
    const next = normalizeSummary(summary)
    const history = project.summary
      ? [{ summary: project.summary, savedAt: project.updatedAt }, ...(project.history || [])].slice(0, HISTORY_LIMIT)
      : (project.history || [])
    const name = project.name === DEFAULT_NAME && next.project ? next.project : project.name
    return { ...project, name, summary: next, history, updatedAt: now }
  }

  function restoreVersion (project, index, now = Date.now()) {
    const entry = (project.history || [])[index]
    if (!entry) return project
    const history = project.history.filter((_, i) => i !== index)
    const base = { ...project, history }
    return applySummary(base, entry.summary, now)
  }

  function renameProject (project, name, now = Date.now()) {
    const clean = (name || '').trim()
    return clean ? { ...project, name: clip(clean, 80), updatedAt: now } : project
  }

  // "Fix login bug - Claude" -> "Fix login bug"
  function cleanTitle (title, providerName) {
    let t = (title || '').trim()
    if (providerName) t = t.replace(new RegExp(`\\s*[-|–—]\\s*${providerName}.*$`, 'i'), '')
    if (!t || new RegExp(`^(${providerName || ''}|new chat|chatgpt|claude|gemini|perplexity)$`, 'i').test(t)) return ''
    return clip(t, 80)
  }

  // ---------- Backup ----------

  function exportData (projects, settings, now = Date.now()) {
    return { app: 'solvane', version: 2, exportedAt: new Date(now).toISOString(), projects, settings }
  }

  // Merges a backup into the current projects. The newer copy of a project wins.
  function importData (data, existing) {
    if (!data || data.app !== 'solvane' || !Array.isArray(data.projects)) {
      throw new Error("That file isn't a Solvane backup.")
    }
    const map = new Map((existing || []).map((p) => [p.id, p]))
    let added = 0
    let updated = 0
    data.projects.forEach((raw) => {
      if (!raw || typeof raw.id !== 'string') return
      const project = {
        id: raw.id,
        name: typeof raw.name === 'string' && raw.name.trim() ? clip(raw.name.trim(), 80) : DEFAULT_NAME,
        summary: raw.summary ? normalizeSummary(raw.summary) : null,
        history: Array.isArray(raw.history)
          ? raw.history.filter((h) => h && h.summary).slice(0, HISTORY_LIMIT).map((h) => ({ summary: normalizeSummary(h.summary), savedAt: Number(h.savedAt) || 0 }))
          : [],
        createdAt: Number(raw.createdAt) || Date.now(),
        updatedAt: Number(raw.updatedAt) || Date.now()
      }
      const current = map.get(project.id)
      if (!current) { map.set(project.id, project); added += 1 } else if (project.updatedAt > current.updatedAt) { map.set(project.id, project); updated += 1 }
    })
    return { projects: [...map.values()].sort((a, b) => b.updatedAt - a.updatedAt), added, updated }
  }

  function timeAgo (ts, now = Date.now()) {
    const s = Math.max(0, Math.floor((now - ts) / 1000))
    if (s < 60) return 'just now'
    if (s < 3600) return `${Math.floor(s / 60)} min ago`
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`
    const d = Math.floor(s / 86400)
    return d === 1 ? 'yesterday' : `${d} days ago`
  }

  const DEFAULT_SETTINGS = { budget: 12000, includeRecent: true, showButton: true, lastTarget: '' }

  const api = {
    MARK_START, MARK_END, DEFAULT_NAME, DEFAULT_SETTINGS, LIST_FIELDS, TEXT_FIELDS,
    emptySummary, normalizeSummary, hasContent, buildSummaryRequest, parseSummary,
    redact, trimTranscript, formatTranscript, formatSummary, buildHandoff,
    createProject, applySummary, restoreVersion, renameProject, cleanTitle,
    exportData, importData, timeAgo
  }
  root.SolvaneCore = api
  if (typeof module !== 'undefined' && module.exports) module.exports = api
})(typeof globalThis !== 'undefined' ? globalThis : this)
