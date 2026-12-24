const test = require('node:test')
const assert = require('node:assert/strict')
const core = require('../extension/core.js')

// chrome.storage.local, in memory.
let data = {}
globalThis.chrome = {
  storage: {
    local: {
      get: async (keys) => Object.fromEntries([].concat(keys).filter((k) => k in data).map((k) => [k, structuredClone(data[k])])),
      set: async (items) => { Object.assign(data, structuredClone(items)) },
      remove: async (keys) => { [].concat(keys).forEach((k) => delete data[k]) }
    }
  }
}
require('../extension/store.js')
const store = globalThis.SolvaneStore

test.beforeEach(() => { data = {} })

test('a first run has no projects and the default settings', async () => {
  assert.deepEqual(await store.load(), { projects: [], settings: core.DEFAULT_SETTINGS, links: {} })
})

test('projects are updated in place and the latest comes first', async () => {
  const a = { ...core.createProject('A', 1), id: 'a' }
  const b = { ...core.createProject('B', 2), id: 'b' }
  await store.upsertProject(a)
  await store.upsertProject(b)
  await store.upsertProject({ ...a, name: 'A2', updatedAt: 3 })
  const { projects } = await store.load()
  assert.deepEqual(projects.map((p) => p.name), ['A2', 'B'])
})

test('deleting a project forgets its chats too', async () => {
  await store.upsertProject({ ...core.createProject('A'), id: 'a' })
  await store.linkChat('claude.ai/chat/1', 'a')
  await store.linkChat('claude.ai/chat/2', 'b')
  await store.deleteProject('a')
  const { projects, links } = await store.load()
  assert.deepEqual(projects, [])
  assert.deepEqual(links, { 'claude.ai/chat/2': 'b' })
})

test('keeps only the most recent chat links', async () => {
  for (let i = 0; i < 305; i += 1) await store.linkChat(`chat/${i}`, 'a')
  await store.linkChat('', 'a')
  const keys = Object.keys((await store.load()).links)
  assert.equal(keys.length, 300)
  assert.equal(keys[0], 'chat/5')
})

test('saving one setting leaves the others alone', async () => {
  await store.saveSettings({ budget: 6000 })
  await store.saveSettings({ showButton: false })
  const { settings } = await store.load()
  assert.equal(settings.budget, 6000)
  assert.equal(settings.showButton, false)
  assert.equal(settings.includeRecent, true)
})

test('a handoff waits for the right site and survives a reload until it is placed', async () => {
  await store.setPending({ target: 'gemini', text: 'hello', source: 'Claude' })
  assert.equal(await store.getPending('chatgpt'), null)
  assert.equal((await store.getPending('gemini')).text, 'hello')
  assert.equal((await store.getPending('gemini')).text, 'hello')
  await store.clearPending()
  assert.equal(await store.getPending('gemini'), null)
})

test('a handoff older than ten minutes is removed by the next visit to any AI site', async () => {
  await store.setPending({ target: 'gemini', text: 'hello' })
  data.pending.createdAt -= 11 * 60 * 1000
  assert.equal(await store.getPending('claude'), null)
  assert.equal('pending' in data, false)
})
