# Contributing

Thanks for helping. Solvane is deliberately small: plain JavaScript, no build step, no dependencies.

## The most useful fix: a site changed its layout

AI sites update their markup often. When Solvane stops finding the message box or the messages on a site:

1. Open the site, right-click the message box (or a message) and choose **Inspect**.
2. Find a stable attribute: a `data-testid`, an `id`, an `aria-label` or a custom element name. Avoid generated class names like `css-1x2y3z`.
3. Add it to the front of the matching list in [`extension/providers.js`](extension/providers.js). Keep the old selectors after it, so older versions of the site still work.
4. Reload the extension at `chrome://extensions` and try it.

## Other changes

- Logic that doesn't touch the page (parsing, formatting, versions, backups) belongs in `extension/core.js`, with a test in `tests/core.test.js`.
- To see the panel without an AI account, run `python3 -m http.server 8000` in this folder and open `http://localhost:8000/tests/harness/mock-ai.html`. It is a stand-in chat page that runs the real extension files. Add `?as=chatgpt` for the other end of a handoff, or open `popup.html` for the toolbar popup.
- Run `npm test` before opening a pull request.
- Keep the promises in [PRIVACY.md](PRIVACY.md): read only when asked, never press Send, no network requests, nothing stored off the device. A change that breaks one of these needs a discussion first.
- Write interface text in plain words. "Save summary", not "Commit capsule".
