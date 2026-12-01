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

## Build tools (not shipped in the app's code)

Vite, vite-plugin-pwa (with Workbox, whose service worker runtime is included in the built `sw.js`) and Vitest are MIT licensed.
Workbox: Copyright Google LLC, MIT License.
