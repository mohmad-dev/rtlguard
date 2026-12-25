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

});
