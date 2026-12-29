# RTLGuard (`@mohmad-dev/rtlguard`)

[![CI](https://github.com/mohmad-dev/rtlguard/actions/workflows/ci.yml/badge.svg)](https://github.com/mohmad-dev/rtlguard/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/%40mohmad-dev%2Frtlguard)](https://www.npmjs.com/package/@mohmad-dev/rtlguard)
[![Node >=18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/mohmad-dev/rtlguard/blob/main/LICENSE)

Zero-dependency automated **RTL**, **CSS logical properties**, **safe bidi**, and **i18n/broken-text** checker for CI — built for **Next.js / React**, **Laravel / Inertia**, **Vue / Nuxt**, **Svelte / SvelteKit**, **Astro** / **MDX**, **Rails / ERB**, **Handlebars**, **Twig**, **Nunjucks**, **Jinja2**, **Liquid**, **EJS**, **Pug**, **Phoenix / HEEx**, and **ASP.NET Razor** codebases.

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

Run directly in any Next.js, React, Laravel/Inertia, Vue/Nuxt, Svelte/SvelteKit, Astro, or Rails repository:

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

## Demo (real output)

The repo ships a small intentionally-broken project in [`examples/demo`](examples/demo). This is the unedited output of `node dist/cli.js examples/demo` (exit code `1`):

```text
app/contact.tsx
  1:30  warn   [bidi/unisolated-mixed-interpolation] <input type="tel"> is missing `dir="ltr"` (phone/email/URL inputs scramble in RTL without explicit LTR direction).
           fix: Add `dir="ltr"` to <input type="tel"> (and use `text-start` or `rtl:text-right` if right alignment is desired).

app/layout.tsx
  3:5  error  [bidi/missing-html-dir] Root <html> element is missing a `dir` attribute (`dir="rtl" | "ltr" | {dir}`).
           fix: Add an explicit `dir` attribute to <html> (e.g. `dir={locale === "ar" ? "rtl" : "ltr"}` or `dir="{{ app()->getLocale() === 'ar' ? 'rtl' : 'ltr' }}"`).
  4:29  warn   [logical/tailwind-physical-class] Physical Tailwind utility "ml-4" does not flip automatically in RTL.
           fix: Replace "ml-4" with logical utility "ms-4".
  4:34  warn   [logical/tailwind-physical-class] Physical Tailwind utility "text-left" does not flip automatically in RTL.
           fix: Replace "text-left" with logical utility "text-start".

messages/ar.json
  1:1  error  [i18n/missing-translation-keys] Missing translation key "bye" for RTL locale "ar" (defined in messages/en.json).
           fix: Add "bye" translated into "ar".
  2:1  error  [i18n/broken-interpolation-placeholders] Interpolation placeholder mismatch for key "hello": expected [{name}], found [{user}].
           fix: Keep placeholders identical to messages/en.json: {name}.

styles.css
  2:3  warn   [logical/css-physical-property] Physical CSS property "margin-left" does not flip automatically in RTL.
           fix: Replace "margin-left" with logical property "margin-inline-start".
  3:3  warn   [logical/css-physical-property] Physical CSS value "text-align: right" is direction-dependent.
           fix: Use "text-align: end" for automatic RTL/LTR adaptation.

RTLGuard summary: 3 error(s), 5 warning(s) across 5 file(s) and 1 locale pair(s) (8ms).
```

Reproduce it yourself:

```bash
git clone https://github.com/mohmad-dev/rtlguard && cd rtlguard
npm ci && npm run build
node dist/cli.js examples/demo
```

---

## Framework Support

| Stack | What RTLGuard Automatically Scans |
| --- | --- |
| **Next.js / React** | `.tsx`, `.jsx`, `.ts`, `.js`, `.css`, `.scss`, inline `style={{ ... }}`, Tailwind (`className`, `clsx`, `cn`, `twMerge`, `cva`), `app/layout.tsx` `<html>`, `messages/*.json`, `locales/<lang>/*.json`, `public/locales/<lang>/*.json` |
| **Laravel / Inertia** | `.blade.php`, `.vue`, `.tsx`, `.jsx`, `.css`, `.scss`, Tailwind `class="..."`, `resources/views/app.blade.php` `<html>`, `lang/en.json` ↔ `lang/ar.json`, `lang/en/*.json` ↔ `lang/ar/*.json`, `:param` placeholders |
| **Vue / Nuxt** | `.vue` single-file components, including template `class`, `:class`, and `v-bind:class` literal strings, arrays and quoted object keys; existing JSON locale layouts and standalone styles |
| **Svelte / SvelteKit** | `.svelte` components, including static `class` attributes and `class:` directive names; existing JSON locale layouts and standalone styles |
| **Astro** | `.astro` components, including static quoted `class` attributes; existing JSON locale layouts and standalone styles |
| **Handlebars** | `.hbs` templates with fully static quoted `class` attributes (report only) |
| **Twig** | `.twig` templates (including `.html.twig`) with fully static quoted `class` attributes (report only) |
| **Jinja2** | `.jinja` and `.j2` templates (including `.html.jinja` and `.html.j2`) with fully static quoted `class` attributes (report only) |
| **Nunjucks / Eleventy** | `.njk` templates (including `.html.njk`) with fully static quoted `class` attributes (report only) |
| **Liquid / Shopify / Jekyll** | `.liquid` templates with fully static quoted `class` attributes (report only) |
| **EJS / Express** | `.ejs` templates with fully static quoted `class` attributes (report only) |
| **Pug / Express** | `.pug` templates with static class shorthand and quoted `class` attributes (report only) |
| **ASP.NET Razor** | `.cshtml` templates with fully static quoted `class` attributes (report only) |
| **Phoenix LiveView** | `.heex` templates (including `.html.heex`) with fully static quoted `class` attributes on HTML tags and `<.component>` calls (report only) |
| **Rails / ERB** | `.erb` templates (including `.html.erb`), with static quoted `class` attributes; existing standalone styles |

### Vue / Nuxt example

Run `npx rtlguard` from your project's root. Vue single-file components are
scanned by default (generated `.nuxt` directories are ignored).

```vue
<template>
  <!-- Before -->
  <div class="ml-4" :class="['pl-2', { 'text-left': active }]" />
  <!-- After -->
  <div class="ms-4" :class="['ps-2', { 'text-start': active }]" />
</template>
```

The checker reports source-file locations for static template classes and
statically readable bindings. It does not evaluate computed values, arbitrary
JavaScript expressions, escaped class strings or preprocessed templates.

### Svelte / SvelteKit example

Run `npx rtlguard` from your project's root. Svelte components are scanned by
default (generated `.svelte-kit` directories are ignored).

```svelte
<!-- Before -->
<div class="ml-4" class:text-left={active}>Content</div>
<!-- After -->
<div class="ms-4" class:text-start={active}>Content</div>
```

The checker reports source-file locations for static class attributes and
directive names, without evaluating directive conditions or dynamic class
attribute values. Script/style blocks and comments are not scanned for
Tailwind template classes.

### Astro example

Run `npx rtlguard` from your project's root. Astro components are scanned by
default (generated `.astro` directories are ignored).

```astro
<!-- Before -->
<div class="ml-4 text-left">Content</div>
<!-- After -->
<div class="ms-4 text-start">Content</div>
```

The checker reports the same logical Tailwind suggestions as for HTML, with
source-file locations. It skips dynamic expressions (`class={...}` and
`class:list={...}`), frontmatter, script/style blocks and comments when
extracting template classes. No JavaScript is evaluated or files rewritten.

### Handlebars example

Run `npx rtlguard` from your project root to scan `.hbs` files.

```hbs
<div class="ml-4 text-left">{{title}}</div>
<div class="ml-4 {{extra}}">{{title}}</div>
```

For the first line, replace `ml-4 text-left` with `ms-4 text-start`. The second class attribute is skipped
entirely because it contains an expression. Templates are never rewritten.

### Twig example

Run `npx rtlguard` from your project root to scan `.twig` files (including `.html.twig`).

```twig
<div class="ml-4 text-left">{{ title }}</div>
<div class="ml-4 {{ extra }}">{{ title }}</div>
```

For the first line, replace `ml-4 text-left` with `ms-4 text-start`. The second class attribute is skipped
entirely because it contains a Twig expression. Templates are never rewritten.

### Nunjucks / Eleventy example

Run `npx rtlguard` from your project root to scan `.njk` files.

```njk
<div class="ml-4 text-left">{{ title }}</div>
<div class="ml-4 {{ extra }}">{{ title }}</div>
```

For the first line, replace `ml-4 text-left` with `ms-4 text-start`. The second class attribute is skipped
entirely because it contains a Nunjucks expression. Template expressions,
statements and comments are masked; templates are never rewritten.

### Jinja2 example

Run `npx rtlguard` from your project root to scan `.jinja` and `.j2` files, including `.html.jinja` and `.html.j2`.

```jinja
<div class="ml-4 text-left">{{ title }}</div>
<div class="ml-4 {{ extra }}">{{ title }}</div>
```

For the first line, RTLGuard suggests replacing `ml-4 text-left` with `ms-4 text-start`.
It skips the entire second class attribute because it contains an expression.
Templates are never rewritten.

### Liquid example

Run `npx rtlguard` from your project root to scan `.liquid` files, such as Shopify theme sections and Jekyll layouts.

```liquid
<div class="ml-4 text-left">{{ section.settings.title }}</div>
<div class="ml-4 {{ extra }}">{{ section.settings.title }}</div>
```

For the first line, RTLGuard suggests replacing `ml-4 text-left` with `ms-4 text-start`.
It skips the entire second class attribute because it contains an expression.
`{% comment %}` blocks are masked, and templates are never rewritten.

### EJS example

Run `npx rtlguard` from your project root to scan `.ejs` files, such as Express views and partials.

```ejs
<div class="ml-4 text-left"><%= user.name %></div>
<div class="ml-4 <%= extra %>"><%= user.name %></div>
```

For the first line, RTLGuard suggests replacing `ml-4 text-left` with `ms-4 text-start`.
It skips the entire second class attribute because it contains an EJS tag (`<% %>`, `<%= %>` or `<%- %>`).
`<%# %>` comments are masked, and templates are never rewritten.

### Pug example

Run `npx rtlguard` from your project root to scan `.pug` views and partials.

```pug
div.ml-4.text-left
div(class="mr-2 text-right")
div(class=classes)
div(class="ml-4 #{extra}")
```

RTLGuard suggests logical replacements for the first two lines at their original
source positions. Dynamic class expressions and interpolated values are skipped.
Pug templates are report-only and are never rewritten.

### Phoenix LiveView (HEEx) example

Run `npx rtlguard` from your project root to scan `.heex` templates (including `.html.heex`).

```heex
<div class="ml-4 text-left">{@title}</div>
<.link navigate={~p"/"} class="mr-2 text-right">Home</.link>
<div class={["ml-4", @active && "pr-2"]}>{@title}</div>
<div class="ml-4 <%= @extra %>">{@title}</div>
```

RTLGuard suggests logical replacements for the first two lines. The last two class attributes are skipped
entirely because they hold a `{...}` expression or an EEx tag. `<%!-- --%>` comments are masked, and
templates are never rewritten.

### ASP.NET Razor example

Run `npx rtlguard` from your project root to scan `.cshtml` views and pages.

```cshtml
<div class="ml-4 text-left">@Model.Name</div>
<div class="ml-4 @Model.CssClass">@Model.Name</div>
```

For the first line, RTLGuard suggests replacing `ml-4 text-left` with `ms-4 text-start`.
It skips the entire second class attribute because it contains a Razor expression.
Razor comments and explicit expressions are masked, and templates are never rewritten.

### Rails / ERB example

Run `npx rtlguard` from your project's root. Rails ERB templates are
discovered by default.

```erb
<!-- Before -->
<div class="ml-4 <%= extra_classes %> text-left">Content</div>
<!-- After -->
<div class="ms-4 <%= extra_classes %> text-start">Content</div>
```

The checker reports static Tailwind classes at their source-file locations.
Ruby expressions inside quoted class attributes and ERB comments are skipped.
Only standalone static class names are checked; class names containing
interpolated Ruby and dynamic Rails helper calls are not evaluated.
No Ruby is executed or files rewritten.

---

## Rules (10 Built-in Rules)

| Rule ID | Category | Default | What It Catches |
| --- | --- | --- | --- |
| `logical/css-physical-property` | Logical CSS | `warning` | Physical CSS (`margin-left`, `padding-right`, `left`, `text-align: left`, etc.) & React inline styles (`marginLeft`), skipping `[dir="rtl"]` / `:dir(rtl)` blocks |
| `logical/tailwind-physical-class` | Logical CSS | `warning` | Physical Tailwind classes (`ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, `text-left`, `border-l`, `rounded-tl-*`, etc.) with exact logical replacements, skipping `rtl:` / `ltr:` variants; flags horizontal `space-x-*` and `divide-x-*` without their reverse companion; supports static Vue bindings, Svelte class attributes/directives and quoted Astro, ERB, Handlebars, Twig, Nunjucks, Jinja2, Liquid, EJS, Razor and HEEx classes, plus static Pug shorthand and quoted class attributes |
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

## Limitations

- RTLGuard is a **static, pattern-based checker**. It does not render pages, so it cannot catch every visual RTL bug; treat it as a CI safety net alongside visual review.
- Locale checks compare `baseLocale` (default `en`) against the configured RTL locales (default `ar,he,fa,ur`) using the file layouts listed under *Framework Support*; other i18n layouts are not scanned.
- The "untranslated value" check is a heuristic and may need `rtlguard-ignore` suppressions for brand names or technical terms.
- Physical CSS/Tailwind findings are `warning`s by default because some directional styling is intentional.

---

## Development

```bash
npm ci
npm run typecheck
npm test
npm run build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the contribution workflow.

---

## Related packages

- [`@mohmad-dev/bidi-guard`](https://www.npmjs.com/package/@mohmad-dev/bidi-guard) — Arabic i18n & bidi QA for CI: locale drift, CLDR plurals, digit mix-ups
- [`@mohmad-dev/arabic-helpers-js`](https://www.npmjs.com/package/@mohmad-dev/arabic-helpers-js) — Arabic text & Egyptian/Saudi data helpers: phones, dates, slugs, EGP money, plurals
- [`@mohmad-dev/egypt-id-js`](https://www.npmjs.com/package/@mohmad-dev/egypt-id-js) — parse & validate 14-digit Egyptian National IDs (الرقم القومي)
- [`@mohmad-dev/shipproof`](https://www.npmjs.com/package/@mohmad-dev/shipproof) — pre-ship release gate: secret/manifest/CI audit with a verifiable proof receipt
- [`@mohmad-dev/webhook-verify`](https://www.npmjs.com/package/@mohmad-dev/webhook-verify) — webhook signature verification for Stripe, GitHub, Shopify, Slack & more (Edge-ready)

## License

MIT © [mohmad-dev](https://github.com/mohmad-dev)
