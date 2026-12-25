# RTLGuard (`@mohmad-dev/rtlguard`)

[![CI](https://github.com/mohmad-dev/rtlguard/actions/workflows/ci.yml/badge.svg)](https://github.com/mohmad-dev/rtlguard/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/%40mohmad-dev%2Frtlguard)](https://www.npmjs.com/package/@mohmad-dev/rtlguard)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/mohmad-dev/rtlguard/blob/main/LICENSE)

Zero-dependency automated **RTL**, **CSS logical properties**, **safe bidi**, and **i18n/broken-text** checker for CI — built for **Next.js / React** and **Laravel / Inertia** codebases.

---

## Why RTLGuard?

Arabic and RTL regressions rarely fail unit tests — they silently ship to production:
- Physical CSS (`margin-left`, `text-align: right`) or Tailwind (`ml-4`, `pr-6`, `rounded-tl-lg`) breaks layouts in RTL.
- Missing `<html dir="...">` or hardcoded `dir="ltr"` flips entire pages backward.
- `<input type="tel">` / `<input type="email">` without `dir="ltr"` scrambles phone numbers and emails.
- Unsafe Unicode bidi overrides (`U+202E`) create Trojan Source risks or garbled strings.
- Corrupted UTF-8 mojibake (`Ø§Ù„...`), `U+FFFD`, Arabic Presentation Forms, missing locale keys, or mismatched `{name}` / `:attribute` placeholders break rendered UI copy.

RTLGuard catches all of these in **one zero-dependency CLI & TypeScript API** with GitHub Actions annotations and SARIF output.

---

## Quick Start

Run directly in any Next.js, React, or Laravel/Inertia repository:

```bash
npx @mohmad-dev/rtlguard
```

Or install as a dev dependency:

```bash
npm install -D @mohmad-dev/rtlguard
npx rtlguard --init
npx rtlguard
```

---

## Framework Support

| Stack | What RTLGuard Automatically Scans |
| --- | --- |
| **Next.js / React** | `.tsx`, `.jsx`, `.ts`, `.js`, `.css`, `.scss`, inline `style={{ ... }}`, Tailwind (`className`, `clsx`, `cn`, `twMerge`, `cva`), `app/layout.tsx` `<html>`, `messages/*.json`, `locales/<lang>/*.json`, `public/locales/<lang>/*.json` |
| **Laravel / Inertia** | `.blade.php`, `.vue`, `.tsx`, `.jsx`, `.css`, `.scss`, Tailwind `class="..."`, `resources/views/app.blade.php` `<html>`, `lang/en.json` ↔ `lang/ar.json`, `lang/en/*.json` ↔ `lang/ar/*.json`, `:param` placeholders |

---

## Rules (10 Built-in Rules)

| Rule ID | Category | Default | What It Catches |
| --- | --- | --- | --- |
| `logical/css-physical-property` | Logical CSS | `warning` | Physical CSS (`margin-left`, `padding-right`, `left`, `text-align: left`, etc.) & React inline styles (`marginLeft`), skipping `[dir="rtl"]` / `:dir(rtl)` blocks |
| `logical/tailwind-physical-class` | Logical CSS | `warning` | Physical Tailwind classes (`ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, `text-left`, `border-l`, `rounded-tl-*`, etc.) with exact logical replacements, skipping `rtl:` / `ltr:` variants; flags horizontal `space-x-*` and `divide-x-*` without their reverse companion |
| `bidi/unsafe-control-chars` | Bidi | `error` | Trojan Source overrides (`U+202D`, `U+202E`) and unbalanced embedding/isolate marks (`U+202A–U+202C`, `U+2066–U+2069`) |
| `bidi/missing-html-dir` | Bidi | `error` | `<html>` tags missing an explicit `dir` attribute (`dir="rtl" \| "ltr" \| {dir}`) |
| `bidi/hardcoded-ltr-on-rtl-context` | Bidi | `warning` | `unicode-bidi: bidi-override` in CSS or hardcoded `dir="ltr"` on `<html>`/`<body>`/`<main>` in files with RTL/Arabic context |
| `bidi/unisolated-mixed-interpolation` | Bidi | `warning` | `<input type="tel \| email \| url">` missing `dir="ltr"` |
| `i18n/mojibake-or-replacement-char` | i18n / Text | `error` | `U+FFFD` replacement characters, UTF-8-as-Latin-1 Arabic mojibake, and disconnected Arabic Presentation Forms (`U+FB50–U+FEFF`) |
| `i18n/missing-translation-keys` | i18n / Locales | `error` | Keys present in `baseLocale` (`en`) that are missing in RTL locale JSON files (`ar`, `he`, `fa`, `ur`) |
| `i18n/empty-or-untranslated-value` | i18n / Locales | `warning` | Empty values, `TODO`/`TBD`/`FIXME`/`???` markers, or verbatim untranslated English strings in RTL locale files |
| `i18n/broken-interpolation-placeholders` | i18n / Locales | `error` | Mismatched `{var}`, `{{var}}`, `%{var}`, or Laravel `:var` placeholders, plus unclosed braces |

---

## GitHub Actions CI

### Option 1: Zero-config `npx` in workflow

```yaml
name: RTLGuard

on: [push, pull_request]

jobs:
  rtlguard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npx --yes @mohmad-dev/rtlguard --format github
```

### Option 2: Composite GitHub Action

```yaml
- uses: actions/checkout@v4
- uses: mohmad-dev/rtlguard@v1
  with:
    path: '.'
    format: 'github'
    fail-on: 'error'
```

### Option 3: Upload SARIF to GitHub Code Scanning

```yaml
- run: npx --yes @mohmad-dev/rtlguard --format sarif > rtlguard.sarif || true
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: rtlguard.sarif
```

---

### Horizontal spacing and dividers

For Tailwind layouts using physical horizontal spacing and dividers, add the
matching reverse utility in the same class string so it flips in RTL:

```html
<!-- Before -->
<div class="space-x-4 divide-x-2">...</div>
<!-- After -->
<div class="space-x-4 rtl:space-x-reverse divide-x-2 rtl:divide-x-reverse">...</div>
```

The rule also accepts the unscoped reverse companion and ignores utilities
already scoped to `rtl:` or `ltr:`, as well as vertical spacing and dividers.

---

## CLI Options

```text
rtlguard [path] [options]

Options:
  --format <text|json|github|sarif>   Output format (default: text)
  --config <path>                     Path to rtlguard.config.json
  --base-locale <locale>              Base locale code (default: en)
  --rtl-locales <csv>                 Comma-separated RTL locales (default: ar,he,fa,ur)
  --fail-on <error|warning>           Minimum severity to exit non-zero (default: error)
  --max-warnings <n>                  Fail if warning count exceeds <n>
  --ignore <pattern>                  Additional ignore path/directory (repeatable)
  --disable <ruleId>                  Disable a rule (repeatable)
  --init                              Generate starter rtlguard.config.json
  -v, --version                       Print version
  -h, --help                          Print help
```

Exit codes: `0` (passed), `1` (violations exceeded threshold), `2` (invalid CLI arguments or config error).

---

## Configuration (`rtlguard.config.json`)

Generate a starter config with `npx rtlguard --init`:

```json
{
  "ignore": ["node_modules", ".next", "dist", "build", "vendor", "storage"],
  "baseLocale": "en",
  "rtlLocales": ["ar", "he", "fa", "ur"],
  "failOn": "error",
  "maxWarnings": 20,
  "rules": {
    "logical/css-physical-property": "warning",
    "logical/tailwind-physical-class": "warning",
    "bidi/missing-html-dir": "error"
  }
}
```

### Inline Suppressions

Suppress intentional edge cases on the same line or the next line (optionally scoped to specific rule IDs):

```css
.pin-left {
  margin-left: 8px; /* rtlguard-ignore logical/css-physical-property */
}
```

```tsx
{/* rtlguard-disable-next-line logical/tailwind-physical-class */}
<div className="ml-4">Fixed directional badge</div>
```

```blade
{{-- rtlguard-ignore bidi/missing-html-dir --}}
<html lang="en">
```

---

## Programmatic API

```ts
import { scanProject, scanFiles, formatReport } from '@mohmad-dev/rtlguard';

const result = scanProject({ rootDir: process.cwd() });
if (!result.passed) {
  console.error(formatReport(result, 'text'));
  process.exit(1);
}

// Or scan virtual files in-memory
const virtualResult = scanFiles([
  { path: 'app/layout.tsx', content: '<html lang="ar" dir="rtl"><body>Hi</body></html>' },
  { path: 'messages/en.json', content: '{"hello":"Hello {name}"}' },
  { path: 'messages/ar.json', content: '{"hello":"مرحباً {name}"}' },
]);
```

---

## License

MIT © [mohmad-dev](https://github.com/mohmad-dev)
