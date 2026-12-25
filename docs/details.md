# Solvane in more detail

## Two ways to carry a project

- **Carry the conversation.** Solvane takes the end of your chat and asks the next AI to catch up. This works even after you have hit the limit, because the old AI does not need to reply.
- **Save a summary.** For long projects, Solvane asks the current AI for a short summary: the goal, where you are, the next step, decisions, and things already tried. You check it and save it. Earlier versions are kept (the last 20), so you can restore one.

With a saved summary, the handoff is the summary plus up to six of the latest messages. Without one, it is as much of the end of the chat as fits. The size is a setting: 6,000, 12,000 or 24,000 characters.

A handoff waits up to 10 minutes for the next site to be ready. If that site asks you to sign in first, it is still there afterwards. When you open the panel in the new chat, that chat joins the same project.

## Supported sites

| AI | Address |
| --- | --- |
| ChatGPT | `chatgpt.com` |
| Claude | `claude.ai` |
| Gemini | `gemini.google.com` |
| Perplexity | `perplexity.ai` |

On each one, Solvane can read the visible chat and fill the message box. AI sites change their layout from time to time. If Solvane can't find the message box, it offers your project to copy and paste instead. A fix is usually one line in [`extension/providers.js`](../extension/providers.js).

## What the secret filter catches

- Keys with a known shape, such as those from OpenAI, Google, GitHub, Slack, AWS and GitLab, plus bearer tokens, JWTs (signed login tokens) and private key blocks.
- Settings whose name says it is a secret, such as `DB_PASSWORD=...`, `"api_key": "..."` or `const API_KEY = "..."`.
- Passwords inside a web or database address, such as `postgres://user:password@host`.
- Sentences such as "the password is ..." when the word that follows has a number in it.

It works from patterns, so it can miss a secret that looks like ordinary text. It can also hide a line that was harmless. The preview in the panel shows the exact text, so check it before you continue.

## Where the code is

| Path | What's in it |
| --- | --- |
| `extension/core.js` | Reading summaries, removing secrets, writing the handoff, project versions. No page and no browser calls, so it is easy to test. |
| `extension/providers.js` | Where each AI site keeps its message box and messages. |
| `extension/content.js` | The button and panel on AI sites, reading the chat, filling the message box. |
| `extension/background.js` | Opens the next AI in a new tab and passes on the keyboard shortcut. |
| `extension/popup.*` | The toolbar popup: projects, history, settings, backup. |
| `extension/store.js` | Storage on this device. |
| `site/` | The website, published to GitHub Pages. |
| `tests/` | Tests, and `tests/harness/`: a stand-in chat page for trying the panel by hand. |

`npm run icons` redraws the icons with Python 3.

## Releasing

1. Set the same new `version` in `extension/manifest.json` and `package.json`.
2. Push a matching tag, for example `git tag v2.1.0 && git push origin v2.1.0`.
3. The Release workflow runs the tests and publishes the zip on GitHub.
