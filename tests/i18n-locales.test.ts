import { describe, expect, it } from 'vitest';
import { scanLocalePairs } from '../src/index.js';

describe('i18n locale pair checks', () => {
  it('detects missing keys, empty/TODO/untranslated values, and Next.js placeholder mismatches', () => {
    const en = JSON.stringify(
      {
        auth: {
          title: 'Welcome back, {name}',
          subtitle: 'Sign in to continue to your workspace',
          attempts: 'You have {{count}} attempts left',
          footer: 'Need help?',
        },
      },
      null,
      2
    );

    const ar = JSON.stringify(
      {
        auth: {
          title: 'أهلاً بعودتك يا {user}',
          subtitle: 'Sign in to continue to your workspace',
          attempts: 'لديك {count} محاولات متبقية',
        },
      },
      null,
      2
    );

    const diags = scanLocalePairs([
      {
        baseFile: 'messages/en.json',
        baseContent: en,
        targetFile: 'messages/ar.json',
        targetContent: ar,
        targetLocale: 'ar',
      },
    ]);

    const rules = diags.map((d) => d.ruleId);
    expect(rules).toContain('i18n/missing-translation-keys');
    expect(rules).toContain('i18n/empty-or-untranslated-value');
    expect(rules).toContain('i18n/broken-interpolation-placeholders');
  });

  it('supports Laravel :param placeholders and detects missing/empty/unbalanced values', () => {
    const en = JSON.stringify(
      {
        'The :attribute must be at least :min characters.': 'The :attribute must be at least :min characters.',
        'Welcome': 'Welcome',
        'Support': 'Contact Support Team',
      },
      null,
      2
    );

    const ar = JSON.stringify(
      {
        'The :attribute must be at least :min characters.': 'يجب أن يكون :attribute على الأقل الأحرف.',
        'Welcome': '',
        'Support': 'TODO',
      },
      null,
      2
    );

    const diags = scanLocalePairs([
      {
        baseFile: 'lang/en.json',
        baseContent: en,
        targetFile: 'lang/ar.json',
        targetContent: ar,
        targetLocale: 'ar',
      },
    ]);

    expect(diags).toHaveLength(3);
    expect(diags.map((d) => d.ruleId).sort()).toEqual([
      'i18n/broken-interpolation-placeholders',
      'i18n/empty-or-untranslated-value',
      'i18n/empty-or-untranslated-value',
    ]);
  });

  it('passes cleanly when all keys and placeholders match with Arabic translations', () => {
    const en = JSON.stringify({
      greeting: 'Hello {name}, welcome at 12:30!',
      laravel: 'The :attribute field is required.',
    });
    const ar = JSON.stringify({
      greeting: 'مرحباً {name}، أهلاً بك الساعة 12:30!',
      laravel: 'حقل :attribute مطلوب.',
    });

    const diags = scanLocalePairs([
      {
        baseFile: 'lang/en.json',
        baseContent: en,
        targetFile: 'lang/ar.json',
        targetContent: ar,
        targetLocale: 'ar',
      },
    ]);

    expect(diags).toEqual([]);
  });
});
