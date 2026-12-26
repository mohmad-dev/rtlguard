import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CLI_VERSION, runCli } from '../src/cli.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createMemoryIo(cwd: string) {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: {
      stdout: (msg: string) => out.push(msg),
      stderr: (msg: string) => err.push(msg),
      cwd: () => cwd,
    },
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('rtlguard CLI', () => {
  it('supports --version and --help', async () => {
    const { out, io } = createMemoryIo(process.cwd());
    expect(await runCli(['--version'], io)).toBe(0);
    expect(out[0]).toBe(CLI_VERSION);

    expect(await runCli(['--help'], io)).toBe(0);
    expect(out[1]).toContain('Usage:');
  });

  it('creates rtlguard.config.json with --init', async () => {
    const dir = makeTempDir('rtlguard-init-');
    const { io } = createMemoryIo(dir);
    expect(await runCli(['--init'], io)).toBe(0);
    const cfgPath = join(dir, 'rtlguard.config.json');
    expect(existsSync(cfgPath)).toBe(true);
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8')) as { baseLocale: string };
    expect(cfg.baseLocale).toBe('en');
  });

  it('returns exit code 1 on errors and 0 when failing rules are disabled', async () => {
    const dir = makeTempDir('rtlguard-run-');
    writeFileSync(join(dir, 'layout.tsx'), '<html lang="ar"><body><div className="ml-2" /></body></html>', 'utf8');

    const first = createMemoryIo(dir);
    const code1 = await runCli([dir, '--format', 'github'], first.io);
    expect(code1).toBe(1);
    expect(first.out[0]).toContain('::error');

    const second = createMemoryIo(dir);
    const code2 = await runCli([dir, '--disable', 'bidi/missing-html-dir'], second.io);
    expect(code2).toBe(0);

    const third = createMemoryIo(dir);
    const code3 = await runCli([dir, '--disable', 'bidi/missing-html-dir', '--fail-on', 'warning'], third.io);
    expect(code3).toBe(1);
  });

  it('returns exit code 2 on invalid CLI arguments', async () => {
    const { err, io } = createMemoryIo(process.cwd());
    expect(await runCli(['--format', 'xml'], io)).toBe(2);
    expect(err[0]).toContain('Invalid --format');
  });
  it('scans Vue SFCs by default and reports warnings with source locations', async () => {
    const dir = makeTempDir('rtlguard-vue-');
    const fixture = [
      '<template>',
      '  <div class="ml-4" :class="[\'pl-2\', { \'text-left\': active }]" />',
      '  <div class="ms-4" :class="[\'ps-2\', { \'text-start\': active }]" />',
      '</template>',
    ].join('\n');
    writeFileSync(join(dir, 'Menu.vue'), fixture, 'utf8');
    const { out, io } = createMemoryIo(dir);
    expect(await runCli([dir, '--format', 'json', '--fail-on', 'warning'], io)).toBe(1);
    const result = JSON.parse(out.join(''));
    expect(result.filesScanned).toBe(1);
    expect(result.warningCount).toBe(3);
    expect(result.diagnostics.map((d: { file: string; line: number; column: number }) =>
      [d.file, d.line, d.column])).toEqual(
      ['ml-4', 'pl-2', 'text-left'].map((token) => ['Menu.vue', 2, fixture.split('\n')[1]!.indexOf(token) + 1])
    );
  });

  it('reports Svelte class warnings through the CLI and honors fail-on warning', async () => {
    const dir = makeTempDir('rtlguard-svelte-');
    const fixture = '<div class="ml-4" class:text-left={active} class:ms-2={ready} />';
    writeFileSync(join(dir, 'Menu.svelte'), fixture, 'utf8');
    const { out, io } = createMemoryIo(dir);
    expect(await runCli([dir, '--format', 'json', '--fail-on', 'warning'], io)).toBe(1);
    const result = JSON.parse(out.join(''));
    expect(result.filesScanned).toBe(1);
    expect(result.warningCount).toBe(2);
    expect(result.diagnostics.map((d: { file: string; line: number; column: number }) =>
      [d.file, d.line, d.column])).toEqual(
      ['ml-4', 'text-left'].map((token) => ['Menu.svelte', 1, fixture.indexOf(token) + 1])
    );
  });

  it('reports Astro class warnings through the CLI and skips dynamic class lists', async () => {
    const dir = makeTempDir('rtlguard-astro-');
    const fixture = [
      '---',
      'const active = true;',
      '---',
      '<div class="ml-4 text-left" />',
      '<div class:list={["pr-3"]} />',
      '<div class={active ? "pl-2" : ""} />',
    ].join('\n');
    writeFileSync(join(dir, 'Menu.astro'), fixture, 'utf8');
    const { out, io } = createMemoryIo(dir);
    expect(await runCli([dir, '--format', 'json', '--fail-on', 'warning'], io)).toBe(1);
    const result = JSON.parse(out.join(''));
    expect(result.filesScanned).toBe(1);
    expect(result.warningCount).toBe(2);
    expect(result.diagnostics.map((d: { file: string; line: number; column: number }) =>
      [d.file, d.line, d.column])).toEqual(
      ['ml-4', 'text-left'].map((token) => ['Menu.astro', 4, fixture.split('\n')[3]!.indexOf(token) + 1])
    );
  });

  it('reports ERB class warnings through the CLI without modifying templates', async () => {
    const dir = makeTempDir('rtlguard-erb-');
    const fixture = [
      '<%# <div class="pl-8" /> %>',
      '<div class="ml-4 <%= extra("mr-9") %> text-left" />',
      '<div class="ms-4 text-start" />',
    ].join('\n');
    const path = join(dir, 'index.html.erb');
    writeFileSync(path, fixture, 'utf8');
    const { out, io } = createMemoryIo(dir);
    expect(await runCli([dir, '--format', 'json', '--fail-on', 'warning'], io)).toBe(1);
    const result = JSON.parse(out.join(''));
    expect(result.filesScanned).toBe(1);
    expect(result.warningCount).toBe(2);
    expect(result.diagnostics.map((d: { file: string; line: number; column: number }) =>
      [d.file, d.line, d.column])).toEqual(
      ['ml-4', 'text-left'].map((token) => ['index.html.erb', 2, fixture.split('\n')[1]!.indexOf(token) + 1])
    );
    expect(readFileSync(path, 'utf8')).toBe(fixture);
  });

  it('reports Nunjucks classes through the CLI without rewriting templates', async () => {
    const dir = makeTempDir('rtlguard-njk-');
    const fixture = [
      '{# <div class="ml-8" /> #}',
      '<div class="ml-4 text-left" />',
      '<div class="pr-6 {{ extra }}" />',
    ].join('\n');
    const path = join(dir, 'index.html.njk');
    writeFileSync(path, fixture, 'utf8');
    const { out, io } = createMemoryIo(dir);
    expect(await runCli([dir, '--format', 'json', '--fail-on', 'warning'], io)).toBe(1);
    const result = JSON.parse(out.join(''));
    expect(result.filesScanned).toBe(1);
    expect(result.warningCount).toBe(2);
    expect(result.diagnostics.map((d: { file: string; line: number; column: number }) =>
      [d.file, d.line, d.column])).toEqual(
      ['ml-4', 'text-left'].map((token) => ['index.html.njk', 2, fixture.split('\n')[1]!.indexOf(token) + 1])
    );
    expect(readFileSync(path, 'utf8')).toBe(fixture);
    // The CLI does not support automatic fixing yet.
    const unsupported = createMemoryIo(dir);
    expect(await runCli([dir, '--fix'], unsupported.io)).toBe(2);
    expect(unsupported.err[0]).toContain('Unknown option: --fix');
    expect(readFileSync(path, 'utf8')).toBe(fixture);
  });

});
