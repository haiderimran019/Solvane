# Solvane

A browser extension that carries your project from one AI chat to another, for when you hit a usage limit or want a second opinion. No more explaining everything again.

**[Website](https://haiderimran019.github.io/Solvane/)** · **[Download](https://github.com/haiderimran019/Solvane/archive/refs/heads/main.zip)** · [Privacy](PRIVACY.md)

![The Solvane panel open beside a chat, showing a preview of the text with a secret removed](docs/screenshot.png)

*The real panel, on the stand-in chat page used for testing.*

## What you can do

- Move a chat between ChatGPT, Claude, Gemini and Perplexity in two clicks.
- Preview the exact text before it goes anywhere.
- Have passwords and API keys (private access codes) replaced with `[REDACTED]`.
- Save a short summary of a long project, and go back to an earlier version.
- Keep a list of projects in the toolbar, and back them up as one file.

## How it works

1. Click the round Solvane button on an AI site, or press Alt+Shift+S.
2. Pick the next AI. Add a note if you like.
3. The next AI opens with your project in its message box. You press Send.

Solvane has no account, no server and no tracking. It reads a chat only when you open the panel, and it keeps everything in your browser. [More detail](docs/details.md)

## Install

It works in Chrome, Edge, Brave and other Chromium browsers, version 116 or newer.

1. [Download the code](https://github.com/haiderimran019/Solvane/archive/refs/heads/main.zip) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.

## Run the tests

There is no build step and nothing to install. You need Node 20 or newer.

```sh
npm test         # secret filter, summaries, handoffs, storage
npm run zip      # packs the extension into dist/
```

## Limits

- It is not in the Chrome Web Store yet, so you load it by hand.
- It works on desktop only. Phone browsers don't run it.
- AI sites change their pages. If the message box can't be found, Solvane gives you the text to paste.
- The automatic tests cover the logic, not the live AI sites. Those need checking by hand.
- The secret filter knows common formats, not every secret. Check the preview.
- It carries only the text you can see. It can't get around a usage limit.

[Contributing](CONTRIBUTING.md) explains how to fix a site that changed.

## License

[MIT](LICENSE)
