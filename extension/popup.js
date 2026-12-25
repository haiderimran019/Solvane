// Toolbar popup: your projects, their history, settings and backups.
(() => {
  const P = globalThis.SolvaneProviders
  const C = globalThis.SolvaneCore
  const S = globalThis.SolvaneStore
  const $ = (id) => document.getElementById(id)
  const state = { projects: [], settings: { ...C.DEFAULT_SETTINGS }, openId: null, renamingId: null }

  function h (tag, props = {}, ...children) {
    const el = document.createElement(tag)
    Object.entries(props).forEach(([key, value]) => {
      if (value === undefined || value === null || value === false) return
      if (key === 'class') el.className = value
      else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value)
      else if (key === 'text') el.textContent = value
      else el.setAttribute(key, value === true ? '' : value)
    })
    children.flat().forEach((child) => { if (child !== null && child !== undefined && child !== false) el.append(child.nodeType ? child : String(child)) })
    return el
  }

  let statusTimer = null
  function status (message) {
    $('status').textContent = message
    clearTimeout(statusTimer)
    statusTimer = setTimeout(() => { $('status').textContent = '' }, 4000)
  }

  async function load () {
    await S.getPending() // removes a handoff that was never picked up
    const data = await S.load()
    state.projects = data.projects
    state.settings = data.settings
    $('show-button').checked = state.settings.showButton
    $('budget').value = String(state.settings.budget)
    render()
  }

  function render () {
    const list = $('list')
    const n = state.projects.length
    $('count').textContent = n ? `${n} ${n === 1 ? 'project' : 'projects'}` : ''
    if (!n) {
      list.replaceChildren(h('div', { class: 'empty' },
        h('p', { text: 'Open an AI chat and click the round Solvane button in the corner to carry it to another AI.' }),
        h('div', { class: 'sites' }, ...P.PROVIDERS.map((p) => h('a', { class: 'secondary', href: p.url, target: '_blank', rel: 'noreferrer', text: p.name })))))
      return
    }
    list.replaceChildren(...state.projects.map(projectItem))
  }

  function projectItem (project) {
    const summary = C.hasContent(project.summary) ? project.summary : null
    const isOpen = state.openId === project.id
    const meta = summary && summary.next ? `Next: ${summary.next}` : summary ? summary.goal || summary.status : 'Chat handoffs only, no summary yet'
    const head = h('button', {
      class: 'head',
      'aria-expanded': String(isOpen),
      onclick: () => { state.openId = isOpen ? null : project.id; state.renamingId = null; render() }
    },
    h('span', { class: 'name', text: project.name }),
    h('span', { class: 'meta', text: `${C.timeAgo(project.updatedAt)} · ${meta}` }))
    const item = h('article', { class: 'project' }, head)
    if (isOpen) item.append(detail(project, summary))
    return item
  }

  function detail (project, summary) {
    const box = h('div', { class: 'detail' })
    if (summary) {
      const row = (label, value) => (value ? [h('dt', { text: label }), h('dd', { text: value })] : [])
      box.append(h('dl', {}, ...row('Goal', summary.goal), ...row('Where we are', summary.status), ...row('Next step', summary.next)))
      const target = h('select', { 'aria-label': 'Choose an AI' }, ...P.PROVIDERS.map((p) => h('option', { value: p.id, text: p.name })))
      if (state.settings.lastTarget) target.value = state.settings.lastTarget
      box.append(h('div', { class: 'row' },
        h('button', { class: 'primary', text: 'Continue', onclick: () => continueIn(project, target.value) }),
        target,
        h('button', { class: 'secondary', text: 'Copy', onclick: () => copy(project) })))
    } else {
      box.append(h('p', { class: 'meta', text: 'To save a summary, open this project’s chat and choose “Ask for a summary” in the Solvane panel.' }))
    }

    if (project.history && project.history.length) {
      box.append(h('details', {},
        h('summary', { text: `Earlier versions (${project.history.length})` }),
        h('div', { class: 'history' }, ...project.history.map((entry, index) => h('div', {},
          h('span', { text: `${C.timeAgo(entry.savedAt)} · ${entry.summary.next || entry.summary.goal || 'summary'}` }),
          h('button', { class: 'link', text: 'Restore', onclick: () => restore(project, index) }))))))
    }

    if (state.renamingId === project.id) {
      const input = h('input', { type: 'text', value: project.name, 'aria-label': 'Project name', maxlength: '80' })
      const form = h('form', { class: 'rename', onsubmit: async (e) => { e.preventDefault(); await save(C.renameProject(project, input.value)); state.renamingId = null; render() } },
        input, h('button', { class: 'secondary', type: 'submit', text: 'Save' }))
      box.append(form)
      setTimeout(() => input.select(), 0)
    } else {
      box.append(h('div', { class: 'row' },
        h('button', { class: 'link', text: 'Rename', onclick: () => { state.renamingId = project.id; render() } }),
        h('button', { class: 'link danger', text: 'Delete', onclick: () => remove(project) })))
    }
    return box
  }

  async function save (project) {
    state.projects = await S.upsertProject(project)
  }

  async function continueIn (project, targetId) {
    const target = P.byId(targetId)
    const text = C.buildHandoff({ sourceName: 'my earlier chats', project, messages: [] })
    await S.saveSettings({ lastTarget: target.id })
    await S.setPending({ target: target.id, text, source: 'Solvane', projectId: project.id })
    try { await navigator.clipboard.writeText(text) } catch { /* the insert usually works anyway */ }
    await chrome.tabs.create({ url: target.url })
    window.close()
  }

  async function copy (project) {
    const text = C.buildHandoff({ sourceName: 'my earlier chats', project, messages: [] })
    try {
      await navigator.clipboard.writeText(text)
      status('Copied. Paste it into any AI chat.')
    } catch {
      status('Your browser blocked the clipboard.')
    }
  }

  async function restore (project, index) {
    await save(C.restoreVersion(project, index))
    status('Earlier version restored. The one it replaced is in Earlier versions.')
    render()
  }

  async function remove (project) {
    if (!window.confirm(`Delete “${project.name}”? Its summary and history are removed from this browser. This can’t be undone unless you have a backup.`)) return
    await S.deleteProject(project.id)
    state.openId = null
    await load()
    status('Project deleted.')
  }

  $('show-button').addEventListener('change', async (e) => {
    state.settings = await S.saveSettings({ showButton: e.target.checked })
    status(e.target.checked ? 'The button will show on AI sites.' : 'Button hidden. Use Alt+Shift+S to open the panel.')
  })

  $('budget').addEventListener('change', async (e) => {
    state.settings = await S.saveSettings({ budget: Number(e.target.value) })
    status('Saved.')
  })

  $('export').addEventListener('click', async () => {
    const data = await S.load()
    const blob = new Blob([JSON.stringify(C.exportData(data.projects, data.settings), null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = h('a', { href: url, download: `solvane-backup-${new Date().toISOString().slice(0, 10)}.json` })
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    status('Backup downloaded.')
  })

  $('import').addEventListener('click', () => $('import-file').click())
  $('import-file').addEventListener('change', async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      const current = await S.load()
      const result = C.importData(data, current.projects)
      await S.saveProjects(result.projects)
      await load()
      status(`Imported: ${result.added} new, ${result.updated} updated.`)
    } catch (err) {
      status(err instanceof SyntaxError ? 'That file isn’t valid JSON.' : err.message)
    }
  })

  load()
})()
