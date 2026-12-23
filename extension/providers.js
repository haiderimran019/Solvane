// Where each AI site keeps its message box and messages.
// Sites change their markup now and then; when insertion or reading breaks,
// this is the only file that should need an update. Selectors are tried in order.
(function (root) {
  const PROVIDERS = [
    {
      id: 'chatgpt',
      name: 'ChatGPT',
      hosts: ['chatgpt.com', 'chat.openai.com'],
      url: 'https://chatgpt.com/',
      composer: ['#prompt-textarea', 'div[contenteditable="true"]', 'textarea'],
      user: ['[data-message-author-role="user"]'],
      assistant: ['[data-message-author-role="assistant"]'],
      streaming: ['[data-testid="stop-button"]', 'button[aria-label="Stop streaming"]']
    },
    {
      id: 'claude',
      name: 'Claude',
      hosts: ['claude.ai'],
      url: 'https://claude.ai/new',
      composer: ['div[contenteditable="true"].ProseMirror', 'div[contenteditable="true"]', 'textarea'],
      user: ['[data-testid="user-message"]'],
      assistant: ['[data-testid="assistant-message"]', '.font-claude-response', '[data-is-streaming]'],
      streaming: ['[data-is-streaming="true"]', 'button[aria-label="Stop response"]']
    },
    {
      id: 'gemini',
      name: 'Gemini',
      hosts: ['gemini.google.com'],
      url: 'https://gemini.google.com/app',
      composer: ['rich-textarea .ql-editor', '.ql-editor', 'div[contenteditable="true"]', 'textarea'],
      user: ['user-query'],
      assistant: ['model-response'],
      streaming: ['button[aria-label="Stop response"]']
    },
    {
      id: 'perplexity',
      name: 'Perplexity',
      hosts: ['www.perplexity.ai', 'perplexity.ai'],
      url: 'https://www.perplexity.ai/',
      composer: ['#ask-input', 'textarea', 'div[contenteditable="true"]'],
      user: ['[class*="group/query"]', 'h1[class*="query"]'],
      assistant: ['[id^="markdown-content"]', 'main [class*="prose"]'],
      streaming: ['button[aria-label="Stop"]', 'button[aria-label="Stop generating"]']
    }
  ]

  const byHost = (hostname) => PROVIDERS.find((p) => p.hosts.includes(hostname)) || null
  const byId = (id) => PROVIDERS.find((p) => p.id === id) || null

  const api = { PROVIDERS, byHost, byId }
  root.SolvaneProviders = api
  if (typeof module !== 'undefined' && module.exports) module.exports = api
})(typeof globalThis !== 'undefined' ? globalThis : this)
