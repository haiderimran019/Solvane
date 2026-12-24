// Thin wrapper over chrome.storage.local. Everything Solvane keeps lives here,
// on this device only: projects, settings, chat-to-project links and one pending handoff.
(function (root) {
  const core = root.SolvaneCore
  const area = () => chrome.storage.local
  const PENDING_MAX_AGE = 10 * 60 * 1000
  const LINK_LIMIT = 300

  async function load () {
    const data = await area().get(['projects', 'settings', 'links'])
    return {
      projects: Array.isArray(data.projects) ? data.projects : [],
      settings: { ...core.DEFAULT_SETTINGS, ...(data.settings || {}) },
      links: data.links || {}
    }
  }

  const sortByUpdated = (list) => [...list].sort((a, b) => b.updatedAt - a.updatedAt)

  async function saveProjects (projects) {
    const sorted = sortByUpdated(projects)
    await area().set({ projects: sorted })
    return sorted
  }

  async function upsertProject (project) {
    const { projects } = await load()
    const exists = projects.some((p) => p.id === project.id)
    return saveProjects(exists ? projects.map((p) => (p.id === project.id ? project : p)) : [project, ...projects])
  }

  async function deleteProject (id) {
    const { projects, links } = await load()
    const keptLinks = Object.fromEntries(Object.entries(links).filter(([, projectId]) => projectId !== id))
    await area().set({ projects: projects.filter((p) => p.id !== id), links: keptLinks })
  }

  async function saveSettings (patch) {
    const { settings } = await load()
    const next = { ...settings, ...patch }
    await area().set({ settings: next })
    return next
  }

  // Remembers which project a chat belongs to, so reopening the chat picks it again.
  async function linkChat (chatKey, projectId) {
    if (!chatKey) return
    const { links } = await load()
    delete links[chatKey]
    links[chatKey] = projectId
    const entries = Object.entries(links)
    await area().set({ links: Object.fromEntries(entries.slice(-LINK_LIMIT)) })
  }

  async function setPending (pending) {
    await area().set({ pending: { ...pending, createdAt: Date.now() } })
  }

  // The handoff waiting for this AI site, if any. It stays until clearPending, so a
  // sign-in page or a reload on the way doesn't lose it. One that is too old is removed.
  async function getPending (providerId) {
    const { pending } = await area().get('pending')
    if (!pending) return null
    if (Date.now() - pending.createdAt > PENDING_MAX_AGE) {
      await clearPending()
      return null
    }
    return pending.target === providerId ? pending : null
  }

  const clearPending = () => area().remove('pending')

  root.SolvaneStore = { load, saveProjects, upsertProject, deleteProject, saveSettings, linkChat, setPending, getPending, clearPending }
})(typeof globalThis !== 'undefined' ? globalThis : this)
