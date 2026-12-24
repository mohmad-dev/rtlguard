import { describe, expect, it } from 'vitest';
import { scanContent } from '../src/index.js';

describe('i18n/mojibake-or-replacement-char', () => {
  it('flags Unicode replacement characters (U+FFFD)', () => {
    const content = `{ "welcome": "مرحبا \uFFFD" }`;
    const diags = scanContent('locales/ar.json', content);
    expect(diags).toHaveLength(1);
    expect(diags[0]?.ruleId).toBe('i18n/mojibake-or-replacement-char');
    expect(diags[0]?.severity).toBe('error');
  });

  it('flags UTF-8-as-Latin1 Arabic mojibake sequences', () => {
    // "مرحبا" encoded in UTF-8 and misdecoded as Latin-1: Ø§Ù„...
    const mojibake = `{ "title": "\u00D9\u0085\u00D8\u00B1\u00D8\u00AD\u00D8\u00A8\u00D8\u00A7" }`;
    const diags = scanContent('lang/ar.json', mojibake);
    expect(diags).toHaveLength(1);
    expect(diags[0]?.ruleId).toBe('i18n/mojibake-or-replacement-char');
  });

  it('flags Arabic Presentation Forms disconnected glyphs', () => {
    const content = `const greeting = "\uFE8E\uFEDF\uFECC\uFEAE\uFE91\uFEF2";`;
    const diags = scanContent('src/constants.ts', content);
    expect(diags).toHaveLength(1);
    expect(diags[0]?.ruleId).toBe('i18n/mojibake-or-replacement-char');
  });

  it('passes valid UTF-8 Arabic and accented Latin characters', () => {
    const clean = `
{
  "welcome": "مرحباً بكم في لوحة التحكم — 100%",
  "french": "Café résumé naïve"
}
`;
    expect(scanContent('locales/ar.json', clean)).toEqual([]);
  });
});
