# Third-party notices

Sealed's own code is licensed under the PolyForm Noncommercial License 1.0.0 (see [LICENSE.md](LICENSE.md)).
It bundles the following third-party material, which keeps its own license.

## EFF Large Wordlist for Passphrases

- Used by: the passphrase generator and the strength checker's dictionary (`src/data/eff-large-wordlist.js`).
- Source: https://www.eff.org/files/2016/07/18/eff_large_wordlist.txt
  (described at https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases and https://www.eff.org/dice)
- Copyright: Electronic Frontier Foundation.
- License: [Creative Commons Attribution 3.0 United States (CC BY 3.0 US)](https://creativecommons.org/licenses/by/3.0/us/).
- Changes: the dice-roll numbers were removed and the 7,776 words were stored as a JavaScript array; the words themselves are unchanged
  (sha256 of the source file: `addd35536511597a02fa0a9ff1e5284677b8883b83e986e43f15a3db996b903e`).

## Fonts

Self-hosted in `public/fonts/` (latin subset, WOFF2), copied unchanged from the `@fontsource` packages (version 5.3.1). No font is loaded from the internet.

| File | Family | SHA-256 |
| --- | --- | --- |
| `gelasio-latin-400-normal.woff2` | Gelasio Regular | `68e2b704c5624ba84e70d826e33c5fc08d75eb452f834d869abdecc39f3b26ac` |
| `gelasio-latin-600-normal.woff2` | Gelasio SemiBold | `e504d14fb4c655a6b0cbdd2d75e9979dd6331bd3e49f00aabc125c814e1636ca` |
| `be-vietnam-pro-latin-400-normal.woff2` | Be Vietnam Pro Regular | `03d1b589cff172e1a670b3573e731d3380bc326f80cf83b0d3504e3188e2e074` |
| `be-vietnam-pro-latin-500-normal.woff2` | Be Vietnam Pro Medium | `b621f77d35f777023aa11ca524462d511b4b28a813adbc0e9d15a10fc61dfe4e` |
| `be-vietnam-pro-latin-600-normal.woff2` | Be Vietnam Pro SemiBold | `9503dec2a7c532c8331e9600bcafea287a4fd208573b8668d85ab8d8de1863c7` |

- Gelasio: Copyright 2022 The Gelasio Project Authors (https://github.com/SorkinType/Gelasio).
- Be Vietnam Pro: Copyright 2021 The Be Vietnam Pro Project Authors (https://github.com/bettergui/BeVietnamPro).
- License: both under the [SIL Open Font License, Version 1.1](https://openfontlicense.org/open-font-license-official-text/) (SPDX: `OFL-1.1`).

## Build tools (not shipped in the app's code)

Vite, vite-plugin-pwa (with Workbox, whose service worker runtime is included in the built `sw.js`) and Vitest are MIT licensed.
Workbox: Copyright Google LLC, MIT License.
