import { describe, expect, it } from 'vitest';
import { scanContent } from '../src/index.js';

describe('bidi rules', () => {
  it('flags Trojan Source bidi override and unbalanced embedding/isolate chars', () => {
    const safe = 'const label = "\u2067مرحبا\u2069";\n';
    expect(scanContent('src/safe.ts', safe)).toEqual([]);

    const unsafe = [
      'const isAdmin = "\u202Efalse";',
      'const unclosed = "\u2067مرحبا";',
      'const orphan = "hello\u202C";',
    ].join('\n');
    const diags = scanContent('src/unsafe.ts', unsafe);
    expect(diags).toHaveLength(3);
    expect(diags.every((d) => d.ruleId === 'bidi/unsafe-control-chars')).toBe(true);
    expect(diags.every((d) => d.severity === 'error')).toBe(true);
  });

  it('flags missing dir on <html> in Next.js layout and Laravel Blade', () => {
    const nextLayout = `
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar">
      <body>{children}</body>
    </html>
  );
}
`;
    const bladeLayout = `<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
  <body>@inertia</body>
</html>
`;
    expect(scanContent('app/layout.tsx', nextLayout).some((d) => d.ruleId === 'bidi/missing-html-dir')).toBe(true);
    expect(scanContent('resources/views/app.blade.php', bladeLayout).some((d) => d.ruleId === 'bidi/missing-html-dir')).toBe(true);

    const validNext = `<html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}><body>{children}</body></html>`;
    expect(scanContent('app/layout.tsx', validNext)).toEqual([]);
  });

  it('flags hardcoded dir="ltr" on root element when file has RTL/Arabic context and bidi-override in CSS', () => {
    const tsx = `
export function Page() {
  return (
    <html lang="ar" dir="ltr">
      <body>مرحبا بكم</body>
    </html>
  );
}
`;
    const diags = scanContent('app/page.tsx', tsx);
    expect(diags.some((d) => d.ruleId === 'bidi/hardcoded-ltr-on-rtl-context')).toBe(true);

    const css = `.bad { unicode-bidi: bidi-override; }`;
    const cssDiags = scanContent('styles/app.css', css);
    expect(cssDiags).toHaveLength(1);
    expect(cssDiags[0]?.ruleId).toBe('bidi/hardcoded-ltr-on-rtl-context');
  });

  it('flags tel/email/url inputs without explicit dir attribute', () => {
    const form = `
export function ContactForm() {
  return (
    <form>
      <input type="tel" name="phone" />
      <input type="email" name="email" dir="ltr" />
      <input type="text" name="fullName" />
    </form>
  );
}
`;
    const diags = scanContent('components/ContactForm.tsx', form);
    expect(diags).toHaveLength(1);
    expect(diags[0]?.ruleId).toBe('bidi/unisolated-mixed-interpolation');
    expect(diags[0]?.line).toBe(5);
  });
});
