# Contributing to Sealed

Thanks for helping improve Sealed!

## Reporting bugs and requesting features

Use the **Feedback** menu in the app header, or open an issue directly with the
[bug report](https://github.com/lance6x5/secure-share/issues/new?template=bug_report.yml) or
[feature request](https://github.com/lance6x5/secure-share/issues/new?template=feature_request.yml)
form. **Never post a real sealed link, password, secret, hash or TOTP secret: issues are public.** If a
link fails to open, make a new test link with dummy text that shows the same problem.

## Triage flow

1. New issues are automatically labelled `triage` (plus `bug` or `enhancement`).
2. The maintainer reviews them, removes `triage` and relabels / prioritises (or closes with a reason).
3. Work happens on a branch, then a pull request whose description references `Fixes #N` so the issue
   closes automatically on merge.
4. Changes are recorded under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) and moved into a
   versioned section when released (see the Versioning section in the README).

## Ground rules for changes

- **Privacy is the product.** No analytics, no visit counter, no third-party scripts, no CDNs, no network
  requests. Do not loosen `connect-src 'self'` in `src/csp.js`.
- **Web Crypto only.** No third-party crypto libraries. Keep the AES-GCM, PBKDF2 and tamper tests green.
- **Link format:** links that work today must keep working. Changing the format means a new version
  prefix (`v2.`), keeping `v1` decoding, and a MAJOR release.
- Insert user-provided content as text only (`textContent` / `value`), never as HTML.

## Licensing of contributions

Sealed is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). By submitting a pull request, you agree that your contribution is licensed to Silverlight DevTech under the same terms, and that Silverlight DevTech may also offer it under its commercial licenses.

## Development

```bash
npm ci
npm test
npm run dev
```
