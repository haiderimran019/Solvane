// Stand-in for the chrome.* APIs Solvane uses, backed by localStorage.
// Lets the real extension files run on a normal web page for manual testing.
(function () {
  const KEY = 'solvane-harness-storage'
  const read = () => JSON.parse(localStorage.getItem(KEY) || '{}')
  const write = (data) => localStorage.setItem(KEY, JSON.stringify(data))
  const changeListeners = []
  const messageListeners = []
  const pick = (data, keys) => {
    if (keys == null) return { ...data }
    const list = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys)
    return Object.fromEntries(list.filter((k) => k in data).map((k) => [k, data[k]]))
  }
  const notify = (changes) => changeListeners.forEach((fn) => fn(changes, 'local'))
  window.chrome = {
    storage: {
      local: {
        get: async (keys) => pick(read(), keys),
        set: async (items) => { const data = read(); const changes = {}; Object.entries(items).forEach(([k, v]) => { changes[k] = { oldValue: data[k], newValue: v }; data[k] = v }); write(data); notify(changes) },
        remove: async (keys) => { const data = read(); [].concat(keys).forEach((k) => delete data[k]); write(data) }
      },
      onChanged: { addListener: (fn) => changeListeners.push(fn) }
    },
    runtime: {
      sendMessage: async (message) => { window.__solvaneSent = (window.__solvaneSent || []).concat(message); return { ok: true } },
      onMessage: { addListener: (fn) => messageListeners.push(fn) }
    },
    tabs: { create: async (opts) => { window.__solvaneOpened = opts.url } },
    __toggle: () => messageListeners.forEach((fn) => fn({ type: 'solvane:toggle' }))
  }
})()
