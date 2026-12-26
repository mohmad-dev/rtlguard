import { describe, expect, it } from 'vitest';
import { scanContent } from '../src/index.js';

describe('logical/tailwind-physical-class', () => {
  it('flags physical Tailwind classes in Next.js TSX and clsx/cn helpers', () => {
    const tsx = `
export function Sidebar({ active }: { active: boolean }) {
  return (
    <aside className={cn('ml-4 md:pr-6 border-l rounded-tl-lg text-left', active && '-mr-2')}>
      <div className="pl-2 right-0 float-right">Menu</div>
    </aside>
  );
}
`;
    const diags = scanContent('app/components/Sidebar.tsx', tsx);
    const messages = diags.map((d) => d.suggestion);
    expect(messages).toContain('Replace "ml-4" with logical utility "ms-4".');
    expect(messages).toContain('Replace "md:pr-6" with logical utility "md:pe-6".');
    expect(messages).toContain('Replace "border-l" with logical utility "border-s".');
    expect(messages).toContain('Replace "rounded-tl-lg" with logical utility "rounded-ss-lg".');
    expect(messages).toContain('Replace "text-left" with logical utility "text-start".');
    expect(messages).toContain('Replace "-mr-2" with logical utility "-me-2".');
    expect(messages).toContain('Replace "pl-2" with logical utility "ps-2".');
    expect(messages).toContain('Replace "right-0" with logical utility "end-0".');
    expect(messages).toContain('Replace "float-right" with logical utility "float-end".');
  });

  it('flags physical Tailwind classes in Laravel Blade templates', () => {
    const blade = `
<div class="mr-3 pl-4 border-r-2 text-right">
  <span>مرحبا</span>
</div>
`;
    const diags = scanContent('resources/views/dashboard.blade.php', blade);
    expect(diags).toHaveLength(4);
    expect(diags.map((d) => d.suggestion)).toEqual([
      'Replace "mr-3" with logical utility "me-3".',
      'Replace "pl-4" with logical utility "ps-4".',
      'Replace "border-r-2" with logical utility "border-e-2".',
      'Replace "text-right" with logical utility "text-end".',
    ]);
  });

  it('ignores logical Tailwind utilities and rtl:/ltr: directional variants', () => {
    const tsx = `
export function Card() {
  return (
    <div className="ms-4 me-2 ps-3 pe-6 start-0 end-4 text-start border-s rounded-ss-md rtl:ml-2 ltr:mr-2">
      Content
    </div>
  );
}
`;
    const diags = scanContent('src/Card.tsx', tsx);
    expect(diags).toEqual([]);
  });

  it('flags horizontal spacing and division without reverse companions', () => {
    const tsx = '<div className="space-x-4 divide-x-2 space-y-4 divide-y-2" />';
    const diags = scanContent('src/Card.tsx', tsx);
    expect(diags).toHaveLength(2);
    expect(diags.map((d) => d.suggestion)).toEqual([
      'Add "rtl:space-x-reverse" alongside "space-x-4".',
      'Add "rtl:divide-x-reverse" alongside "divide-x-2".',
    ]);
    expect(diags[0]).toMatchObject({
      ruleId: 'logical/tailwind-physical-class', severity: 'warning',
      category: 'logical', line: 1, column: tsx.indexOf('space-x-4') + 1,
      snippet: tsx,
    });
  });

  it('recognizes companions in either order and only for the same utility family', () => {
    const tsx = '<div className="space-x-reverse space-x-4 divide-x-2 rtl:divide-x-reverse" />';
    expect(scanContent('src/Card.tsx', tsx)).toEqual([]);
    const mixed = '<div className="space-x-4 divide-x-reverse" />';
    const diags = scanContent('src/Card.tsx', mixed);
    expect(diags).toHaveLength(1);
    expect(diags[0]?.suggestion).toBe('Add "rtl:space-x-reverse" alongside "space-x-4".');
  });

  it('ignores directional scopes, vertical utilities and reverse tokens alone', () => {
    const tsx = '<div className="rtl:space-x-4 ltr:divide-x-2 md:rtl:space-x-3 space-y-4 divide-y-2 space-x-reverse divide-x-reverse" />';
    expect(scanContent('src/Card.tsx', tsx)).toEqual([]);
  });

  it('detects reverse companions in helper and template literal segments', () => {
    const tsx = [
      '<div className={clsx("space-x-4 divide-x-2 rtl:divide-x-reverse", active && "space-x-reverse")} />',
      '<div className={`divide-x-4 space-x-2 rtl:space-x-reverse`} />',
    ].join('\n');
    const diags = scanContent('src/Card.tsx', tsx);
    expect(diags.map((d) => d.suggestion)).toEqual([
      'Add "rtl:space-x-reverse" alongside "space-x-4".',
      'Add "rtl:divide-x-reverse" alongside "divide-x-4".',
    ]);
    expect(diags.map((d) => d.line)).toEqual([1, 2]);
  });

  it('preserves variants and requires the companion at a matching scope', () => {
    const tsx = '<div className="md:space-x-4 hover:space-x-reverse divide-x md:divide-x-2 md:rtl:divide-x-reverse" />';
    const diags = scanContent('src/Card.tsx', tsx);
    expect(diags.map((d) => d.suggestion)).toEqual([
      'Add "md:rtl:space-x-reverse" alongside "md:space-x-4".',
      'Add "rtl:divide-x-reverse" alongside "divide-x".',
    ]);
  });

  it('scans Vue template classes and static bindings with exact locations', () => {
    const vue = [
      '<template>',
      '  <div class="ml-4 ms-2" :class="\'pl-2 text-start\'" />',
      '  <div v-bind:class="[\'left-0\', { \'text-left\': active, \'ps-2\': true }]" />',
      '  <div :class="{ \'md:pr-6\': enabled, \'rtl:ml-3\': flag }" />',
      '</template>',
    ].join('\n');
    const diags = scanContent('components/Menu.vue', vue);
    expect(diags.map((d) => [d.line, d.column, d.suggestion])).toEqual([
      [2, vue.split('\n')[1]!.indexOf('ml-4') + 1, 'Replace "ml-4" with logical utility "ms-4".'],
      [2, vue.split('\n')[1]!.indexOf('pl-2') + 1, 'Replace "pl-2" with logical utility "ps-2".'],
      [3, vue.split('\n')[2]!.indexOf('left-0') + 1, 'Replace "left-0" with logical utility "start-0".'],
      [3, vue.split('\n')[2]!.indexOf('text-left') + 1, 'Replace "text-left" with logical utility "text-start".'],
      [4, vue.split('\n')[3]!.indexOf('md:pr-6') + 1, 'Replace "md:pr-6" with logical utility "md:pe-6".'],
    ]);
  });

  it('ignores non-class attributes, comments, scripts and dynamic binding values in Vue', () => {
    const vue = [
      '<template>',
      '  <!-- <div class="ml-8" /> -->',
      '  <div data-class="pr-5" :title="\'text-left\'" :class="classes" />',
      '  <div :class="{ \'ms-2\': mode === \'text-left\' }" />',
      '  <div :class="\'ml-\' + size" />',
      '  <div class="ms-4" :class="[\'ps-2\', { \'text-start\': active }]" />',
      '</template>',
      '<script setup>const html = \'<div class="ml-9" />\';</script>',
      '<style>.x::before { content: \'class="mr-3"\'; }</style>',
    ].join('\n');
    expect(scanContent('components/Menu.vue', vue)).toEqual([]);
  });

  it('supports nested template bindings and skips strings inside conditions', () => {
    const vue = [
      '<template>',
      '  <template v-if="ready">',
      '    <div :class="[\'space-x-4 rtl:space-x-reverse\',',
      '      { \'border-l\': check(\'a,b\', [1, 2]), \'ps-2\': true },',
      '      [\'right-0\', dynamicClass]]" />',
      '  </template>',
      '  <div class="text-right" />',
      '</template>',
    ].join('\n');
    expect(scanContent('components/Menu.vue', vue).map((d) => d.suggestion)).toEqual([
      'Replace "border-l" with logical utility "border-s".',
      'Replace "right-0" with logical utility "end-0".',
      'Replace "text-right" with logical utility "text-end".',
    ]);
  });

  it('scans Svelte static classes and class directives with exact locations', () => {
    const lines = [
      '<section class="ml-4 ms-2 rtl:pr-3">',
      "  <div class='text-left' class:pr-6={count > 1} />",
      '  <div class:ml-4={ready} class:ms-4={ready} />',
      '  <div',
      '    class="space-x-2 rtl:space-x-reverse"',
      '    class:border-l={enabled}',
      '  />',
      '</section>',
    ];
    const diags = scanContent('components/Menu.svelte', lines.join('\n'));
    expect(diags.map((d) => [d.file, d.line, d.column, d.suggestion])).toEqual([
      ['components/Menu.svelte', 1, lines[0]!.indexOf('ml-4') + 1, 'Replace "ml-4" with logical utility "ms-4".'],
      ['components/Menu.svelte', 2, lines[1]!.indexOf('text-left') + 1, 'Replace "text-left" with logical utility "text-start".'],
      ['components/Menu.svelte', 2, lines[1]!.indexOf('pr-6') + 1, 'Replace "pr-6" with logical utility "pe-6".'],
      ['components/Menu.svelte', 3, lines[2]!.indexOf('ml-4') + 1, 'Replace "ml-4" with logical utility "ms-4".'],
      ['components/Menu.svelte', 6, lines[5]!.indexOf('border-l') + 1, 'Replace "border-l" with logical utility "border-s".'],
    ]);
  });

  it('ignores logical Svelte classes and dynamic expressions outside statically readable names', () => {
    const svelte = [
      '<script>const html = \'<div class="ml-9" />\';</script>',
      '<style>.x::before { content: \'class="mr-3"\'; }</style>',
      '<!-- <div class="ml-8" class:pr-4={true} /> -->',
      '<div data-class="pr-5" title=\'class="text-left"\' class:ms-4={ready} />',
      '<div class={active ? "ml-2" : "pr-3"} />',
      '<div class="ml-{size} {active ? "text-left" : ""}" />',
      '<div data-value={{ html: \'<div class="pl-4" />\' }} {...props} class="text-start" />',
      '{@html \'<span class="ml-4">Text</span>\'}',
      '{@html `outer ${`<div class="mr-7">${label}</div>`}`}',
      '<div class="ms-4 ps-2 rtl:ml-3" class:me-4={value > 0} />',
    ].join('\n');
    expect(scanContent('components/Menu.svelte', svelte)).toEqual([]);
  });

  it('continues scanning after Svelte control blocks and nested expressions', () => {
    const svelte = [
      '{#if count > 0}',
      '  <div data-value={{ label: "}", nested: { key: ">" } }}',
      '    class:pr-2={check(/* } */ count) && count > 1}',
      '    class=ml-4/>',
      '{/if}',
      '  <div class="text-right" />',
    ].join('\r\n');
    expect(scanContent('components/Menu.svelte', svelte).map((d) => [d.line, d.suggestion])).toEqual([
      [3, 'Replace "pr-2" with logical utility "pe-2".'],
      [4, 'Replace "ml-4" with logical utility "ms-4".'],
      [6, 'Replace "text-right" with logical utility "text-end".'],
    ]);
  });

  it('scans only static quoted Astro classes with exact source locations', () => {
    const lines = [
      '---',
      'const example = \'<div class="mr-9" />\';',
      '---',
      '<main class="ml-4 text-left rtl:pr-2">',
      "  <Card class='pl-2 ms-4' title='class=\"right-0\"' />",
      '  <div',
      '    class="space-x-2 rtl:space-x-reverse',
      '           md:pr-6"',
      '  />',
      '</main>',
    ];
    const diags = scanContent('src/pages/index.astro', lines.join('\r\n'));
    expect(diags.map((d) => [d.file, d.line, d.column, d.suggestion])).toEqual([
      ['src/pages/index.astro', 4, lines[3]!.indexOf('ml-4') + 1, 'Replace "ml-4" with logical utility "ms-4".'],
      ['src/pages/index.astro', 4, lines[3]!.indexOf('text-left') + 1, 'Replace "text-left" with logical utility "text-start".'],
      ['src/pages/index.astro', 5, lines[4]!.indexOf('pl-2') + 1, 'Replace "pl-2" with logical utility "ps-2".'],
      ['src/pages/index.astro', 8, lines[7]!.indexOf('md:pr-6') + 1, 'Replace "md:pr-6" with logical utility "md:pe-6".'],
    ]);
  });

  it('ignores Astro class expressions, class:list, non-class attributes and non-markup sections', () => {
    const astro = [
      '---',
      'const physical = "ml-4";',
      'const sample = \'<div class="text-left" />\';',
      '---',
      '<!-- <div class="ml-8" /> -->',
      '<script>const html = \'<div class="ml-9" />\';</script>',
      '<style>.x::before { content: \'class="mr-3"\'; }</style>',
      '<div data-class="pr-5" title=\'class="text-left"\' class="ms-4" />',
      '<div class:list={["ml-4", ready && "pr-3"]} />',
      '<div class={ready ? "text-left" : "mr-2"} />',
      '<div class=ml-4 />',
      '<div data-value={{ html: \'<div class="pl-4" />\' }} {...props} class="text-start" />',
      '{items.map(item => <div class="ml-5">{item.label}</div>)}',
      '<div class="ps-2 pe-4 rtl:ml-3" />',
    ].join('\n');
    expect(scanContent('src/pages/index.astro', astro)).toEqual([]);
  });

  it('continues scanning after Astro expressions and preserves literal quoted braces', () => {
    const lines = [
      '<div data-value={{ label: "}", nested: { key: ">" } }} class:list={["ml-8"]}',
      '  class="ml-4 before:content-[\'{}\']" />',
      '{ready && <div class="pl-7" />}',
      '<div class="text-right" />',
    ];
    expect(scanContent('src/pages/index.astro', lines.join('\n')).map((d) => [d.line, d.column, d.suggestion])).toEqual([
      [2, lines[1]!.indexOf('ml-4') + 1, 'Replace "ml-4" with logical utility "ms-4".'],
      [4, lines[3]!.indexOf('text-right') + 1, 'Replace "text-right" with logical utility "text-end".'],
    ]);
  });

  it('does not mistake braces in Astro regex literals for the end of dynamic expressions', () => {
    const lines = [
      '{/}/.test(value) && \'<div class="ml-7" />\'}',
      '<div class={/{/.test(value) ? "pl-8" : "pr-8"} />',
      '<div class:list={[/[{}]/.test(value) ? "text-left" : ""]} />',
      '<div class={count / 2 > 1 ? "mr-3" : ""} />',
      '<div class="mr-2" />',
    ];
    expect(scanContent('src/pages/index.astro', lines.join('\n')).map((d) => [d.line, d.suggestion])).toEqual([
      [5, 'Replace "mr-2" with logical utility "me-2".'],
    ]);
  });

  it('scans static ERB classes around Ruby interpolation with exact source locations', () => {
    const lines = [
      '<div class="ml-4 <%= extra_classes("pr-9 > mr-8") %> text-left">',
      "  <span class='pl-2 ms-4' />",
      '  <div class="space-x-2 <%= extra %> rtl:space-x-reverse',
      '              md:pr-6" />',
      '  <p class="<%= selected ? \'ml-5\' : \'mr-5\' %> border-l" />',
      '</div>',
    ];
    const path = 'app/views/dashboard.html.erb';
    const diags = scanContent(path, lines.join('\r\n'));
    expect(diags.map((d) => [d.file, d.line, d.column, d.snippet, d.suggestion])).toEqual([
      [path, 1, lines[0]!.indexOf('ml-4') + 1, lines[0]!.trim(), 'Replace "ml-4" with logical utility "ms-4".'],
      [path, 1, lines[0]!.indexOf('text-left') + 1, lines[0]!.trim(), 'Replace "text-left" with logical utility "text-start".'],
      [path, 2, lines[1]!.indexOf('pl-2') + 1, lines[1]!.trim(), 'Replace "pl-2" with logical utility "ps-2".'],
      [path, 4, lines[3]!.indexOf('md:pr-6') + 1, lines[3]!.trim(), 'Replace "md:pr-6" with logical utility "md:pe-6".'],
      [path, 5, lines[4]!.indexOf('border-l') + 1, lines[4]!.trim(), 'Replace "border-l" with logical utility "border-s".'],
    ]);
  });

  it('skips ERB comments, Ruby, dynamic tokens and non-class attributes', () => {
    const erb = [
      '<%# Multi-line comment',
      '    <div class="ml-8" /> <html> <input type="tel"> %>',
      '<% sample = \'<div class="mr-9" />\' %>',
      '<%= link_to "Example", "/", class: "pl-3" %>',
      '<!-- <div class="ml-8" /> -->',
      '<script>const html = \'<div class="mr-9" />\';</script>',
      '<style>.x::before { content: \'class="pl-3"\'; }</style>',
      '<div data-class="pr-5" title=\'class="text-left"\' className="mr-5" class="ms-4" />',
      '<div class=<%= classes %> />',
      '<div class=ml-4 />',
      '<div class="ml-<%= size %> mr-4<%= suffix %> <%= prefix %>pr-6" />',
      '<div class="<%= \'text-left\' %> ms-2 ps-3 rtl:mr-4 ltr:pl-4 text-end" />',
    ].join('\n');
    expect(scanContent('app/views/example.erb', erb)).toEqual([]);
  });

  it('retains classes before and after multiline ERB blocks and skips unfinished Ruby', () => {
    const lines = [
      '<div class="text-right <%= classes(',
      '  "ml-9", "pr-8"',
      ') %> rounded-tl-lg" />',
      '<% if ready %>',
      '  <div class="mr-2" />',
      '<% end %>',
      '<%# incomplete comment <div class="ml-9" />',
    ];
    expect(scanContent('app/views/partial.erb', lines.join('\n')).map((d) => [d.line, d.column, d.suggestion])).toEqual([
      [1, lines[0]!.indexOf('text-right') + 1, 'Replace "text-right" with logical utility "text-end".'],
      [3, lines[2]!.indexOf('rounded-tl-lg') + 1, 'Replace "rounded-tl-lg" with logical utility "rounded-ss-lg".'],
      [5, lines[4]!.indexOf('mr-2') + 1, 'Replace "mr-2" with logical utility "me-2".'],
    ]);
  });

  it('reports static Nunjucks classes with logical suggestions and exact source locations', () => {
    const lines = [
      '{# Multiline comment',
      '   <div class="ml-8" /> #}',
      '{%- if active -%}<div class="ml-4 text-left">',
      '  <span title="{{ title }}" class=\'pr-2 border-l\' />',
      '  {{ title',
      '     | escape }}<div class="rounded-tr-lg right-0" />',
      '{% endif %}</div>',
    ];
    const path = 'views/dashboard.html.njk';
    const result = scanContent(path, lines.join('\r\n'));
    const expected = [
      [3, 'ml-4', 'ms-4'], [3, 'text-left', 'text-start'],
      [4, 'pr-2', 'pe-2'], [4, 'border-l', 'border-s'],
      [6, 'rounded-tr-lg', 'rounded-se-lg'], [6, 'right-0', 'end-0'],
    ] as const;
    expect(result.map((d) => [d.file, d.line, d.column, d.snippet, d.suggestion])).toEqual(
      expected.map(([line, token, logical]) => [
        path, line, lines[line - 1]!.indexOf(token) + 1, lines[line - 1]!.trim(),
        'Replace "' + token + '" with logical utility "' + logical + '".',
      ])
    );
  });

  it('skips dynamic and non-class Nunjucks markup and logical utilities', () => {
    const template = [
      '{# {{ nested }} {% tag %} <div class="ml-1" /> #}',
      '{{ \'<div class="ml-2" />\' }}',
      '{% set example = \'<div class="ml-3" />\' %}',
      '<div class="ml-4 {{ extra }} text-left" />',
      '<div class="pr-5 {% if active %} font-bold {% endif %}" />',
      '<div class="ml-6 {# dynamic #}" />',
      '<div class="{{ classes }}" />',
      '<div class=ml-7 />',
      '<div data-class="ml-8" title=\'class="mr-8"\' className="pl-8" class="ms-4" />',
      '<!-- <div class="ml-9" /> -->',
      '<script>const example = \'<div class="mr-9" />\';</script>',
      '<style>/* <div class="pr-9" /> */</style>',
      '<div class="ms-4 text-start rtl:pl-4 ltr:text-right" />',
    ].join('\n');
    expect(scanContent('views/dashboard.njk', template)).toEqual([]);
  });

  it.each(['njk', 'twig'])('ignores quoted delimiters and nested dictionaries in %s template blocks', (ext) => {
    const lines = [
      '{{ \'literal }} <div class="ml-7" />\' }}',
      '{% set example = \'literal %} <div class="pr-8" />\' %}',
      '<div title="{{ \'literal }} >\' }}" class="mr-2" />',
      '<div class="text-left {{ \'literal }}\' }}" />',
      '{{ {outer: {inner: 1}} | default(\'<div class="ml-8" />\') }}',
      '<div class="pl-3" />',
      '{# incomplete <div class="mr-9" />',
    ];
    expect(scanContent('views/dashboard.' + ext, lines.join('\n')).map((d) =>
      [d.line, d.column, d.suggestion])).toEqual([
      [3, lines[2]!.indexOf('mr-2') + 1, 'Replace "mr-2" with logical utility "me-2".'],
      [6, lines[5]!.indexOf('pl-3') + 1, 'Replace "pl-3" with logical utility "ps-3".'],
    ]);
  });

});
