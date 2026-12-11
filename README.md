<p align="center"><img src="extension/icons/icon128.png" width="72" height="72" alt=""></p>

<h1 align="center">Solvane</h1>

<p align="center"><strong>Hit a limit? Keep going in another AI.</strong><br>
Carry your project from Claude, ChatGPT, Gemini or Perplexity to the next AI in two clicks.</p>

<p align="center">
  <a href="https://haiderimran019.github.io/Solvane/">Website</a> ·
  <a href="https://github.com/haiderimran019/Solvane/releases/latest">Download</a> ·
  <a href="PRIVACY.md">Privacy</a>
</p>

---

You're deep into a project with one AI and it hits its usage limit, or you want a second opinion from another model. Normally you'd open a new chat and explain everything again. Solvane does that part for you.

## How it works

1. **Click the Solvane button** in the corner of the AI site (or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>).
2. **Pick the next AI**: ChatGPT, Claude, Gemini or Perplexity. Add a note if you want.
3. **Press Send.** The next AI opens with your project already in its message box.

Two ways to carry a project:

- **Carry the conversation.** Solvane takes the end of your chat and asks the next AI to catch up. This works even after you've hit the limit, because the old AI doesn't need to reply.
- **Save a summary.** For long projects, Solvane asks the current AI for a short summary (goal, where you are, next step, decisions, things already tried). You check it and save it; every earlier version is kept, so you can restore one.

## Private by design

- **Reads only when you ask.** The chat is read only when you open the Solvane panel.
- **Never presses Send.** Solvane places text in the message box; sending is up to you.
- **Stays in your browser.** No account, no server, no analytics, no network requests of its own. Projects are kept in this browser's extension storage. Export a backup anytime.
- **Removes common secrets.** Things that look like API keys, tokens and passwords become `[REDACTED]` before anything is carried.

Solvane carries what's visible in your chat. It can't move hidden reasoning, get around usage limits, or make two AIs answer the same way.

## Install

Until the Chrome Web Store listing is live:

1. Download `solvane-x.y.z.zip` from the [latest release](https://github.com/haiderimran019/Solvane/releases/latest) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.

Works in Chrome, Edge, Brave, Arc and other Chromium browsers (version 116 or newer). Not available on phones, because mobile browsers and the AI apps don't run extensions.

## Supported sites

| AI | Read the chat | Fill the message box |
| --- | --- | --- |
| ChatGPT (`chatgpt.com`) | ✓ | ✓ |
| Claude (`claude.ai`) | ✓ | ✓ |
| Gemini (`gemini.google.com`) | ✓ | ✓ |
| Perplexity (`perplexity.ai`) | ✓ | ✓ |

AI sites change their layout from time to time. If Solvane can't find the message box, your project goes to the clipboard instead, ready to paste. Fixes usually take a one-line change in [`extension/providers.js`](extension/providers.js).

## Development

No build step and no dependencies. You need Node 20 or newer for the tests.

```sh
npm test          # core logic tests
npm run zip       # packs extension/ into dist/solvane-<version>.zip
npm run icons     # redraws the icons (Python 3)
```

To try your changes, load the `extension/` folder with **Load unpacked**, then reload it from `chrome://extensions` after each edit.

| Path | What's in it |
| --- | --- |
| `extension/core.js` | Summary parsing, secret removal, handoff text, project versions. Pure functions, fully tested. |
| `extension/providers.js` | Where each AI site keeps its message box and messages. |
| `extension/content.js` | The button and panel on AI sites, reading the chat, filling the message box. |
| `extension/popup.*` | The toolbar popup: projects, history, settings, backup. |
| `extension/store.js` | Storage on this device. |
| `site/` | The website, deployed to GitHub Pages. |
| `tests/` | Tests for the core logic. |

### Releasing

1. Bump `version` in `extension/manifest.json` (and `package.json`).
2. Push a matching tag, for example `git tag v2.0.1 && git push --tags`.
3. The Release workflow runs the tests and publishes the zip on GitHub.

See [CONTRIBUTING.md](CONTRIBUTING.md) to help out.

## License

[MIT](LICENSE)
