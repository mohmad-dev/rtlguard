import { describe, expect, it } from 'vitest';
import { scanContent } from '../src/index.js';

describe('logical/css-physical-property', () => {
  it('flags physical CSS properties with exact logical suggestions', () => {
    const css = `
.card {
  margin-left: 16px;
  padding-right: 12px;
  border-left: 2px solid #000;
  border-top-left-radius: 8px;
  left: 0;
  text-align: right;
  float: left;
}
`;
    const diags = scanContent('src/styles/card.css', css);
    expect(diags.length).toBe(7);
    expect(diags.every((d) => d.ruleId === 'logical/css-physical-property')).toBe(true);
    expect(diags.map((d) => d.suggestion)).toEqual([
      'Replace "margin-left" with logical property "margin-inline-start".',
      'Replace "padding-right" with logical property "padding-inline-end".',
      'Replace "border-left" with logical property "border-inline-start".',
      'Replace "border-top-left-radius" with logical property "border-start-start-radius".',
      'Replace "left" with logical property "inset-inline-start".',
      'Use "text-align: end" for automatic RTL/LTR adaptation.',
      'Use "float: inline-start" for automatic RTL/LTR adaptation.',
    ]);
  });

  it('allows CSS logical properties and dir-scoped overrides', () => {
    const css = `
.card {
  margin-inline-start: 16px;
  padding-inline-end: 12px;
  inset-inline-start: 0;
  text-align: start;
  --left: 10px;
}

[dir="rtl"] .legacy-icon {
  margin-left: 8px;
  text-align: right;
}

:dir(ltr) .badge {
  padding-right: 4px;
}
`;
    const diags = scanContent('src/styles/card.scss', css);
    expect(diags).toEqual([]);
  });

  it('flags React inline style physical properties in TSX', () => {
    const tsx = `
export function Badge() {
  return <span style={{ marginLeft: 8, paddingRight: 4, textAlign: 'left' }}>Hi</span>;
}
`;
    const diags = scanContent('src/components/Badge.tsx', tsx);
    expect(diags).toHaveLength(3);
    expect(diags[0]?.suggestion).toContain('marginInlineStart');
    expect(diags[1]?.suggestion).toContain('paddingInlineEnd');
    expect(diags[2]?.suggestion).toContain("textAlign: 'start'");
  });

  it('respects rtlguard-ignore and rtlguard-disable-next-line comments', () => {
    const css = `
.legacy {
  margin-left: 4px; /* rtlguard-ignore logical/css-physical-property */
  /* rtlguard-disable-next-line */
  padding-right: 8px;
  border-right: 1px solid red;
}
`;
    const diags = scanContent('src/styles/legacy.css', css);
    expect(diags).toHaveLength(1);
    expect(diags[0]?.line).toBe(6);
  });
});
