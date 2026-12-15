# Catppuccin Auto Switch

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="src/icons/dark-128.png" />
  <img src="src/icons/light-128.png" width="96" alt="The Catppuccin logo" />
</picture>

Switches Catppuccin's Chrome themes with the browser's appearance: [Latte][latte] in the light, and [Frappé][frappe], [Macchiato][macchiato] or [Mocha][mocha] in the dark. It works in Chrome and in the other Chromium browsers that install themes from the Chrome Web Store.

> [!NOTE]
> Unofficial: not made, endorsed or supported by Catppuccin. Report a problem in this repository's issues.

## Setup

1. Install Catppuccin Auto Switch from the [Chrome Web Store][store], or build it (below).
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

| Command          | What it does                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `bun run build`  | Builds the extension into `dist/`                                                                                       |
| `bun run pack`   | Builds it and zips `dist/` into `catppuccin-auto-switch.zip`, for the Chrome Web Store                                  |
| `bun run deploy` | Builds and zips it, then submits it to the Chrome Web Store when its version is newer than the store's (see Publishing) |
| `bun run check`  | The gate: formatting, lint, Markdown, unused code, types and tests; CI runs it too                                      |
| `bun run fix`    | Applies the lint and Markdown fixes, then formats                                                                       |
| `bun run test`   | Runs the tests                                                                                                          |

`bun run check` needs Bun's canary (`bun upgrade --canary`), as `bun lint` ships in no release yet.

## Layout

| Path       | What it holds                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------- |
| `scripts/` | The deploy script, which uploads the package to the Chrome Web Store and submits it for review |
| `src/`     | The extension: its manifest, service worker, popup, offscreen page, theme logic and icons      |
| `test/`    | The theme logic's tests and the text test                                                      |

## Publishing

A push to `main` publishes the extension when `src/manifest.json` has a version newer than the store's: once `check` passes, the `deploy` job runs `bun run deploy`, which packs the extension, uploads it and submits it for review. While another version is in review, the job fails; run it again once the review ends. The store's API cannot create an item, so the first version goes through the [Developer Dashboard][dashboard] by hand, and the job is skipped until the variables below are set.

The job signs in as a Google Cloud service account through Workload Identity Federation, so the repository holds no key. To set it up once with `gcloud`:

```sh
PROJECT=your-project-id
REPO=your-account/catppuccin-auto-switch
gcloud services enable chromewebstore.googleapis.com iam.googleapis.com cloudresourcemanager.googleapis.com \
  iamcredentials.googleapis.com sts.googleapis.com --project "$PROJECT"
gcloud iam service-accounts create chrome-web-store --project "$PROJECT"
gcloud iam workload-identity-pools create github --project "$PROJECT" --location global
gcloud iam workload-identity-pools providers create-oidc catppuccin-auto-switch \
  --project "$PROJECT" --location global --workload-identity-pool github \
  --issuer-uri https://token.actions.githubusercontent.com \
  --attribute-mapping google.subject=assertion.sub,attribute.repository=assertion.repository \
  --attribute-condition "assertion.repository == '$REPO' && assertion.ref == 'refs/heads/main'"
POOL=$(gcloud iam workload-identity-pools describe github --project "$PROJECT" --location global --format 'value(name)')
gcloud iam service-accounts add-iam-policy-binding "chrome-web-store@$PROJECT.iam.gserviceaccount.com" \
  --project "$PROJECT" --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/$POOL/attribute.repository/$REPO"
gcloud iam workload-identity-pools providers describe catppuccin-auto-switch \
  --project "$PROJECT" --location global --workload-identity-pool github --format 'value(name)'
```

Then add the service account's email in the Developer Dashboard, under Account, and set these as repository variables: an environment's variables reach the job too late for its condition.

| Variable                         | Value                                                                             |
| -------------------------------- | --------------------------------------------------------------------------------- |
| `CWS_PUBLISHER_ID`               | The publisher ID, in the Developer Dashboard's publisher settings                 |
| `CWS_ITEM_ID`                    | The extension's ID, on its Package tab                                            |
| `GCP_SERVICE_ACCOUNT`            | The service account's email, `chrome-web-store@<project>.iam.gserviceaccount.com` |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | The provider's name, which the last command prints                                |

To run `bun run deploy` by hand, set the two IDs and `CWS_ACCESS_TOKEN` to the output of `gcloud auth print-access-token --impersonate-service-account <email> --scopes https://www.googleapis.com/auth/chromewebstore`.

## Licence

MIT: see [LICENSE](LICENSE). The themes and the logo in `src/icons/` are Catppuccin's, the logo under its MIT licence in [src/icons/LICENSE](src/icons/LICENSE), which the build copies into the extension. The popup's colours come from [@catppuccin/palette](https://github.com/catppuccin/palette).

[dashboard]: https://chrome.google.com/webstore/devconsole
[store]: https://chromewebstore.google.com/detail/catppuccin-auto-switch/maliigfbfppgdnpehanjabbgpokcejlh
[latte]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-l/jhjnalhegpceacdhbplhnakmkdliaddd
[frappe]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-f/olhelnoplefjdmncknfphenjclimckaf
[macchiato]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-m/cmpdlhmnmjhihmcfnigoememnffkimlk
[mocha]: https://chrome.google.com/webstore/detail/catppuccin-chrome-theme-m/bkkmolkhemgaeaeggcmfbghljjjoofoh
