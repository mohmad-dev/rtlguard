import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { scanFiles, scanProject } from '../src/index.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('scanner integration', () => {
  it('scans a Next.js App Router project with nested locales and config', () => {
    const root = makeTempDir('rtlguard-next-');
    mkdirSync(join(root, 'app'), { recursive: true });
    mkdirSync(join(root, 'public/locales/en'), { recursive: true });
    mkdirSync(join(root, 'public/locales/ar'), { recursive: true });
    mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });

    writeFileSync(
      join(root, 'app/layout.tsx'),
      '<html lang="ar"><body><div className="ml-4">{children}</div></body></html>',
      'utf8'
    );
    writeFileSync(
      join(root, 'public/locales/en/common.json'),
      JSON.stringify({ nav: { home: 'Home', profile: 'Profile Settings' } }),
      'utf8'
    );
    writeFileSync(
      join(root, 'public/locales/ar/common.json'),
      JSON.stringify({ nav: { home: 'الرئيسية' } }),
      'utf8'
    );
    // Should be ignored
    writeFileSync(join(root, 'node_modules/pkg/index.css'), '.a { margin-left: 10px; }', 'utf8');

    const result = scanProject({ rootDir: root });
    expect(result.filesScanned).toBe(3);
    expect(result.localePairsScanned).toBe(1);
    expect(result.errorCount).toBe(2); // missing-html-dir + missing-translation-keys
    expect(result.warningCount).toBe(1); // ml-4
    expect(result.passed).toBe(false);
  });

  it('scans a Laravel + Inertia project and honors rtlguard.config.json maxWarnings', () => {
    const root = makeTempDir('rtlguard-laravel-');
    mkdirSync(join(root, 'resources/views'), { recursive: true });
    mkdirSync(join(root, 'resources/js/Pages'), { recursive: true });
    mkdirSync(join(root, 'lang'), { recursive: true });

    writeFileSync(
      join(root, 'rtlguard.config.json'),
      JSON.stringify({
        failOn: 'error',
        maxWarnings: 0,
      }),
      'utf8'
    );
    writeFileSync(
      join(root, 'resources/views/app.blade.php'),
      '<html lang="ar" dir="rtl"><body>@inertia</body></html>',
      'utf8'
    );
    writeFileSync(
      join(root, 'resources/js/Pages/Login.tsx'),
      '<div className="pl-4"><input type="email" dir="ltr" /></div>',
      'utf8'
    );
    writeFileSync(join(root, 'lang/en.json'), JSON.stringify({ Login: 'Login' }), 'utf8');
    writeFileSync(join(root, 'lang/ar.json'), JSON.stringify({ Login: 'تسجيل الدخول' }), 'utf8');

    const result = scanProject({ rootDir: root });
    expect(result.localePairsScanned).toBe(1);
    expect(result.errorCount).toBe(0);
    expect(result.warningCount).toBe(1);
    expect(result.passed).toBe(false); // maxWarnings: 0 breached
  });

  it('scans in-memory files cleanly with scanFiles', () => {
    const res = scanFiles([
      { path: 'app/layout.tsx', content: '<html lang="ar" dir="rtl"><body>Hi</body></html>' },
      { path: 'messages/en.json', content: '{"hello":"Hello {name}"}' },
      { path: 'messages/ar.json', content: '{"hello":"مرحباً {name}"}' },
    ]);
    expect(res.passed).toBe(true);
    expect(res.filesScanned).toBe(3);
    expect(res.localePairsScanned).toBe(1);
    expect(res.diagnostics).toEqual([]);
  });

  it('discovers SvelteKit components and skips generated .svelte-kit files', () => {
    const root = makeTempDir('rtlguard-svelte-');
    mkdirSync(join(root, 'src/routes'), { recursive: true });
    mkdirSync(join(root, '.svelte-kit'), { recursive: true });
    writeFileSync(
      join(root, 'src/routes/+page.svelte'),
      '<div class="ml-4" class:text-right={active} />',
      'utf8'
    );
    writeFileSync(join(root, '.svelte-kit/generated.svelte'), '<div class="pl-5" />', 'utf8');
    const result = scanProject({ rootDir: root });
    expect(result.filesScanned).toBe(1);
    expect(result.diagnostics.map((d) => [d.file, d.suggestion])).toEqual([
      ['src/routes/+page.svelte', 'Replace "ml-4" with logical utility "ms-4".'],
      ['src/routes/+page.svelte', 'Replace "text-right" with logical utility "text-end".'],
    ]);
  });

  it('discovers Astro components and skips generated .astro files', () => {
    const root = makeTempDir('rtlguard-astro-');
    mkdirSync(join(root, 'src/pages'), { recursive: true });
    mkdirSync(join(root, '.astro'), { recursive: true });
    writeFileSync(
      join(root, 'src/pages/index.astro'),
      '<div class="ml-4 text-left" /><div class:list={["pl-5"]} />',
      'utf8'
    );
    writeFileSync(join(root, '.astro/generated.astro'), '<div class="pl-5" />', 'utf8');
    const result = scanProject({ rootDir: root });
    expect(result.filesScanned).toBe(1);
    expect(result.diagnostics.map((d) => [d.file, d.suggestion])).toEqual([
      ['src/pages/index.astro', 'Replace "ml-4" with logical utility "ms-4".'],
      ['src/pages/index.astro', 'Replace "text-left" with logical utility "text-start".'],
    ]);
  });

  it('reports only static Twig classes at their original locations', () => {
    const root = makeTempDir('rtlguard-twig-');
    mkdirSync(join(root, 'templates'), { recursive: true });
    const line = '{{ title }} {% if show %}<div class="ml-4 pl-2 left-0 text-left" />{% endif %}';
    const template = [
      '{# {{ nested }} {% tag %} <div class="mr-1"> #}',
      line,
      '<div class="ml-2 {{ extra }} pr-4" />',
      '<div class="pr-8 {% if active %}font-bold{% endif %}" />',
      '<!-- <div class="mr-3"> -->',
      '<script>const tag = \'<div class="pl-1">\';</script>',
      '<style>/* <div class="pl-1"> */</style>',
      '<div class="ms-4 ps-2" />',
    ].join('\n');
    writeFileSync(join(root, 'templates/page.html.twig'), template, 'utf8');
    const result = scanProject({ rootDir: root });
    expect(result.filesScanned).toBe(1);
    expect(result.diagnostics.map((d) => [d.file, d.line, d.column])).toEqual(
      ['ml-4', 'pl-2', 'left-0', 'text-left'].map((token) => ['templates/page.html.twig', 2, line.indexOf(token) + 1])
    );
  });

  it('discovers Nunjucks templates with plain and compound extensions', () => {
    const root = makeTempDir('rtlguard-njk-');
    mkdirSync(join(root, 'views'), { recursive: true });
    writeFileSync(join(root, 'views/page.html.njk'), '<div class="ml-4 text-left" />', 'utf8');
    writeFileSync(join(root, 'views/clean.njk'), '<div class="ms-4 text-start" />', 'utf8');
    const result = scanProject({ rootDir: root });
    expect(result.filesScanned).toBe(2);
    expect(result.diagnostics.map((d) => [d.file, d.suggestion])).toEqual([
      ['views/page.html.njk', 'Replace "ml-4" with logical utility "ms-4".'],
      ['views/page.html.njk', 'Replace "text-left" with logical utility "text-start".'],
    ]);
  });

  it.each(['page.jinja', 'page.j2', 'page.html.jinja', 'page.html.j2'])(
    'reports only static Jinja2 classes at their original locations in %s',
    (file) => {
      const root = makeTempDir('rtlguard-jinja-');
      const line = '{% if show %}<div class="ml-4 text-left">{{ title }}</div>{% endif %}';
      const template = [
        '{# <div class="mr-1" /> #}',
        line,
        '<div class="ml-2 {{ extra }} pr-4" />',
        '<div class="pr-8 {% if active %}font-bold{% endif %}" />',
        '<div class="ms-4 ps-2" />',
      ].join('\r\n');
      const path = join(root, file);
      writeFileSync(path, template, 'utf8');

      const result = scanProject({ rootDir: root });
      expect(result.filesScanned).toBe(1);
      const expected = [['ml-4', 'ms-4'], ['text-left', 'text-start']] as const;
      expect(result.diagnostics.map((d) => [d.file, d.line, d.column, d.message, d.suggestion])).toEqual(
        expected.map(([token, logical]) => [
          file, 2, line.indexOf(token) + 1,
          `Physical Tailwind utility "${token}" does not flip automatically in RTL.`,
          `Replace "${token}" with logical utility "${logical}".`,
        ])
      );
      expect(readFileSync(path, 'utf8')).toBe(template);
    }
  );

  it('reports only static Handlebars classes at their original locations', () => {
    const root = makeTempDir('rtlguard-hbs-');
    const line = '{{helper "title"}} {{{html}}} <div class="ml-4 pl-2 left-0 text-left" />';
    const template = [
      '{{!-- {{nested}} <div class="mr-1"> --}}',
      line,
      '<div class="ml-2 {{style}} pr-4" />',
      '<div class="pr-8 {{{raw}}}" />',
      '{{! <div class="ml-8"> }}',
      '<!-- <div class="mr-3"> -->',
      '<script>const tag = \'<div class="pl-1">\';</script>',
      '<style>/* <div class="pl-1"> */</style>',
      '<div class="ms-4 ps-2" />',
    ].join('\n');
    writeFileSync(join(root, 'view.hbs'), template, 'utf8');
    const result = scanProject({ rootDir: root });
    expect(result.filesScanned).toBe(1);
    expect(result.diagnostics.map((d) => [d.file, d.line, d.column])).toEqual(
      ['ml-4', 'pl-2', 'left-0', 'text-left'].map((token) => ['view.hbs', 2, line.indexOf(token) + 1])
    );
  });

  it('discovers Rails ERB templates with and without compound extensions', () => {
    const root = makeTempDir('rtlguard-erb-');
    mkdirSync(join(root, 'app/views'), { recursive: true });
    writeFileSync(join(root, 'app/views/index.html.erb'), '<div class="ml-4 <%= extra %>" />', 'utf8');
    writeFileSync(join(root, 'app/views/clean.erb'), '<div class="ms-4 text-start" />', 'utf8');
    const result = scanProject({ rootDir: root });
    expect(result.filesScanned).toBe(2);
    expect(result.diagnostics.map((d) => [d.file, d.suggestion])).toEqual([
      ['app/views/index.html.erb', 'Replace "ml-4" with logical utility "ms-4".'],
    ]);
  });
});


describe('MDX scanning', () => {
  it('flags static className and skips fenced/inline code and dynamic expressions', () => {
    const content = [
      '# Guide',
      '<div className="ml-4 text-left" />',
      '```mdx',
      '<div className="pl-5" />',
      '```',
      'Use `<span className="pr-2" />` inline.',
      '<div className={dynamic} />',
    ].join('\n');
    const res = scanFiles([{ path: 'docs/page.mdx', content }]);
    expect(res.filesScanned).toBe(1);
    expect(res.diagnostics.map((d) => d.suggestion)).toEqual([
      'Replace "ml-4" with logical utility "ms-4".',
      'Replace "text-left" with logical utility "text-start".',
    ]);
  });
});
