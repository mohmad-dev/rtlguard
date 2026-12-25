# Contributing to RTLGuard

Thanks for helping improve RTLGuard! Contributions in English or Arabic
are both welcome — issues, docs, tests, and code alike.

RTLGuard is a zero-dependency RTL / CSS logical-properties / bidi / i18n
checker for Next.js/React and Laravel/Inertia. Real-world RTL breakage
you have actually hit (a class that flipped wrong, a bidi edge case, a
framework we scan poorly) is the most valuable thing you can bring.

## Getting started

```bash
git clone https://github.com/mohmad-dev/rtlguard.git
cd rtlguard
npm install
npm test        # vitest suite
npm run build   # tsup ESM + CJS + types into dist/
```

Node.js 18+ is required. There are no runtime dependencies — please keep
it that way; a new dependency needs a strong justification in the PR.

## Picking something to work on

- Issues labeled [`good first issue`](https://github.com/mohmad-dev/rtlguard/labels/good%20first%20issue)
  are scoped, self-contained, and include acceptance criteria.
- [`help wanted`](https://github.com/mohmad-dev/rtlguard/labels/help%20wanted)
  issues are bigger and benefit from a quick design comment first.
- Comment on the issue before starting so work is not duplicated.
  Draft PRs are welcome — say what is still missing.

## Making a change

1. Fork, branch from `main`, keep the change focused on one thing.
2. Match the existing style: TypeScript, rules under `src/rules/`,
   diagnostics keep the existing shape (`ruleId`, severity, line/column,
   snippet, suggestion).
3. Add or update tests in `tests/` following the existing style —
   a new rule or check needs both a flagged case and a clean case.
4. Run `npm test` and `npm run build`; both must pass.
5. Update the README rule table when you add or change a check,
   with a before/after example.

## Reporting a false positive / missed case

Open an issue with the smallest snippet that reproduces it (the class
string or template fragment), what RTLGuard reported, and what you
expected. That snippet usually becomes the regression test.

## Pull requests

- One logical change per PR; describe the why, not just the what.
- Paste the test command output in the PR description.
- Reviews aim to be friendly and specific. Small fixes may be pushed
  to your branch with your permission, or requested as changes.

By contributing you agree your work is licensed under the project's
MIT license.
