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

  it('scans Astro static class attributes and skips frontmatter and dynamic class:list', () => {
    const astro = [
      '---',
      'const ignored = "ml-8 text-left";',
      '---',
      '<div class="ml-4 text-left">',
      "  <span class='pr-2'>Hi</span>",
      '  <p class:list={["ml-4", "text-left"]} />',
      '  <p class={active ? "pl-3" : "mr-2"} />',
      '</div>',
    ].join('\n');
    const diags = scanContent('src/pages/index.astro', astro);
    expect(diags.map((d) => [d.line, d.suggestion])).toEqual([
      [4, 'Replace "ml-4" with logical utility "ms-4".'],
      [4, 'Replace "text-left" with logical utility "text-start".'],
      [5, 'Replace "pr-2" with logical utility "pe-2".'],
    ]);
  });

});
