const test = require('node:test')
const assert = require('node:assert/strict')
const core = require('../extension/core.js')
const providers = require('../extension/providers.js')

const FILLED = `Sure! Here's the summary:

\`\`\`
[SOLVANE]
Project: Store sync app
Goal: Launch the Shopify sync app by Friday
Status: Login works; token refresh bug fixed
Next step: Build the settings page
Decisions:
- Use Postgres, not Mongo
- Deploy on Vercel
Constraints:
- No paid APIs
Already tried:
- Polling every minute (hit rate limits)
Open questions:
-
[/SOLVANE]
\`\`\``

test('parses a filled block inside a code block', () => {
  const s = core.parseSummary(FILLED)
  assert.equal(s.project, 'Store sync app')
  assert.equal(s.goal, 'Launch the Shopify sync app by Friday')
  assert.equal(s.next, 'Build the settings page')
  assert.deepEqual(s.decisions, ['Use Postgres, not Mongo', 'Deploy on Vercel'])
  assert.deepEqual(s.tried, ['Polling every minute (hit rate limits)'])
  assert.deepEqual(s.questions, [])
})

test('parses rendered markdown where bullets became plain lines and keys are bold', () => {
  const rendered = `[SOLVANE]
**Goal:** Ship v1
**Status:** Half done
**Next step:** Write tests
**Decisions:**
Keep it local-first
No accounts
[/SOLVANE]`
  const s = core.parseSummary(rendered)
  assert.equal(s.goal, 'Ship v1')
  assert.deepEqual(s.decisions, ['Keep it local-first', 'No accounts'])
})

test('ignores the empty request template so the prompt itself is never picked up', () => {
  assert.equal(core.parseSummary(core.buildSummaryRequest()), null)
})

test('uses the last block when the reply quotes the template first', () => {
  const text = `${core.buildSummaryRequest()}\n\nAnswer:\n${FILLED}`
  assert.equal(core.parseSummary(text).goal, 'Launch the Shopify sync app by Friday')
})

test('accepts alternate labels and multi-line values without markers', () => {
  const s = core.parseSummary('Objective: Learn Rust\nWhere we are: Finished chapter 4,\nstarted traits\nNext: Do exercises')
  assert.equal(s.goal, 'Learn Rust')
  assert.equal(s.status, 'Finished chapter 4, started traits')
  assert.equal(s.next, 'Do exercises')
})

test('returns null for ordinary chat text', () => {
  assert.equal(core.parseSummary('Here is how to fix your CSS: use flexbox.'), null)
  assert.equal(core.parseSummary(''), null)
})

test('redacts common secrets but keeps normal text', () => {
  const input = [
    'my key is sk-proj-abcdefghijklmnopqrstuvwx',
    'OPENAI_API_KEY="sk-live-123"',
    'export DB_PASSWORD=hunter2',
    'postgres://admin:s3cret@db.example.com/app',
    'Authorization: Bearer abcdefghijklmnopqrstu',
    'The token bucket algorithm is neat.'
  ].join('\n')
  const { text, count } = core.redact(input)
  assert.ok(!text.includes('abcdefghijklmnopqrstuvwx'))
  assert.ok(!text.includes('sk-live-123'))
  assert.ok(!text.includes('hunter2'))
  assert.ok(!text.includes('s3cret'))
  assert.ok(text.includes('OPENAI_API_KEY="[REDACTED]"'))
  assert.ok(text.includes('postgres://admin:[REDACTED]@db.example.com/app'))
  assert.ok(text.includes('The token bucket algorithm is neat.'))
  assert.ok(count >= 5)
})

test('redacts passwords and keys wherever they are written', () => {
  const secrets = [
    ['password: hunter2', 'hunter2'],
    ['PASSWORD=hunter2', 'hunter2'],
    ['- DB_PASSWORD=hunter2', 'hunter2'],
    ['run it with DB_PASSWORD=pa$$word and check', 'pa$$word'],
    ['PGPASSWORD="two words" psql', 'two words'],
    ['"db_password": "hunter2",', 'hunter2'],
    ['apiKey: "abc12345"', 'abc12345'],
    ['OPENAIKEY=abc', 'abc'],
    ['const API_KEY = "abcdef"', 'abcdef'],
    ['x-api-key: 0a1b2c3d', '0a1b2c3d'],
    ['https://example.com/hook?token=a1b2c3', 'a1b2c3'],
    ['the wifi password is hunter2024', 'hunter2024']
  ]
  secrets.forEach(([line, secret]) => {
    const { text, count } = core.redact(line)
    assert.ok(!text.includes(secret), line)
    assert.ok(text.includes('[REDACTED]'), line)
    assert.equal(count, 1, line)
  })
})

test('leaves ordinary words and code alone', () => {
  const lines = [
    'Hotkey: Alt+Shift+S',
    'Turkey: five day trip',
    'monkey = 3',
    'Tokens: use short-lived ones',
    'Token: refresh bug fixed',
    'max_tokens: 4096',
    'primary_key: id',
    'const key = await getKey()',
    'authToken=getToken()',
    'const userToken = await getToken()',
    'apiKey: process.env.API_KEY',
    'DB_PASSWORD=${DB_PASSWORD}',
    'The password is hashed before it is stored.'
  ]
  lines.forEach((line) => assert.equal(core.redact(line).text, line))
})

test('redacting twice changes nothing', () => {
  const once = core.redact('DB_PASSWORD="x1"\npostgres://a:b@c\npassword: hunter2\nrun API_KEY=9 now').text
  assert.deepEqual(core.redact(once), { text: once, count: 0 })
  assert.equal(core.countRedactions(once), 4)
})

test('a handoff hides a secret on the first line of a message', () => {
  const text = core.buildHandoff({ messages: [{ role: 'user', text: 'DB_PASSWORD=hunter2 again' }] })
  assert.ok(!text.includes('hunter2'))
})

test('trimming cannot cut a key in half and let the rest through', () => {
  const key = 'sk-proj-abcdefghijklmnopqrstuvwxyz0123456789'
  for (let budget = 5; budget < 60; budget += 1) {
    const text = core.buildHandoff({ messages: [{ role: 'user', text: `here it is ${key}` }], budget })
    assert.ok(!text.includes('56789'), `budget ${budget}`)
  }
})

test('trims a transcript to the newest messages within budget', () => {
  const messages = [
    { role: 'user', text: 'a'.repeat(50) },
    { role: 'assistant', text: 'b'.repeat(50) },
    { role: 'user', text: 'c'.repeat(50) }
  ]
  const t = core.trimTranscript(messages, 120)
  assert.equal(t.messages.length, 2)
  assert.equal(t.omitted, 1)
  assert.equal(t.messages[1].text, 'c'.repeat(50))
})

test('keeps the end of a single message that is longer than the budget', () => {
  const t = core.trimTranscript([{ role: 'assistant', text: `start${'x'.repeat(100)}END` }], 20)
  assert.equal(t.messages.length, 1)
  assert.ok(t.messages[0].text.endsWith('END'))
  assert.ok(t.messages[0].text.length <= 20)
})

test('builds a conversation handoff when there is no saved summary', () => {
  const text = core.buildHandoff({
    sourceName: 'Claude',
    messages: [{ role: 'user', text: 'Fix my login' }, { role: 'assistant', text: 'Try refreshing the token. key sk-abcdefghijklmnopqrstuv' }],
    note: 'Focus on mobile'
  })
  assert.match(text, /continuing a conversation from Claude/)
  assert.match(text, /Me: Fix my login/)
  assert.match(text, /Claude: Try refreshing the token/)
  assert.match(text, /My note: Focus on mobile/)
  assert.ok(!text.includes('sk-abcdefghijklmnopqrstuv'))
})

test('builds a summary handoff with recent messages', () => {
  let project = core.createProject('Store app', 1)
  project = core.applySummary(project, core.parseSummary(FILLED), 2)
  const text = core.buildHandoff({ sourceName: 'Claude', project, messages: [{ role: 'user', text: 'latest question' }] })
  assert.match(text, /continuing a project from Claude/)
  assert.match(text, /Next step: Build the settings page/)
  assert.match(text, /Already tried \(don't suggest these again\):\n- Polling/)
  assert.match(text, /latest question/)
})

test('returns an empty handoff when there is nothing to carry', () => {
  assert.equal(core.buildHandoff({ sourceName: 'Claude' }), '')
})

test('keeps history when a summary is replaced, and can restore it', () => {
  let p = core.createProject('', 1)
  assert.equal(p.name, core.DEFAULT_NAME)
  p = core.applySummary(p, { goal: 'v1 goal', project: 'Named by AI' }, 2)
  assert.equal(p.name, 'Named by AI')
  p = core.applySummary(p, { goal: 'v2 goal' }, 3)
  assert.equal(p.history.length, 1)
  assert.equal(p.history[0].summary.goal, 'v1 goal')
  p = core.restoreVersion(p, 0, 4)
  assert.equal(p.summary.goal, 'v1 goal')
  assert.equal(p.history[0].summary.goal, 'v2 goal')
})

test('remembers when a summary was saved, whatever happens to the project later', () => {
  let p = core.applySummary(core.createProject('A', 1), { goal: 'first' }, 1000)
  p = core.renameProject(p, 'B', 5000)
  assert.equal(core.summarySavedAt(p), 1000)
  const [copy] = core.importData(JSON.parse(JSON.stringify(core.exportData([p], {}))), []).projects
  assert.equal(core.summarySavedAt(copy), 1000)
  p = core.applySummary(p, { goal: 'second' }, 6000)
  assert.equal(p.history[0].savedAt, 1000)
  assert.equal(core.summarySavedAt({ updatedAt: 7 }), 7)
})

test('imports a backup, newer copies win, and rejects other files', () => {
  const a = { ...core.createProject('A', 1), id: 'p_a', updatedAt: 5 }
  const backup = core.exportData([{ ...a, name: 'A newer', updatedAt: 9 }, { id: 'p_b', name: 'B', updatedAt: 3 }], {})
  const result = core.importData(JSON.parse(JSON.stringify(backup)), [a])
  assert.equal(result.added, 1)
  assert.equal(result.updated, 1)
  assert.equal(result.projects.find((p) => p.id === 'p_a').name, 'A newer')
  assert.throws(() => core.importData({ hello: 1 }, []), /isn't a Solvane backup/)
})

test('cleans chat titles into project names', () => {
  assert.equal(core.cleanTitle('Fix login bug - Claude', 'Claude'), 'Fix login bug')
  assert.equal(core.cleanTitle('ChatGPT', 'ChatGPT'), '')
  assert.equal(core.cleanTitle('New chat', 'Claude'), '')
})

test('finds providers by host and id', () => {
  assert.equal(providers.byHost('claude.ai').name, 'Claude')
  assert.equal(providers.byHost('chat.openai.com').id, 'chatgpt')
  assert.equal(providers.byId('gemini').url, 'https://gemini.google.com/app')
  assert.equal(providers.byHost('example.com'), null)
})

test('manifest content scripts cover every provider host', () => {
  const manifest = require('../extension/manifest.json')
  const matches = manifest.content_scripts.flatMap((c) => c.matches).join(' ')
  providers.PROVIDERS.forEach((p) => p.hosts.forEach((h) => assert.ok(matches.includes(`https://${h}/`), `missing ${h}`)))
})

test('handoff leaves out the summary request and reply', () => {
  const messages = [
    { role: 'user', text: 'Build a login page' },
    { role: 'assistant', text: 'Done, here it is.' },
    { role: 'user', text: core.buildSummaryRequest() },
    { role: 'assistant', text: '[SOLVANE]\nGoal: Login page\n[/SOLVANE]' }
  ]
  const text = core.buildHandoff({ sourceName: 'Claude', messages })
  assert.ok(text.includes('Build a login page'))
  assert.ok(!text.includes('[SOLVANE]'))
})
