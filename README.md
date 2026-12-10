# Catppuccin Auto Switch

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="src/icons/dark-128.png" />
  <img src="src/icons/light-128.png" width="96" alt="The Catppuccin logo" />
</picture>

Switches Catppuccin's Chrome themes with the browser's appearance: [Latte][latte] in the light, and [Frappé][frappe], [Macchiato][macchiato] or [Mocha][mocha] in the dark. It works in Chrome and in the other Chromium browsers that install themes from the Chrome Web Store.

> [!NOTE]
> Unofficial: not made, endorsed or supported by Catppuccin. Report a problem in this repository's issues.

## Setup

1. Install Catppuccin Auto Switch from the Chrome Web Store, or build it (below).
2. In its popup, choose the dark flavour, install that flavour's theme and wait for the popup to show it "Ready".
3. Install [Catppuccin Latte][latte]. Switching starts once both themes are there.

A browser keeps one theme at a time and removes the old one when a new one arrives, so the extension turns each Catppuccin theme off as it arrives (it parks it) and turns on the one the appearance needs. Install one theme at a time. To change the dark flavour, choose it in the popup first, then install it. **Auto** follows the appearance; **Light** and **Dark** keep Latte or the dark flavour.

To build it with [Bun](https://bun.sh), run `bun install` and `bun run build`, then open `chrome://extensions`, turn on Developer mode, choose Load unpacked and pick `dist/`. Remove the Chrome Web Store copy first, and press Reload after each build.

## Permissions

| Permission   | Why                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `management` | To turn Catppuccin's four themes on and off, by their Chrome Web Store IDs. The browser calls it "Manage your apps, extensions, and themes"; it changes no other extension. |
| `offscreen`  | A hidden page that reads the `prefers-color-scheme` media query, which the service worker cannot.                                                                           |
| `alarms`     | To ask that page for the appearance again every 30 seconds, as it may miss a change.                                                                                        |
| `storage`    | The chosen mode and dark flavour, the parked themes and the last status, in this browser only.                                                                              |

The extension makes no network requests and collects no data.

## Commands

| Command         | What it does                                                                           |
| --------------- | -------------------------------------------------------------------------------------- |
| `bun run build` | Builds the extension into `dist/`                                                      |
| `bun run pack`  | Builds it and zips `dist/` into `catppuccin-auto-switch.zip`, for the Chrome Web Store |
| `bun run check` | The gate: formatting, lint, Markdown, unused code, types and tests; CI runs it too     |
| `bun run fix`   | Applies the lint and Markdown fixes, then formats                                      |
| `bun run test`  | Runs the tests                                                                         |

`bun run check` needs Bun's canary (`bun upgrade --canary`), as `bun lint` ships in no release yet.

## Layout

| Path    | What it holds                                                                             |
| ------- | ----------------------------------------------------------------------------------------- |
| `src/`  | The extension: its manifest, service worker, popup, offscreen page, theme logic and icons |
| `test/` | The theme logic's tests and the text test                                                 |

## Licence

MIT: see [LICENSE](LICENSE). The themes and the logo in `src/icons/` are Catppuccin's, the logo under its MIT licence in [src/icons/LICENSE](src/icons/LICENSE), which the build copies into the extension. The popup's colours come from [@catppuccin/palette](https://github.com/catppuccin/palette).

[latte]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-l/jhjnalhegpceacdhbplhnakmkdliaddd
[frappe]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-f/olhelnoplefjdmncknfphenjclimckaf
[macchiato]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-m/cmpdlhmnmjhihmcfnigoememnffkimlk
[mocha]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-m/bkkmolkhemgaeaeggcmfbghljjjoofoh
