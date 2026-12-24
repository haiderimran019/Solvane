# Privacy policy

_Last updated: December 2026_

Solvane is a browser extension that helps you continue a project from one AI chat site in another. This page explains what it does with your data.

## What Solvane reads

- **The visible text of the chat you're on**, only when you open the Solvane panel (by clicking its button or pressing the shortcut), and only on ChatGPT, Claude, Gemini and Perplexity.
- **The AI's reply to a summary request**, only after you click "Ask for a summary" and press Send yourself.

Solvane does not read cookies, passwords, account details, hidden model output, or any other website.

## What Solvane stores

On your device only, in the browser's extension storage:

- your projects (name, saved summaries and their earlier versions)
- which chat page belongs to which project
- your settings
- one pending handoff, until the next AI site picks it up. After 10 minutes it is no longer used, and it is deleted the next time you open an AI site or the popup

You can delete any project from the toolbar popup, export everything as a JSON file, or remove it all by uninstalling the extension.

## What Solvane sends

Nothing. Solvane has no server, makes no network requests of its own, and includes no analytics or tracking.

When you continue a project, Solvane places text in the next AI site's message box. That text goes to the AI provider only if you press Send, and is then handled under that provider's own privacy policy.

Before text is carried, Solvane replaces things that look like API keys, tokens and passwords with `[REDACTED]`. This catches common formats, not everything, so check the text before you send it.

## Permissions

- **storage**: to keep your projects and settings on this device.
- **Access to chatgpt.com, claude.ai, gemini.google.com and perplexity.ai**: to show the button, read the chat when you ask, and fill the message box.

## Contact

Questions or concerns: open an issue at https://github.com/haiderimran019/Solvane/issues.
