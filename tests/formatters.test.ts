import { describe, expect, it } from 'vitest';
import { formatReport } from '../src/index.js';
import type { ScanResult } from '../src/types.js';

const sampleResult: ScanResult = {
  filesScanned: 2,
  localePairsScanned: 1,
  errorCount: 1,
  warningCount: 1,
  durationMs: 12,
  passed: false,
  diagnostics: [
    {
      ruleId: 'bidi/missing-html-dir',
      category: 'bidi',
      severity: 'error',
      file: 'app/layout.tsx',
      line: 4,
      column: 5,
      message: 'Root <html> element is missing a `dir` attribute.',
      suggestion: 'Add dir attribute.',
    },
    {
      ruleId: 'logical/tailwind-physical-class',
      category: 'logical',
      severity: 'warning',
      file: 'app/page.tsx',
      line: 10,
      column: 18,
      message: 'Physical Tailwind utility "ml-4".',
      suggestion: 'Replace "ml-4" with "ms-4".',
    },
  ],
};

describe('formatReport', () => {
  it('formats text, json, github, and sarif outputs', () => {
    const text = formatReport(sampleResult, 'text');
    expect(text).toContain('app/layout.tsx');
    expect(text).toContain('1 error(s), 1 warning(s)');

    const json = JSON.parse(formatReport(sampleResult, 'json')) as ScanResult;
    expect(json.errorCount).toBe(1);
    expect(json.diagnostics).toHaveLength(2);

    const gh = formatReport(sampleResult, 'github');
    expect(gh).toContain('::error file=app/layout.tsx,line=4,col=5,title=bidi/missing-html-dir::');
    expect(gh).toContain('::warning file=app/page.tsx,line=10,col=18,title=logical/tailwind-physical-class::');

    const sarif = JSON.parse(formatReport(sampleResult, 'sarif')) as {
      version: string;
      runs: Array<{ tool: { driver: { name: string } }; results: unknown[] }>;
    };
    expect(sarif.version).toBe('2.1.0');
    expect(sarif.runs[0]?.tool.driver.name).toBe('RTLGuard');
    expect(sarif.runs[0]?.results).toHaveLength(2);
  });
});
