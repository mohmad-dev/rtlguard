import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli } from '../src/cli.js';
import { scanContent, scanFiles } from '../src/index.js';

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length) rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'rtlguard-edge-'));
  tempDirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const full = join(dir, rel);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
  return dir;
}

function memIo(cwd: string) {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, io: { stdout: (m: string) => out.push(m), stderr: (m: string) => err.push(m), cwd: () => cwd } };
}

describe('edge cases', () => {
  it('returns no diagnostics for empty content', () => {
    expect(scanContent('src/empty.tsx', '')).toEqual([]);
    expect(scanContent('styles/empty.css', '')).toEqual([]);
  });

  it('does not flag Tailwind logical or rtl:/ltr: variant classes', () => {
    const src = '<div className="ms-4 pe-2 text-start rtl:mr-2 ltr:ml-2" />';
    expect(scanContent('components/Ok.tsx', src).filter((d) => d.ruleId === 'logical/tailwind-physical-class')).toEqual([]);
  });

  it('flags a physical Tailwind class and suggests the logical one', () => {
    const diags = scanContent('components/Bad.tsx', '<div className="pr-6" />');
    expect(diags).toHaveLength(1);
    expect(diags[0]?.message).toContain('pr-6');
  });

  it('respects inline rtlguard-ignore on the same line', () => {
    const css = '.a {\n  margin-left: 8px; /* rtlguard-ignore logical/css-physical-property */\n}\n';
    expect(scanContent('styles/a.css', css)).toEqual([]);
  });

  it('only suppresses the rule named in the ignore comment', () => {
    const css = '.a {\n  margin-left: 8px; /* rtlguard-ignore bidi/missing-html-dir */\n}\n';
    expect(scanContent('styles/a.css', css).some((d) => d.ruleId === 'logical/css-physical-property')).toBe(true);
  });

  it('does not flag logical CSS properties', () => {
    const css = '.a { margin-inline-start: 8px; padding-inline-end: 4px; text-align: start; }';
    expect(scanContent('styles/ok.css', css)).toEqual([]);
  });

  it('reports 1-based line numbers for multi-line CSS', () => {
    const css = '.a {\n  color: red;\n  padding-right: 4px;\n}\n';
    const diags = scanContent('styles/l.css', css);
    expect(diags).toHaveLength(1);
    expect(diags[0]?.line).toBe(3);
  });

  it('flags U+FFFD replacement characters', () => {
    const diags = scanContent('src/text.tsx', 'const t = "bad \uFFFD text";');
    expect(diags.some((d) => d.ruleId === 'i18n/mojibake-or-replacement-char')).toBe(true);
  });

  it('does not flag well-formed Arabic text', () => {
    expect(scanContent('src/ok.tsx', 'const t = "مرحبا بكم";')).toEqual([]);
  });

  it('reports no locale issues when ar.json matches en.json keys and placeholders', () => {
    const result = scanFiles([
      { path: 'messages/en.json', content: '{"hello":"Hello {name}"}' },
      { path: 'messages/ar.json', content: '{"hello":"مرحبا {name}"}' },
    ]);
    expect(result.diagnostics).toEqual([]);
  });

  it('flags Laravel :placeholder mismatches', () => {
    const result = scanFiles([
      { path: 'lang/en.json', content: '{"Welcome :name":"Welcome :name"}' },
      { path: 'lang/ar.json', content: '{"Welcome :name":"أهلا :user"}' },
    ]);
    expect(result.diagnostics.some((d) => d.ruleId === 'i18n/broken-interpolation-placeholders')).toBe(true);
  });
});

describe('CLI edge cases', () => {
  it('reports a version matching package.json', async () => {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version: string };
    const { out, io } = memIo(process.cwd());
    await runCli(['--version'], io);
    expect(out[0]).toBe(pkg.version);
  });

  it('emits parseable JSON with --format json', async () => {
    const dir = project({ 'a.css': '.a { margin-left: 1px; }\n' });
    const { out, io } = memIo(dir);
    expect(await runCli([dir, '--format', 'json'], io)).toBe(0);
    expect(() => JSON.parse(out.join('\n'))).not.toThrow();
  });

  it('emits valid SARIF 2.1.0 with --format sarif', async () => {
    const dir = project({ 'a.css': '.a { margin-left: 1px; }\n' });
    const { out, io } = memIo(dir);
    await runCli([dir, '--format', 'sarif'], io);
    const sarif = JSON.parse(out.join('\n')) as { version: string; runs: unknown[] };
    expect(sarif.version).toBe('2.1.0');
    expect(sarif.runs).toHaveLength(1);
  });

  it('fails when warnings exceed --max-warnings', async () => {
    const dir = project({ 'a.css': '.a { margin-left: 1px; }\n.b { margin-right: 1px; }\n' });
    const ok = memIo(dir);
    expect(await runCli([dir], ok.io)).toBe(0);
    const strict = memIo(dir);
    expect(await runCli([dir, '--max-warnings', '1'], strict.io)).toBe(1);
  });

  it('skips ignored directories', async () => {
    const dir = project({
      'node_modules/pkg/a.css': '.a { margin-left: 1px; }\n',
      'vendor/b.css': '.b { margin-left: 1px; }\n',
    });
    const { io } = memIo(dir);
    expect(await runCli([dir, '--fail-on', 'warning'], io)).toBe(0);
  });

  it('returns 0 for a clean project', async () => {
    const dir = project({ 'ok.css': '.a { margin-inline-start: 1px; }\n' });
    const { io } = memIo(dir);
    expect(await runCli([dir, '--fail-on', 'warning'], io)).toBe(0);
  });

  it('returns exit code 2 for an unknown flag', async () => {
    const { io } = memIo(process.cwd());
    expect(await runCli(['--definitely-not-a-flag'], io)).toBe(2);
  });
});
