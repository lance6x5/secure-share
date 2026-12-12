<p align="center"><img src="public/logo.svg" alt="Sealed" width="360" /></p>

# Sealed

**Secrets, sealed in the link.** Share a password, Wi-Fi key or private note with an encrypted link, plus everyday security tools. Everything runs in your browser: there is no server, no sign-up and no tracking.

A **Silverlight DevTech** project · © 2026 Silverlight DevTech. Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).

More apps: https://lance6x5.github.io/

_Repository: `secure-share`_

**Live app:** https://lance6x5.github.io/secure-share/

## What it does

### Encrypted links

- Seal **text or a small file (up to 1 MB)** with **AES-256-GCM** using the browser's Web Crypto API. No third-party crypto code.
- Two modes:
  1. **Key in the link:** a random 256-bit key is placed in the URL fragment (after `#`), which browsers never send to any server.
  2. **Password:** the key is derived with **PBKDF2-HMAC-SHA-256, 600,000 iterations, random 16-byte salt**; share the password separately. (Argon2 would be stronger but isn't part of Web Crypto, and Sealed loads no outside crypto code.)
- The ciphertext lives entirely in the link (raw-DEFLATE compressed when that helps, then Base64URL). The link length is shown, with warnings when it gets long enough for apps to cut it off.
- Optional **"Expires after"** time (1 hour to 30 days), stored inside the encrypted message and enforced when the link is opened. It is **advisory**, and the app says so.
- The sealed envelope explains the link: the address (the only part a server sees), the key (key mode) and the encrypted contents. **Copy with a note** adds a short explanation for the recipient (never the password).
- **Open** view: paste a link, or just open it. It is decrypted on the device after a click, the fragment is removed from the address bar, text is shown as plain text only, and files are offered as downloads.

**What it can't do, stated in the app:** without a server, links can't self-destruct, be revoked or be counted. Anyone with the full link (and the password, in password mode) can read the message, now or later.

### Tools

| Tool | Route | Notes |
| --- | --- | --- |
| Password & passphrase generator | `#/tools/password` | `crypto.getRandomValues` with rejection sampling (no modulo bias); bundled EFF large wordlist (7,776 words); exact entropy for the settings (inclusion-exclusion when every character group is required) |
| Password strength checker | `#/tools/strength` | Local estimate (minimum-entropy split into common passwords, dictionary words, keyboard runs, sequences, repeats, years); crack times for four attack scenarios |
| Hash generator | `#/tools/hash` | SHA-1 (marked legacy), SHA-256, SHA-384, SHA-512 for text or files, plus checksum compare |
| Encode / decode | `#/tools/encode` | Base64, Base64URL, percent-encoding, hex; UTF-8 safe |
| UUID generator | `#/tools/uuid` | Version 4, 1 to 1,000 at a time |
| TOTP code viewer | `#/tools/totp` | Base32 secret or `otpauth://` link; SHA-1/256/512, 6-8 digits, any period; for testing only |

Plus **How do I know?** (`#/how-do-i-know`): how the encryption works, a **live count of requests to other websites** (expected: 0) and of requests carrying a `#` fragment, the page's Content-Security-Policy, offline status, and Export / Import / Reset for settings.

## Link format (v1)

```
key mode:      https://lance6x5.github.io/secure-share/#v1.k.<KEY>.<DATA>
password mode: https://lance6x5.github.io/secure-share/#v1.p.<DATA>

KEY   Base64URL, 32 random bytes (AES-256 key)
DATA  Base64URL of
        key mode:      IV(12) | CIPHERTEXT+TAG(16)
        password mode: IV(12) | SALT(16) | ITERATIONS(uint32 BE) | CIPHERTEXT+TAG(16)
AAD   "sealed:v1:k"  or  "sealed:v1:p" | SALT | ITERATIONS
PLAINTEXT = FLAG(1: 0x01 deflate-raw, 0x00 stored) | META_LENGTH(uint32 BE) | META(JSON) | CONTENT
META  { k: "t"|"f", n?: file name, m?: MIME type, e?: expiry ms, c: created ms }
```

- A fresh random 12-byte IV per message (and a fresh salt per password link).
- The mode and KDF parameters are authenticated (AAD), so they can't be swapped or weakened without the GCM check failing. Links asking for fewer than 600,000 iterations are refused; absurdly high counts are refused too.
- The `v1.` prefix versions the format: links with an unknown version get a clear "made by a newer version" message instead of being misread. A format change means a new prefix (and a MAJOR version, see below), while `v1` links keep opening.
- Code: [`src/lib/seal.js`](src/lib/seal.js).

## Privacy: how it is enforced

- **No backend, no analytics, no visit counter, no cookies, no third-party code.** All code and the wordlist are bundled and self-hosted.
- **Content-Security-Policy** in every production build (`src/csp.js`, injected by `vite.config.js`): `default-src 'self'`, `script-src 'self'`, `style-src 'self'`, **`connect-src 'self'`**, `object-src 'none'`, `frame-src 'none'`, `form-action 'none'`, `base-uri 'self'`. The browser blocks any connection to another origin.
- `<meta name="referrer" content="no-referrer">` (fragments are never in the Referer header anyway).
- The fragment is read into memory and replaced with `#/open` straight away, so the secret doesn't stay on screen. It may remain in browser history.
- Feedback links only pre-fill the app version, the view name and the browser, never message content.
- **Build checks** (`scripts/check-dist.mjs`) fail the build if the CSP is missing or different, a script is inline or from elsewhere, a style attribute appears, the footer/feedback/version is missing, or a bundle uses `sendBeacon`, `XMLHttpRequest`, `WebSocket` or `EventSource`. A unit test also checks that no source file calls `fetch` or imports an npm package at runtime.
- **Verified on the live site (2026-12-01) with headless Chrome:** a scripted run seals and opens key, password and file links while recording every request through the DevTools protocol (URL, headers, post data) and Chrome's NetLog (wire-level request lines, headers and bytes sent). On https://lance6x5.github.io/secure-share/, no request contained the fragment, the key, the ciphertext, the password or the plaintext, and none went to another origin.

## Local development

```bash
npm install
npm run dev      # dev server (no CSP in dev; Vite needs inline scripts for hot reload)
npm test         # unit tests (Vitest, single run)
npm run build    # production build into dist/ + post-build checks
npm run preview  # serve the production build
```

Regenerate the wordlist module with `node scripts/make-wordlist.mjs eff_large_wordlist.txt`, and the PNG icons with `node scripts/make-icons.mjs` (needs Chrome; set `CHROME` to its path).

## Tests

- `tests/seal.test.js`: AES-256-GCM known-answer tests (GCM spec test cases 13-15); PBKDF2 parameters (SHA-256, ≥600,000 iterations, 16-byte salt, 12-byte IV, fresh per message) and RFC 7914 PBKDF2-SHA-256 vectors; round trips (key, password, Unicode/NFC passwords, files up to the 1 MB limit, compression); tamper detection (ciphertext, tag, IV, key, salt, iteration count, mode, truncation, wrong password); iteration downgrade refusal; link format, versioning, fragment-only placement and paste handling; advisory expiry; file name cleaning.
- `tests/hash.test.js`: SHA-1/256/384/512 against NIST FIPS 180 vectors (empty, "abc", 448- and 896-bit messages, one million "a").
- `tests/totp.test.js`: RFC 4226 HOTP and RFC 6238 TOTP vectors (SHA-1/256/512), RFC 4648 Base32 vectors, `otpauth://` parsing.
- `tests/password.test.js`: unbiased `randomInt`, entropy maths checked against brute-force enumeration, generators, strength estimates.
- `tests/envelope.test.js`: link anatomy (address, key and sealed contents for key and password links), the "Copy with a note" text (never contains the password), and the bundled fonts (listed with SHA-256 in THIRD-PARTY-NOTICES.md, declared with `font-display: swap`).
- `tests/misc.test.js`: RFC 4648 Base64 vectors, encode tool, UUIDs, feedback URLs, settings import/export, CSP rules, no network calls in the source, index.html footer and meta tags.

## Deploy (GitHub Pages)

1. Push this repo to GitHub on the `main` branch.
2. One-time setup: **Repo Settings → Pages → Source: "GitHub Actions"**.
3. Every push to `main` (or a manual run of "Deploy to GitHub Pages") runs the tests, builds and deploys via `.github/workflows/deploy.yml`.

`base` in `vite.config.js` must match the repo name (`/secure-share/`).

## Project structure

```
index.html            App shell: header, nav, Feedback menu, footer (static, so it shows without JS)
src/main.js           Entry: Install button, network monitor, hash router (recognises #v1. links)
src/icons.js          Inline SVG icon set
src/seal-art.js       The wax seal, postmarks and "return to sender" stamp (SVG, built with DOM calls)
src/lib/seal.js       Link format, AES-GCM, PBKDF2
src/lib/              bytes, compress, hash, password, strength, totp, encode, uuid, prefs, netmon, route,
                      anatomy (the parts of a link), note ("Copy with a note" text)
src/views/            create, open, tools hub + one module per tool, privacy (How do I know?)
src/data/             EFF large wordlist (generated), common-password list
src/csp.js            Production Content-Security-Policy
scripts/              check-dist (post-build), make-wordlist, make-icons
public/               Logo, favicon, PWA icons, studio mark, fonts/ (Gelasio, Be Vietnam Pro; OFL 1.1)
```

## Feedback & issues

Found a bug or have an idea? Use the **Feedback** menu in the header, or go to the
[Issues page](https://github.com/lance6x5/secure-share/issues) and pick a
[bug report](https://github.com/lance6x5/secure-share/issues/new?template=bug_report.yml) or
[feature request](https://github.com/lance6x5/secure-share/issues/new?template=feature_request.yml).
The in-app links only pre-fill the app version, the current view and your browser; a free GitHub account is required. **Never post a real sealed link or secret in an issue.** See [CONTRIBUTING.md](CONTRIBUTING.md) for the triage flow.

## Versioning

Sealed follows [Semantic Versioning](https://semver.org/): **MAJOR** for breaking data/schema changes (a new link format that old versions can't open, or a settings export schema change), **MINOR** for new features or tools, **PATCH** for fixes. The version is shown in the footer. See [CHANGELOG.md](CHANGELOG.md).

## Privacy & analytics

Sealed has **no analytics** and **no visit counter**: it is a security tool, so the page talks to nothing but its own host. It stores only your settings (generator choices, default protection and expiry) in `localStorage`, and an offline copy of the app in the browser cache; **Reset all data** on the How do I know? page deletes both. Messages, links, passwords and secrets are never stored.

## License

Sealed is **source-available**, not open source in the OSI sense. It is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md) (SPDX: `PolyForm-Noncommercial-1.0.0`).

- **Free for noncommercial use:** personal, educational, research, nonprofit and other noncommercial use is allowed under the license terms.
- **Commercial use needs a separate license:** this includes selling it, hosting it as a paid service, or using it inside a business product. Commercial licenses are available from Silverlight DevTech; to ask, open a [GitHub issue on this repo](https://github.com/lance6x5/secure-share/issues).
- **Redistribution:** anyone who shares a copy must keep [LICENSE.md](LICENSE.md) and its `Required Notice:` line.

Third-party components keep their own licenses: the bundled Gelasio and Be Vietnam Pro fonts are SIL OFL 1.1, the EFF large wordlist is CC BY 3.0 US (see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)); build tools (Vite, vite-plugin-pwa/Workbox, Vitest) are MIT.

## Trademarks

Sealed and its logo are trademarks of Silverlight DevTech. The license covers the code only, not the names or logos, so forks must use a different name and logo.
