# Changelog

## v1.9.0 — 2026-12-26

- Scan Nunjucks static `class` attributes in `.njk` templates for physical Tailwind utilities (report-only). Thanks @StillnWater for this contribution in PR #19, closing #18!

## v1.8.0 — 2026-12-26

- Scan Twig static `class` attributes in `.twig` templates for physical Tailwind utilities (report-only). Thanks @aliraza254 for this contribution in PR #17!

## v1.7.0 — 2026-12-26

- Scan Handlebars static `class` attributes in `.hbs` templates for physical Tailwind utilities (report-only). Thanks @IrisBud for this contribution in PR #15!

## v1.6.0 — 2026-12-26

- Scan Rails ERB static `class` attributes in `.erb`/`.html.erb` templates for physical Tailwind utilities, with suggestions parity with HTML (report-only; no global `--fix`). Thanks @StillnWater for this contribution in PR #13!

## v1.5.0 — 2026-12-25

- Scan MDX static `className`/`class` attributes in `.mdx` files for physical Tailwind utilities, with suggestions parity with HTML/JSX (report-only; no global `--fix`). Fenced code blocks, inline code, and dynamic `className={...}` expressions are skipped. Thanks @aaqilmohamedkt for this contribution in PR #11!

## v1.4.0 — 2026-12-25

- Scan Astro static `class`/`class:list` attributes in `.astro` files for physical Tailwind utilities, with suggestions parity with HTML (report-only; no global `--fix`). Thanks @StillnWater for this contribution in PR #8 — their fourth merged contribution to rtlguard!
- Thanks also to @MikeiasYuri for the parallel implementation and review effort on the same issue in PR #9.

## v1.3.0 — 2026-12-25

- Scan Svelte/SvelteKit static `class` attributes and `class:` directives in `.svelte` files for physical Tailwind utilities. Thanks @StillnWater for this contribution in PR #6!
- Includes the 1.2.0 Vue template support by @StillnWater in PR #4, which had not yet been published to npm.

## v1.2.0 — 2026-12-25

- Scan Vue template class bindings (`class`, `:class`, `v-bind:class`) in `.vue` files for physical Tailwind utilities. Thanks @StillnWater for this contribution in PR #4!

## v1.1.0 — 2026-12-25

- Flag horizontal Tailwind utilities (`space-x`, `divide-x`, etc.) that are missing their RTL reverse companions, with regression tests. Thanks to @StillnWater for this contribution in PR #3!
