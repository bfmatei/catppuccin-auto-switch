# Catppuccin Auto Switch

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="src/icons/dark-128.png" />
  <img src="src/icons/light-128.png" width="96" alt="The Catppuccin logo" />
</picture>

Catppuccin's Chrome themes, following the browser's appearance: [Latte][latte] when it is light, and [Frappé][frappe], [Macchiato][macchiato] or [Mocha][mocha] when it is dark.

> [!NOTE]
> This extension is unofficial. It is not made, endorsed or supported by Catppuccin. Report a problem in this repository's issues, not to Catppuccin.

## What it does

A browser keeps one theme at a time: installing another removes the one it had, so switching between a light and a dark theme by hand means reinstalling one every time. This extension keeps Catppuccin's themes installed side by side and turns on the one that matches the appearance.

- **Auto** follows the appearance, as the operating system or the browser sets it.
- **Light** and **Dark** keep Latte or the dark flavour, whatever the appearance.
- **Dark flavour** chooses the theme for the dark: Frappé, Macchiato or Mocha, Mocha unless you pick another.
- **The toolbar icon** shows the theme in use.

It brings no theme of its own: it switches the themes Catppuccin publishes on the Chrome Web Store, from [catppuccin/chrome](https://github.com/catppuccin/chrome). It works in Chrome and in other Chromium browsers that install themes from the Chrome Web Store.

| Flavour   | Appearance | Theme                                  |
| --------- | ---------- | -------------------------------------- |
| Latte     | Light      | [Catppuccin Latte][latte]              |
| Frappé    | Dark       | [Catppuccin Frappé][frappe]            |
| Macchiato | Dark       | [Catppuccin Macchiato][macchiato]      |
| Mocha     | Dark       | [Catppuccin Mocha][mocha], the default |

## Install

1. Install Catppuccin Auto Switch from the Chrome Web Store, or [build it yourself](#build-it-yourself).
2. Open its popup from the toolbar and choose the dark flavour.
3. Install that flavour's theme from the Chrome Web Store, and wait for the popup to show it "Ready".
4. Install [Catppuccin Latte][latte]. Switching starts once both themes are there.

Install the extension before the themes, and one theme at a time. When a theme arrives, the browser removes the one it had, unless an extension turned that one off. The extension turns each Catppuccin theme off as soon as it arrives (it parks it), so the browser keeps it when the next one comes.

To change the dark flavour later, choose it in the popup first, then install it: until it arrives, the extension parks the themes in use. A flavour installed before stays parked, and choosing it again switches at once.

## Permissions

| Permission   | Why                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `management` | To turn Catppuccin's four themes on and off, by their Chrome Web Store IDs. The browser calls it "Manage your apps, extensions, and themes"; it changes no other extension. |
| `offscreen`  | A hidden page that reads the `prefers-color-scheme` media query, which the service worker cannot.                                                                           |
| `alarms`     | To ask that page for the appearance again every 30 seconds, as it may miss a change.                                                                                        |
| `storage`    | The chosen mode and dark flavour, the parked themes and the last status, in this browser only.                                                                              |

The extension makes no network requests and collects no data.

## Build it yourself

You need [Bun](https://bun.sh).

```sh
bun install
bun run build
```

Open `chrome://extensions`, turn on Developer mode, choose Load unpacked and pick the `dist/` folder. After each build, press Reload on the extension: the browser runs the old version until then. Remove the Chrome Web Store copy first, if you have it, since two copies would switch the same themes.

## Development

| Command         | What it does                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `bun run build` | Builds the extension into `dist/`, through `build:clean`, `build:bundle` and `build:copy`.                              |
| `bun run pack`  | Builds the extension and zips `dist/` into `catppuccin-auto-switch.zip`, the package to upload to the Chrome Web Store. |
| `bun run check` | Runs the gate: formatting, lint, Markdown lint, unused code, types and the tests. The check workflow runs it too.       |
| `bun run fix`   | Formats the files and applies the lint fixes.                                                                           |
| `bun run test`  | Runs the tests.                                                                                                         |

Bun is a canary build (`bun upgrade --canary`), as `bun lint` ships in no release yet. [AGENTS.md](AGENTS.md) holds the layout and the rules.

## Licence

MIT: see [LICENSE](LICENSE). The themes are Catppuccin's. The Catppuccin logo in `src/icons/`, the extension's icon, is Catppuccin's, from [catppuccin/catppuccin](https://github.com/catppuccin/catppuccin), under its MIT licence in [src/icons/LICENSE](src/icons/LICENSE), which the build copies into the extension with the icons. The popup's colours come from [@catppuccin/palette](https://github.com/catppuccin/palette).

[latte]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-l/jhjnalhegpceacdhbplhnakmkdliaddd
[frappe]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-f/olhelnoplefjdmncknfphenjclimckaf
[macchiato]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-m/cmpdlhmnmjhihmcfnigoememnffkimlk
[mocha]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-m/bkkmolkhemgaeaeggcmfbghljjjoofoh
