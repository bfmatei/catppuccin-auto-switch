# AGENTS.md

Catppuccin Auto Switch: an unofficial Chromium extension that enables Catppuccin's own Chrome themes with the browser's appearance, Latte in the light and Frappé, Macchiato or Mocha in the dark, its build and its gate. The repository is public: nothing in it names a private machine, path or service.

## Working with the maintainer

- Terse answers, no filler. Short numbered instructions are to be done directly.
- "Have a look" at a file means a ranked assessment (must fix, should fix, minor, fine), not edits. An open-ended ask (ideas, a plan, a simplification) gets options with their costs, not an implementation; the maintainer picks.
- Never commit; the maintainer commits straight to `main` and edits between turns. The working tree is their work in progress: read it, build on it, never revert or stash it.

## Commands

From the repository root, after `bun install`: `bun run build` (the extension into `dist/`: `build:clean` empties it, `build:bundle` bundles the service worker and the two pages, `build:copy` adds the manifest, the icons and the licence), `bun run pack` (the build zipped into `catppuccin-auto-switch.zip` for the Chrome Web Store), `bun run check`, `fix` or `test`. `bun run` alone lists the scripts. The `check` workflow runs the gate on every pull request and every push to `main`.

## Layout

- `src/`: the extension, browser code with its own `tsconfig.json` (DOM, `chrome.*`, bundler resolution), excluded from the root one: `manifest.json`, the service worker `background.ts`, the popup (`popup.html`, `popup.css`, `popup.ts`), the offscreen document that reads the appearance (`offscreen.html`, `offscreen.ts`), `controller.ts`, the theme logic, which takes `chrome.management` as a parameter so its tests run under Bun, and `icons/`, Catppuccin's logo resized, with Catppuccin's licence for it.
- `test/`: the controller's tests.

## Rules

- **The themes are Catppuccin's.** `src/controller.ts` names the Chrome Web Store IDs of Catppuccin's four themes (github.com/catppuccin/chrome): Latte for the light, and the dark flavour the popup chooses, Frappé, Macchiato or Mocha, for the dark. The extension never ships a theme. Install the extension first, then one theme, and the second once the popup shows the first ready: the extension parks the first, so the browser does not uninstall it when the second arrives. A dark flavour chosen before it is installed parks the themes in use until it arrives.
- **One theme at a time.** A replacement is enabled only once the current theme is parked; the controller's tests fail if two are ever enabled together.
- **The appearance is asked for, not only heard.** The offscreen document's `change` event is not relied on alone: `background.ts` asks the document again on every alarm (every 30 seconds, hence the `alarms` permission) and every window focus, and reconciles when the answer differs.
- **A visible change bumps the version** in `src/manifest.json`. The browser keeps running the old service worker until Reload is pressed on the extension.
- **Colours are Catppuccin's, by name.** The popup's come from the CSS of `@catppuccin/palette`, which `src/popup.css` imports: Mocha in the dark and Latte in the light by `light-dark()`, Mauve as the accent, and the selection mixed from them. Never a hex value.
- **The icons are static.** `src/icons/<variant>-<size>.png` at 16, 32, 48 and 128 pixels: `dark` is Catppuccin's dark logo (`assets/logos/exports/1544x1544_circle.png` in catppuccin/catppuccin), `light` its Latte logo (`latte_circle.png`), each resized with `sips -z <size> <size>`. The toolbar shows the active theme's; the extensions page shows the light one. `src/icons/LICENSE` stays with them.
- **Unofficial, and said so.** The name, the README and the manifest's description never suggest that Catppuccin made or supports it.

## Conventions

- Run everything through Bun: `bun run <script>`, or Bun's own `bun fmt`, `bun lint`, `bun check` and `bun test` for one tool. No Node, `npm`, `npx` or `pnpm`.
- Every lint rule that runs fails the gate: `bunfig.toml` turns on Bun's `correctness`, `suspicious` and `perf` groups, and the rules that hold these conventions. A rule that fights a convention is turned off in `bunfig.toml` for the exact files, with its reason in a comment there, never inline.
- Prose in Markdown: British spelling, no contractions, no `e.g.`. `bun run fix` formats Markdown and aligns its tables.
- ASCII punctuation everywhere: `'` and `"`, `-`, `...`, and `>` between the steps of a menu path. `bun lint` holds it in the code (`bun/no-restricted-text` in `bunfig.toml`); a glyph the code draws is an escape.
- A comment says why, never what. Files are kebab-case.
- Module-level functions are `function` declarations; literals and tables are `SCREAMING_SNAKE`. Names say `read` for anything stored, `fetch` for the network, `create` for a factory, `build` for an artefact, `format` for text and `write` for a file; never a `get`, `load`, `save` or `new` prefix. Tests call `test` and compare with `toEqual`.

## Dependencies

Add or upgrade through `bun add` and `bun update`; `minimumReleaseAge` in `bunfig.toml` (72 hours) refuses a younger release. Every dependency is a dev dependency: the built extension bundles none but the palette's CSS. Bun is the release `packageManager` names in `package.json`, which the check workflow installs with `oven-sh/setup-bun`; Renovate moves it and `@types/bun` in one pull request, merged by hand.

## Glossary

- **the gate**: `bun run check`.
- **parked**: a Catppuccin theme the extension has disabled, which the browser then keeps when the other theme arrives.
- **hand back**: return the work at the end of a task, after `bun run check` passes.
