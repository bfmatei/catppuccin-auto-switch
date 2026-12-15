# AGENTS.md

Catppuccin Auto Switch: an unofficial Chromium extension that turns on Catppuccin's own Chrome themes with the browser's appearance. The repository is public: nothing in it names a private machine, path or service.

## Working with the maintainer

- Terse answers, no filler. Short numbered instructions are to be done directly.
- "Have a look" at a file means a ranked assessment (must fix, should fix, minor, fine), not edits. An open-ended ask (ideas, a plan, a simplification) gets options with their costs, not an implementation; the maintainer picks.
- Never commit; the maintainer commits straight to `main` and edits between turns. The working tree is their work in progress: read it, build on it, never revert or stash it.

## Every task

- `bun run check` must pass before you hand back; `bun run fix` applies the lint fixes, formats and aligns Markdown tables: never pad one by hand.
- Bun runs everything: Homebrew's on the Mac, upgraded to the canary, and the canary on CI, as `bun lint` ships in no release yet; `packageManager` names the release Renovate moves with `@types/bun`. No Node, npm or pnpm. Every dependency is a dev dependency: the build bundles only the palette's CSS.
- Every lint rule that runs fails the gate. Turn one that fights a convention off in `bunfig.toml`, for the files it fights, with the reason as a comment there, never inline.
- Prose: British spelling, no contractions, no `e.g.`. ASCII punctuation everywhere (`test/text.test.ts`); a glyph the code draws is an escape.
- A comment says why, never what. Files are kebab-case. Module-level functions are `function` declarations; literals and tables are `SCREAMING_SNAKE`. Names say `read` for anything stored, `fetch` for the network, `create` for a factory, `build` for an artefact, `format` for text and `write` for a file; never a `get`, `load`, `save` or `new` prefix. Tests call `test` and compare with `toEqual`.

## Extension

- **The themes are Catppuccin's.** `src/controller.ts` names the Chrome Web Store IDs of its four themes; the extension ships none. It parks (disables) each theme as it arrives, so the browser keeps it when the next one comes, and parks the themes in use while a newly chosen dark flavour is not yet installed.
- **One theme at a time.** A replacement is enabled only once the current theme is parked; the controller's tests fail if two are ever on together. `controller.ts` takes `chrome.management` as a parameter, so its tests run under Bun.
- **The appearance is asked for, not only heard.** `background.ts` asks the offscreen document again on every alarm (every 30 seconds) and every window focus, and reconciles when the answer differs.
- **A visible change bumps the version** in `src/manifest.json`: the browser runs the old service worker until Reload is pressed.
- **A version bump on `main` publishes it.** Once `check` passes, the workflow's `deploy` job runs `scripts/deploy.ts`, which submits the package to the Chrome Web Store for review when `src/manifest.json`'s version is newer than the store's, and fails while another version is in review.
- **Colours are Catppuccin's, by name**, from `@catppuccin/palette`'s CSS: Mocha in the dark and Latte in the light by `light-dark()`, Mauve as the accent. Never a hex value.
- **The icons are static**: `src/icons/<variant>-<size>.png` at 16, 32, 48 and 128 pixels, Catppuccin's dark logo (`assets/logos/exports/1544x1544_circle.png` in catppuccin/catppuccin) and its Latte logo (`latte_circle.png`), each resized with `sips -z <size> <size>`. `src/icons/LICENSE` stays with them.
- **Unofficial, and said so**: the name, the README and the manifest's description never suggest that Catppuccin made or supports it.
- One `tsconfig.json` covers the extension and the tests, with the DOM, `chrome.*` and Bun types together.
