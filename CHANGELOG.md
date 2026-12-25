# Changelog

## v1.3.0 — 2026-12-25

- Scan Svelte/SvelteKit static `class` attributes and `class:` directives in `.svelte` files for physical Tailwind utilities. Thanks @StillnWater for this contribution in PR #6!
- Includes the 1.2.0 Vue template support by @StillnWater in PR #4, which had not yet been published to npm.

## v1.2.0 — 2026-12-25

- Scan Vue template class bindings (`class`, `:class`, `v-bind:class`) in `.vue` files for physical Tailwind utilities. Thanks @StillnWater for this contribution in PR #4!

## v1.1.0 — 2026-12-25

- Flag horizontal Tailwind utilities (`space-x`, `divide-x`, etc.) that are missing their RTL reverse companions, with regression tests. Thanks to @StillnWater for this contribution in PR #3!
