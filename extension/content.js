// Solvane on an AI site: a small button, a panel, and the code that reads the
// chat and fills the message box. Reads the page only when the panel is opened.
(() => {
  if (window.__solvaneLoaded) return
  window.__solvaneLoaded = true

  const P = globalThis.SolvaneProviders
  const C = globalThis.SolvaneCore
  const S = globalThis.SolvaneStore
  const provider = P.byHost(location.hostname)
  if (!provider) return

  const NEW_PROJECT = '__new__'
  const SUMMARY_TIMEOUT = 3 * 60 * 1000
  const others = P.PROVIDERS.filter((p) => p.id !== provider.id)

  // ---------- Reading and writing the AI page ----------

  const isVisible = (el) => Boolean(el && (el.offsetParent !== null || el.getClientRects().length))
  const textOf = (el) => (el ? (el.innerText || el.textContent || '') : '').replace(/​/g, '').replace(/\n{3,}/g, '\n\n').trim()

  function firstMatch (selectors) {
    for (const selector of selectors) {
      try {
        const el = [...document.querySelectorAll(selector)].find(isVisible)
        if (el) return el
      } catch { /* a bad selector shouldn't break the others */ }
    }
    return null
  }

  // Returns the visible conversation as [{ role, text }] in page order.
  function readMessages () {
    const tagged = []
    const collect = (selectors, role) => selectors.forEach((selector) => {
      try { document.querySelectorAll(selector).forEach((el) => tagged.push({ el, role })) } catch { /* skip */ }
    })
    collect(provider.user, 'user')
    collect(provider.assistant, 'assistant')
    const outer = tagged.filter((t) => !tagged.some((o) => o.el !== t.el && o.el.contains(t.el)))
    const seen = new Set()
    const list = outer
      .filter((t) => (seen.has(t.el) ? false : seen.add(t.el)))
      .sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      .map((t) => ({ role: t.role, text: textOf(t.el) }))
      .filter((m) => m.text)
    if (list.length) return list
    // Unknown layout: fall back to the main area's text so the handoff still works.
    const main = textOf(document.querySelector('main'))
    return main ? [{ role: 'assistant', text: main.slice(-20000) }] : []
  }

  const lastAssistantText = () => {
    const replies = readMessages().filter((m) => m.role === 'assistant')
    return replies.length ? replies[replies.length - 1].text : ''
  }
  const isStreaming = () => provider.streaming.some((s) => { try { return Boolean(document.querySelector(s)) } catch { return false } })

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  async function waitForComposer (timeout = 20000) {
    const started = Date.now()
    while (Date.now() - started < timeout) {
      const el = firstMatch(provider.composer)
      if (el) return el
      await wait(300)
    }
    return null
  }

  const composerText = (el) => (el.isContentEditable ? textOf(el) : (el.value || '').trim())

  // Rich editors (ProseMirror, Quill, Lexical) keep line breaks from a paste, so try a
  // simulated paste first, then the insertText command, then plain assignment.
  async function fillComposer (el, text) {
    el.focus()
    const probe = text.slice(0, 40).replace(/\s+/g, ' ')
    const landed = () => composerText(el).replace(/\s+/g, ' ').includes(probe)
    if (el.isContentEditable) {
      const selection = window.getSelection()
      const range = document.createRange()
      range.selectNodeContents(el)
      selection.removeAllRanges()
      selection.addRange(range)
      const data = new DataTransfer()
      data.setData('text/plain', text)
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
      await wait(80)
      if (landed()) return true
      document.execCommand('insertText', false, text)
      await wait(80)
      if (landed()) return true
      el.innerText = text
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }))
      await wait(80)
      return landed()
    }
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set
    if (setter) setter.call(el, text); else el.value = text
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return landed()
  }

  async function copyText (text) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      return false
    }
  }

  // A chat's URL identifies it; blank "new chat" pages don't.
  const chatKey = () => {
    const path = location.pathname.replace(/\/+$/, '') || '/'
    return ['/', '/new', '/app'].includes(path) ? '' : `${location.host}${path}`
  }

  // ---------- UI scaffolding ----------

  const host = document.createElement('solvane-root')
  host.style.cssText = 'all: initial; position: fixed; z-index: 2147483646; right: 20px; bottom: 112px;'
  const shadow = host.attachShadow({ mode: 'closed' })
  shadow.innerHTML = `<style>${STYLES()}</style>`
  document.documentElement.appendChild(host)

  function h (tag, props = {}, ...children) {
    const el = document.createElement(tag)
    Object.entries(props).forEach(([key, value]) => {
      if (value === undefined || value === null || value === false) return
      if (key === 'class') el.className = value
      else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value)
      else if (key === 'text') el.textContent = value
      else if (key in el && typeof value !== 'string') el[key] = value
      else el.setAttribute(key, value === true ? '' : value)
    })
    children.flat().forEach((child) => { if (child !== null && child !== undefined && child !== false) el.append(child.nodeType ? child : String(child)) })
    return el
  }

  const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h12M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  const icon = (svg) => { const span = h('span', { class: 'icon' }); span.innerHTML = svg; return span }

  const launcher = h('button', { class: 'launcher', 'aria-label': 'Open Solvane: continue in another AI (Alt+Shift+S)', title: 'Continue in another AI (Alt+Shift+S)', onclick: () => toggle() }, icon(ARROW))
  const panel = h('section', { class: 'panel', role: 'dialog', 'aria-label': 'Solvane', hidden: true })
  const toastArea = h('div', { class: 'toasts', 'aria-live': 'polite' })
  shadow.append(panel, launcher, toastArea)

  function toast (message, action) {
    const item = h('div', { class: 'toast' }, h('span', { text: message }))
    if (action) item.append(h('button', { class: 'link', text: action.label, onclick: async () => { await action.run(); item.remove() } }))
    item.append(h('button', { class: 'close', 'aria-label': 'Dismiss', text: '×', onclick: () => item.remove() }))
    toastArea.append(item)
    setTimeout(() => item.remove(), action ? 20000 : 6000)
  }

  // ---------- State ----------

  const state = {
    open: false,
    view: 'main', // main | waiting | review
    projects: [],
    settings: { ...C.DEFAULT_SETTINGS },
    links: {},
    projectId: NEW_PROJECT,
    target: others[0].id,
    note: '',
    messages: [],
    draft: null,
    error: '',
    busy: false,
    previewOpen: false,
    received: null, // the handoff placed in this tab, so its chat joins the same project
    pollTimer: null
  }

  const currentProject = () => state.projects.find((p) => p.id === state.projectId) || null

  async function refresh () {
    const data = await S.load()
    state.projects = data.projects
    state.settings = data.settings
    state.links = data.links
    host.style.display = state.settings.showButton || state.open ? '' : 'none'
  }

  async function open () {
    await refresh()
    state.open = true
    state.view = 'main'
    state.error = ''
    state.messages = readMessages()
    const linked = state.links[chatKey()] || (await joinReceivedProject())
    state.projectId = state.projects.some((p) => p.id === linked) ? linked : NEW_PROJECT
    const last = state.settings.lastTarget
    state.target = others.some((p) => p.id === last) ? last : others[0].id
    host.style.display = ''
    panel.hidden = false
    launcher.setAttribute('aria-expanded', 'true')
    render()
    panel.querySelector('select, button.primary')?.focus()
  }

  function close () {
    stopPolling()
    state.open = false
    panel.hidden = true
    launcher.setAttribute('aria-expanded', 'false')
    if (!state.settings.showButton) host.style.display = 'none'
  }

  const toggle = () => (state.open ? close() : open())

  // A chat started from a handoff belongs to the project that was carried. Its address
  // only exists once the message is sent, so this is settled when the panel opens.
  async function joinReceivedProject () {
    if (!state.received || !chatKey()) return ''
    // Letters and digits only: sites restyle bullets and line breaks.
    const bare = (text) => text.replace(/[^\p{L}\p{N}]/gu, '')
    const opening = bare(state.received.text).slice(0, 400)
    if (!state.messages.some((m) => m.role === 'user' && bare(m.text).includes(opening))) return ''
    await S.linkChat(chatKey(), state.received.projectId)
    return state.received.projectId
  }

  // Creates the project on first use, named after the chat title.
  async function ensureProject () {
    let project = currentProject()
    if (!project) {
      project = C.createProject(C.cleanTitle(document.title, provider.name))
      state.projects = await S.upsertProject(project)
      state.projectId = project.id
    }
    await S.linkChat(chatKey(), project.id)
    return project
  }

  // ---------- Actions ----------

  const handoffText = () => C.buildHandoff({
    sourceName: provider.name,
    project: currentProject(),
    messages: state.messages,
    note: state.note,
    budget: state.settings.budget,
    includeRecent: state.settings.includeRecent
  })

  async function continueElsewhere () {
    const target = P.byId(state.target)
    const text = handoffText()
    if (!text) return showError('There’s nothing to carry yet. Chat first, or add a note.')
    state.busy = true
    render()
    const saved = await ensureProject()
    await S.upsertProject({ ...saved, updatedAt: Date.now() })
    await S.saveSettings({ lastTarget: target.id })
    await S.setPending({ target: target.id, text, source: provider.name, projectId: saved.id })
    const copied = await copyText(text)
    const response = await chrome.runtime.sendMessage({ type: 'solvane:open', target: target.id }).catch(() => null)
    state.busy = false
    state.note = ''
    close()
    if (response && response.ok) {
      toast(`Opened ${target.name}. Solvane will place your project in the message box${copied ? ' (it’s on your clipboard too)' : ''}.`)
    } else {
      toast(copied ? `Couldn’t open ${target.name}. Your project is on the clipboard: paste it there.` : `Couldn’t open ${target.name}.`)
    }
  }

  async function copyInstead () {
    const text = handoffText()
    if (!text) return showError('There’s nothing to copy yet. Chat first, or add a note.')
    await ensureProject()
    toast((await copyText(text)) ? 'Copied. Paste it into any AI chat.' : 'Your browser blocked the clipboard. Try Continue instead.')
  }

  async function askForSummary () {
    const composer = firstMatch(provider.composer)
    if (!composer) return showError(`Couldn’t find ${provider.name}’s message box. Paste the reply instead.`, true)
    if (composerText(composer)) return showError('Your message box has a draft. Send or clear it first, then try again.')
    const before = lastAssistantText()
    const ok = await fillComposer(composer, C.buildSummaryRequest())
    if (!ok) {
      await copyText(C.buildSummaryRequest())
      return showError(`Couldn’t type into ${provider.name}. The request is on your clipboard: paste it, send it, then paste the reply here.`, true)
    }
    state.view = 'waiting'
    state.error = ''
    startPolling(before)
    render()
  }

  function startPolling (before) {
    stopPolling()
    const started = Date.now()
    let lastSeen = ''
    state.pollTimer = setInterval(() => {
      if (Date.now() - started > SUMMARY_TIMEOUT) {
        stopPolling()
        return showError('No summary yet. If the reply arrived, paste it below.', true)
      }
      const text = lastAssistantText()
      if (!text || text === before || isStreaming()) { lastSeen = text; return }
      const summary = C.parseSummary(text)
      // Wait for one stable reading so a half-rendered reply isn't saved.
      if (summary && text === lastSeen) {
        stopPolling()
        state.draft = summary
        state.view = 'review'
        render()
      }
      lastSeen = text
    }, 1000)
  }

  function stopPolling () {
    if (state.pollTimer) clearInterval(state.pollTimer)
    state.pollTimer = null
  }

  function usePastedReply (text) {
    const summary = C.parseSummary(text)
    if (!summary) return showError('That doesn’t look like a Solvane summary. Paste the whole reply, including [SOLVANE].', true)
    stopPolling()
    state.draft = summary
    state.view = 'review'
    state.error = ''
    render()
  }

  async function saveDraft (form) {
    const read = (name) => form.querySelector(`[name="${name}"]`).value
    const summary = C.normalizeSummary({
      ...state.draft,
      goal: read('goal'), status: read('status'), next: read('next'),
      decisions: read('decisions'), constraints: read('constraints'), tried: read('tried'), questions: read('questions')
    })
    if (!C.hasContent(summary)) return showError('Add at least a goal, where you are, or a next step.')
    const project = await ensureProject()
    const updated = C.applySummary(project, summary)
    state.projects = await S.upsertProject(updated)
    state.projectId = updated.id
    state.draft = null
    state.view = 'main'
    state.error = ''
    render()
    toast('Summary saved.')
  }

  function editSummary () {
    const project = currentProject()
    state.draft = project && project.summary ? { ...project.summary } : C.emptySummary()
    state.view = 'review'
    state.error = ''
    render()
  }

  function showError (message, offerPaste = false) {
    state.busy = false
    state.error = message
    if (offerPaste && state.view === 'main') state.view = 'waiting'
    render()
  }

  // ---------- Rendering ----------

  function render () {
    panel.replaceChildren(header(), state.view === 'review' ? reviewView() : state.view === 'waiting' ? waitingView() : mainView())
  }

  function header () {
    const title = state.view === 'review' ? 'Project summary' : state.view === 'waiting' ? `Summarising in ${provider.name}` : 'Continue in another AI'
    return h('header', {},
      h('span', { class: 'mark' }, icon(ARROW)),
      h('h2', { text: title }),
      h('button', { class: 'close', 'aria-label': 'Close Solvane', text: '×', onclick: close })
    )
  }

  const errorBox = () => (state.error ? h('p', { class: 'error', role: 'alert', text: state.error }) : null)

  function projectPicker () {
    const titleName = C.cleanTitle(document.title, provider.name)
    const select = h('select', {
      id: 'sv-project',
      onchange: (e) => { state.projectId = e.target.value; state.error = ''; render() }
    },
    h('option', { value: NEW_PROJECT, text: titleName ? `New: ${titleName}` : 'New project' }),
    ...state.projects.map((p) => h('option', { value: p.id, text: p.name })))
    select.value = state.projectId
    return h('label', { class: 'field' }, h('span', { text: 'Project' }), select)
  }

  function mainView () {
    const project = currentProject()
    const summary = project && C.hasContent(project.summary) ? project.summary : null
    const count = state.messages.filter((m) => !m.text.includes(C.MARK_START)).length
    const body = h('div', { class: 'body' }, projectPicker())

    if (summary) {
      const row = (label, value) => (value ? h('div', { class: 'row' }, h('dt', { text: label }), h('dd', { text: value })) : null)
      const details = C.LIST_FIELDS.reduce((n, f) => n + summary[f].length, 0)
      body.append(h('div', { class: 'card' },
        h('dl', {}, row('Goal', summary.goal), row('Where we are', summary.status), row('Next step', summary.next)),
        h('div', { class: 'card-foot' },
          h('span', { class: 'muted', text: `Saved ${C.timeAgo(C.summarySavedAt(project))}${details ? ` · ${details} more details` : ''}` }),
          h('span', {},
            h('button', { class: 'link', text: 'Edit', onclick: editSummary }),
            h('button', { class: 'link', text: 'Refresh', onclick: askForSummary })))
      ))
      body.append(h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: state.settings.includeRecent, onchange: async (e) => { state.settings = await S.saveSettings({ includeRecent: e.target.checked }); updatePreview() } }),
        h('span', { text: `Include the latest messages (${Math.min(count, 6)})` })))
    } else {
      body.append(h('div', { class: 'card empty' },
        h('p', { text: count ? `Solvane will carry the last part of this chat (${count} ${count === 1 ? 'message' : 'messages'} read) and ask the next AI to catch up.` : 'No messages found on this page yet. You can still add a note.' }),
        h('button', { class: 'secondary', onclick: askForSummary, text: `Ask ${provider.name} for a summary first` }),
        h('p', { class: 'hint', text: 'Best for long projects. You press Send; Solvane reads the reply.' })
      ))
    }

    const note = h('textarea', { rows: 2, placeholder: 'Add a note for the next AI (optional)', 'aria-label': 'Note for the next AI', oninput: (e) => { state.note = e.target.value; updatePreview() } })
    note.value = state.note
    body.append(note, preview())
    if (state.error) body.append(errorBox())

    const targetSelect = h('select', { 'aria-label': 'Choose the next AI', onchange: (e) => { state.target = e.target.value; render() } },
      ...others.map((p) => h('option', { value: p.id, text: p.name })))
    targetSelect.value = state.target
    const targetName = P.byId(state.target).name
    body.append(h('div', { class: 'actions' },
      h('button', { class: 'primary', disabled: state.busy, onclick: continueElsewhere, text: state.busy ? 'Opening…' : `Continue in ${targetName}` }),
      targetSelect))
    body.append(h('button', { class: 'link center', text: 'Copy instead', onclick: copyInstead }))
    body.append(h('p', { class: 'fine', text: 'Reads this chat only when you open this panel. Common secrets are removed. Nothing is sent anywhere until you press Send.' }))
    return body
  }

  // Shows the exact text before anything is carried, so it can be checked first.
  function preview () {
    const box = h('details', { class: 'preview', open: state.previewOpen, ontoggle: (e) => { state.previewOpen = e.target.open; updatePreview() } },
      h('summary', { text: 'Preview what will be carried' }),
      h('p', { class: 'hint' }),
      h('pre', { tabindex: '0', 'aria-label': 'Text for the next AI' }))
    fillPreview(box)
    return box
  }

  function fillPreview (box) {
    if (!box || !state.previewOpen) return
    const text = handoffText()
    const removed = C.countRedactions(text)
    box.querySelector('.hint').textContent = !text
      ? 'Nothing yet. Chat first, or add a note.'
      : `${text.length.toLocaleString()} characters${removed ? ` · ${removed} ${removed === 1 ? 'secret' : 'secrets'} removed` : ' · no secrets found'}`
    const pre = box.querySelector('pre')
    pre.hidden = !text
    pre.textContent = text
  }

  const updatePreview = () => fillPreview(panel.querySelector('.preview'))

  function waitingView () {
    const pasted = h('textarea', { rows: 4, placeholder: 'Paste the AI’s reply here', 'aria-label': 'Pasted reply' })
    return h('div', { class: 'body' },
      state.pollTimer ? h('div', { class: 'waiting' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), h('p', { text: `Press Send in ${provider.name}. Solvane will pick up the summary when the reply finishes.` })) : null,
      errorBox(),
      h('details', { open: !state.pollTimer },
        h('summary', { text: 'Paste the reply instead' }),
        pasted,
        h('button', { class: 'secondary', text: 'Use this reply', onclick: () => usePastedReply(pasted.value) })),
      h('button', { class: 'link center', text: 'Back', onclick: () => { stopPolling(); state.view = 'main'; state.error = ''; render() } })
    )
  }

  function reviewView () {
    const d = state.draft || C.emptySummary()
    const area = (name, label, value, rows = 2) => {
      const t = h('textarea', { name, rows })
      t.value = Array.isArray(value) ? value.join('\n') : value
      return h('label', { class: 'field' }, h('span', { text: label }), t)
    }
    const form = h('form', { class: 'body', onsubmit: (e) => { e.preventDefault(); saveDraft(form) } },
      h('p', { class: 'hint', text: 'Check it, fix anything that’s off, then save.' }),
      area('goal', 'Goal', d.goal),
      area('status', 'Where we are', d.status),
      area('next', 'Next step', d.next),
      h('details', { open: C.LIST_FIELDS.some((f) => d[f].length) },
        h('summary', { text: 'More details' }),
        h('p', { class: 'hint', text: 'One item per line.' }),
        area('decisions', 'Decisions', d.decisions, 3),
        area('constraints', 'Constraints', d.constraints, 2),
        area('tried', 'Already tried', d.tried, 2),
        area('questions', 'Open questions', d.questions, 2)),
      errorBox(),
      h('div', { class: 'actions' },
        h('button', { class: 'primary', type: 'submit', text: 'Save summary' }),
        h('button', { class: 'secondary', type: 'button', text: 'Cancel', onclick: () => { state.view = 'main'; state.draft = null; state.error = ''; render() } }))
    )
    return form
  }

  // ---------- Wiring ----------

  shadow.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.open) { e.stopPropagation(); close(); launcher.focus() } })
  chrome.runtime.onMessage.addListener((message) => { if (message && message.type === 'solvane:toggle') toggle() })
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && (changes.settings || changes.projects)) refresh().then(() => { if (state.open && state.view === 'main') render() })
  })

  // If another tab sent a project here, place it in the message box.
  async function receiveHandoff () {
    const pending = await S.getPending(provider.id)
    if (!pending) return
    const composer = await waitForComposer()
    if (composer && !composerText(composer) && (await fillComposer(composer, pending.text))) {
      await S.clearPending()
      state.received = pending
      toast(`Inserted from ${pending.source}. Review it, then press Send.`)
      return
    }
    toast(`Your project from ${pending.source} is ready.`, { label: 'Copy it', run: () => copyText(pending.text).then(async (ok) => { if (ok) await S.clearPending(); toast(ok ? 'Copied. Paste it into the message box.' : 'Your browser blocked the clipboard.') }) })
  }

  refresh().then(receiveHandoff)

  function STYLES () {
    return `
:host { --bg:#fff; --fg:#1d1d1b; --muted:#6b6a64; --line:rgba(0,0,0,.12); --soft:#f5f4ef; --accent:#2f6f5e; --accent-fg:#fff; --danger:#a3361f; --danger-bg:#fbeae5;
}
@media (prefers-color-scheme: dark) { :host { --bg:#22221f; --fg:#ecebe6; --muted:#a4a39c; --line:rgba(255,255,255,.14); --soft:#2c2c28; --accent:#86c9b4; --accent-fg:#10231d; --danger:#f2a28f; --danger-bg:#3a221c; } }
.launcher, .panel, .toasts { font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--fg); text-align: left; }
* { box-sizing: border-box; }
.panel *, .toasts * { font: inherit; }
[hidden] { display: none !important; }
.icon, .icon svg { display: inline-flex; width: 18px; height: 18px; }
.launcher { width: 44px; height: 44px; border-radius: 50%; border: 0; background: var(--accent); color: var(--accent-fg); display: grid; place-items: center; cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.18); margin-left: auto; }
.launcher:hover { filter: brightness(1.08); }
.launcher:focus-visible, button:focus-visible, select:focus-visible, textarea:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.panel { position: absolute; right: 0; bottom: 56px; width: 340px; max-height: min(620px, calc(100vh - 180px)); overflow: auto; background: var(--bg); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 12px 32px rgba(0,0,0,.18); }
header { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--line); position: sticky; top: 0; background: var(--bg); }
header h2 { margin: 0; font-size: 14px; font-weight: 600; flex: 1; }
.mark { width: 26px; height: 26px; border-radius: 8px; background: var(--accent); color: var(--accent-fg); display: grid; place-items: center; }
.mark .icon, .mark svg { width: 15px; height: 15px; }
.close { border: 0; background: transparent; color: var(--muted); font-size: 20px; line-height: 1; width: 28px; height: 28px; border-radius: 6px; cursor: pointer; }
.close:hover { background: var(--soft); color: var(--fg); }
.body { padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.field { display: flex; flex-direction: column; gap: 4px; }
.field > span { font-size: 12px; color: var(--muted); }
select, textarea, input[type=text] { width: 100%; border: 1px solid var(--line); background: var(--bg); color: var(--fg); border-radius: 8px; padding: 8px 10px; }
textarea { resize: vertical; min-height: 40px; }
.card { background: var(--soft); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.card p { margin: 0; }
dl { margin: 0; display: flex; flex-direction: column; gap: 6px; }
dt { font-size: 12px; color: var(--muted); }
dd { margin: 0; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.card-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.muted, .hint, .fine { color: var(--muted); }
.hint { font-size: 12px; margin: 0; }
.fine { font-size: 11px; margin: 0; text-align: center; }
.check { display: flex; gap: 8px; align-items: center; font-size: 13px; }
.actions { display: flex; gap: 8px; }
.actions .primary { flex: 1; }
.actions select { width: auto; flex: 0 0 auto; }
button.primary { border: 0; background: var(--accent); color: var(--accent-fg); border-radius: 8px; padding: 9px 14px; font-weight: 600; cursor: pointer; }
button.primary:disabled { opacity: .6; cursor: progress; }
button.secondary { border: 1px solid var(--line); background: var(--bg); color: var(--fg); border-radius: 8px; padding: 8px 12px; cursor: pointer; }
button.secondary:hover { background: var(--soft); }
button.link { border: 0; background: none; color: var(--accent); padding: 2px 4px; cursor: pointer; font-size: 13px; }
button.link:hover { text-decoration: underline; }
.center { align-self: center; }
.error { margin: 0; padding: 8px 10px; border-radius: 8px; background: var(--danger-bg); color: var(--danger); font-size: 13px; }
details { display: flex; flex-direction: column; gap: 8px; }
details > * + * { margin-top: 8px; }
summary { cursor: pointer; font-size: 13px; color: var(--accent); }
.preview pre { margin: 0; max-height: 180px; overflow: auto; padding: 10px; border-radius: 8px; background: var(--soft); font: 12px/1.45 ui-monospace, Menlo, Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
.waiting { display: flex; gap: 10px; align-items: flex-start; }
.waiting p { margin: 0; }
.spinner { flex: 0 0 auto; width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--accent); animation: spin 0.9s linear infinite; margin-top: 2px; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 3s; } }
.toasts { position: absolute; right: 56px; bottom: 0; display: flex; flex-direction: column-reverse; gap: 8px; width: 300px; pointer-events: none; }
.toast { pointer-events: auto; display: flex; align-items: center; gap: 8px; background: var(--fg); color: var(--bg); border-radius: 10px; padding: 10px 12px; font-size: 13px; box-shadow: 0 6px 18px rgba(0,0,0,.2); }
.toast span { flex: 1; }
.toast .link { color: var(--bg); text-decoration: underline; }
.toast .close { color: var(--bg); opacity: .7; }
.toast .close:hover { background: transparent; opacity: 1; }
`
  }
})()
