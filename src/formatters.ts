import type { Diagnostic, ReportFormat, ScanResult } from './types.js';

function escapeGithubCommandValue(value: string): string {
  return value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function formatText(result: ScanResult): string {
  const lines: string[] = [];

  if (result.diagnostics.length === 0) {
    lines.push(
      `RTLGuard: 0 issues found across ${result.filesScanned} file(s) and ${result.localePairsScanned} locale pair(s) (${result.durationMs}ms).`
    );
    return lines.join('\n');
  }

  const byFile = new Map<string, Diagnostic[]>();
  for (const diag of result.diagnostics) {
    const list = byFile.get(diag.file);
    if (list) {
      list.push(diag);
    } else {
      byFile.set(diag.file, [diag]);
    }
  }

  for (const [file, diags] of byFile.entries()) {
    lines.push(file);
    for (const d of diags) {
      const label = d.severity === 'error' ? 'error' : 'warn ';
      lines.push(`  ${d.line}:${d.column}  ${label}  [${d.ruleId}] ${d.message}`);
      if (d.suggestion) {
        lines.push(`           fix: ${d.suggestion}`);
      }
    }
    lines.push('');
  }

  lines.push(
    `RTLGuard summary: ${result.errorCount} error(s), ${result.warningCount} warning(s) across ${result.filesScanned} file(s) and ${result.localePairsScanned} locale pair(s) (${result.durationMs}ms).`
  );

  return lines.join('\n');
}

function formatGithub(result: ScanResult): string {
  if (result.diagnostics.length === 0) {
    return `::notice ::RTLGuard passed: 0 issues across ${result.filesScanned} file(s) and ${result.localePairsScanned} locale pair(s).`;
  }

  return result.diagnostics
    .map((d) => {
      const level = d.severity === 'error' ? 'error' : 'warning';
      const detail = d.suggestion ? `${d.message} Fix: ${d.suggestion}` : d.message;
      return `::${level} file=${d.file},line=${d.line},col=${d.column},title=${d.ruleId}::${escapeGithubCommandValue(detail)}`;
    })
    .join('\n');
}

function formatSarif(result: ScanResult): string {
  const ruleMap = new Map<string, { id: string; level: 'error' | 'warning'; shortDescription: string }>();
  for (const d of result.diagnostics) {
    if (!ruleMap.has(d.ruleId)) {
      ruleMap.set(d.ruleId, {
        id: d.ruleId,
        level: d.severity,
        shortDescription: d.message,
      });
    }
  }

  const sarif = {
    $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'RTLGuard',
            informationUri: 'https://github.com/mohmad-dev/rtlguard',
            version: '1.0.0',
            rules: Array.from(ruleMap.values()).map((r) => ({
              id: r.id,
              shortDescription: { text: r.shortDescription },
              defaultConfiguration: { level: r.level },
            })),
          },
        },
        results: result.diagnostics.map((d) => ({
          ruleId: d.ruleId,
          level: d.severity,
          message: {
            text: d.suggestion ? `${d.message} ${d.suggestion}` : d.message,
          },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: d.file },
                region: {
                  startLine: d.line,
                  startColumn: d.column,
                },
              },
            },
          ],
        })),
      },
    ],
  };

  return JSON.stringify(sarif, null, 2);
}

export function formatReport(result: ScanResult, format: ReportFormat): string {
  switch (format) {
    case 'json':
      return JSON.stringify(result, null, 2);
    case 'github':
      return formatGithub(result);
    case 'sarif':
      return formatSarif(result);
    case 'text':
    default:
      return formatText(result);
  }
}
