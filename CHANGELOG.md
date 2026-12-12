# Changelog

All notable changes to Sealed (repo: `secure-share`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-11

### Changed
- **A new look: airmail and the wax seal.** Cream envelope paper, airmail blue and signal red, with Gelasio for headings and Be Vietnam Pro for everything else (both bundled with the app, so nothing loads from the internet). The dark theme is the night post office: navy with cream. New deep red wax-seal logo and app icons.
- **Sealing feels like sealing.** You write on a letter sheet; pressing Seal folds it into an envelope with the red and blue airmail border and presses a wax seal onto it. Postmarks on the envelope show when it was sealed and when it expires (or that no expiry is set).
- **Opening breaks the seal.** A link you receive arrives as a sealed envelope that says whether it needs a password. "Break the seal and read" decrypts it on your device and the seal splits open. Expired messages get a "Return to sender" stamp instead of opening.
- Problems are now shown right under the field they belong to (empty message, missing file, file too large, missing or wrong password, a damaged pasted link) and read out by screen readers, instead of appearing below the Seal button.
- After sealing, the form steps aside so the link and its actions are the only thing on screen. "Edit message" brings your text back to change it; "Seal another" starts fresh.
- Copy buttons now confirm on the button itself with a tick and "Copied", as well as the notice at the bottom of the screen.
- "What a Sealed link can and can't do" now sits beside the letter on wide screens, so the limits are visible while you write.
- Every button and link is at least 44 pixels tall for easier tapping; reduced-motion settings skip the seal and stamp animations.

### Added
- **What's in this link:** the envelope shows your link split into its parts: the address (the only part a server ever sees), the key (in key mode: anyone with the whole link can read the message), and the sealed contents, with a plain note that everything after the `#` stays in the browser.
- **Copy with a note:** copies the link with a short, friendly explanation for the recipient: that it opens in their browser, that a password is coming separately (never the password itself), and when it expires.
- **Faster sealing:** press Ctrl + Enter (⌘ + Enter on a Mac) to seal from anywhere in the letter, and drop a file anywhere on the letter to seal it.

### Removed
- A leftover tool-settings entry in `.gitignore` and a variable name in the strength checker that tripped the repository's naming check (tooling only, no change in behaviour).

## [1.0.1] - 2026-12-02

### Security

- Closed GHSA-g3hv-75wg-m249 in the development-only `minimatch` dependency (vulnerable >=7.0.0 <11.0.1), which arrives through `vite-plugin-pwa` → `workbox-build` → `glob`. An npm `overrides` entry moves `workbox-build`'s `glob` from 11.1.0 to 14.0.7, which depends on the patched `minimatch` 11 line (11.0.10). This also clears the `glob` advisory GHSA-3g3m-2fjr-6pw4 (vulnerable 9.0.0–13.0.6). Forcing `minimatch` 11 under `glob` 11 was tried and rejected because it silently emptied the service worker precache. Build and test tooling only; nothing in the shipped app changes, and `npm audit` now reports 0 vulnerabilities.

## [1.0.0] - 2026-11-27

### Added
- Sealed, "Secrets, sealed in the link.": encrypted links for text and small files (up to 1 MB) using AES-256-GCM via Web Crypto only, in two modes: key in the URL fragment, or password (PBKDF2-HMAC-SHA-256, 600,000 iterations, random 16-byte salt). Fresh random 12-byte IV per message; mode and KDF parameters authenticated as AAD.
- Versioned link format `v1` (`#v1.k.<key>.<data>` / `#v1.p.<data>`), raw-DEFLATE compression, link-length display and warnings, clear messages for links from newer versions, downgraded iteration counts, tampering and truncation.
- Optional advisory "Expires after" (1 hour to 30 days), stored inside the encrypted message and enforced on open, and an always-visible explanation that links can't self-destruct or be revoked without a server.
- Open view: paste or open a link, decrypt on the device after a click, fragment removed from the address bar, text shown as plain text, files offered as downloads with cleaned names.
- Tools: password and passphrase generator (EFF large wordlist, exact entropy), local password strength checker with crack-time estimates, SHA-1/256/384/512 hash generator for text and files with checksum compare, Base64/Base64URL/URL/hex encode-decode, UUID v4 generator, TOTP code viewer (Base32 or `otpauth://`).
- "How do I know?" page: how the encryption works, live count of requests to other websites and of requests carrying a fragment, the page's Content-Security-Policy, offline status, and Export / Import / Reset for settings.
- Privacy enforcement: strict production CSP (`connect-src 'self'`, `script-src 'self'`, `style-src 'self'`), `no-referrer`, no analytics, no visit counter, no cookies, no third-party runtime code; post-build checks in `scripts/check-dist.mjs`.
- Installable offline PWA with an "Install app" button that appears only when the browser can install the app (Add to Home Screen steps on iPhone/iPad).
- Branding: Sealed wax-seal logo and teal/brass palette in light and dark mode, favicon and PWA icons.
- Version in the footer; in-app Feedback menu (bug report / feature request GitHub issue forms pre-filled with version, view and browser only); `CONTRIBUTING.md`.
- Studio credit in the footer: Silverlight DevTech mark, "© 2026 Silverlight DevTech", "Noncommercial license" and "More apps" (https://lance6x5.github.io/) links; `author` and `copyright` meta tags; README License and Trademarks sections.
- `LICENSE.md`: PolyForm Noncommercial License 1.0.0 with the `Required Notice: Copyright 2026 Silverlight DevTech` line; `THIRD-PARTY-NOTICES.md` crediting the EFF wordlist (CC BY 3.0 US).
- Tests (Vitest): AES-GCM known-answer tests, round trips and tamper detection, PBKDF2 parameters and RFC 7914 vectors, link encoding, NIST SHA vectors, RFC 4226/6238 HOTP/TOTP vectors, RFC 4648 Base64/Base32 vectors, entropy maths, strength estimates, feedback URLs, settings, CSP and source checks.
- GitHub Pages deployment via GitHub Actions.

### Changed
- Licensed under the PolyForm Noncommercial License 1.0.0 from the first release.

[Unreleased]: https://github.com/lance6x5/secure-share/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/lance6x5/secure-share/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/lance6x5/secure-share/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/lance6x5/secure-share/releases/tag/v1.0.0
