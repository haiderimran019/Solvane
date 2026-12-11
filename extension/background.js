// Service worker: opens the next AI in a new tab and relays the keyboard shortcut.
importScripts('providers.js')

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-panel') return
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (tab && tab.id) chrome.tabs.sendMessage(tab.id, { type: 'solvane:toggle' }).catch(() => {})
})

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== 'solvane:open') return false
  const provider = globalThis.SolvaneProviders.byId(message.target)
  if (!provider) {
    sendResponse({ ok: false })
    return false
  }
  const options = { url: provider.url }
  if (sender.tab) options.index = sender.tab.index + 1
  chrome.tabs.create(options).then(
    () => sendResponse({ ok: true }),
    () => sendResponse({ ok: false })
  )
  return true
})
