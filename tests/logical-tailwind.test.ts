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
});
