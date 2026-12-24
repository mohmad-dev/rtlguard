import type { Diagnostic, LocalePair, RtlGuardConfig, Severity } from '../types.js';
import { resolveRuleSeverity } from '../config.js';

const PLACEHOLDER_MARKER_RE = /^(?:TODO|TBD|FIXME|\?{2,}|\[MISSING\]|__MISSING__)$/i;
const RTL_SCRIPT_RE = /[\u0600-\u06FF\u0590-\u05FF\u0750-\u077F\u08A0-\u08FF]/;
const URL_OR_EMAIL_RE = /^(?:https?:\/\/\S+|mailto:\S+|[^\s@]+@[^\s@]+\.[^\s@]+)$/i;

export function flattenLocaleObject(
  obj: unknown,
  prefix = ''
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return result;
  }

  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      result[fullKey] = value;
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      result[fullKey] = String(value);
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(result, flattenLocaleObject(value, fullKey));
    }
  }

  return result;
}

function findKeyLine(content: string, fullKey: string): number {
  const leafKey = fullKey.split('.').pop() ?? fullKey;
  const escaped = leafKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`"${escaped}"\\s*:`);
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i] ?? '')) {
      return i + 1;
    }
  }
  return 1;
}

function stripInterpolationTokens(text: string): string {
  return text
    .replace(/\{\{\s*[a-zA-Z0-9_.]+\s*\}\}/g, '')
    .replace(/%\{\s*[a-zA-Z0-9_.]+\s*\}/g, '')
    .replace(/\{\s*[a-zA-Z0-9_.]+\s*\}/g, '')
    .replace(/(^|[\s(]):([a-zA-Z_][a-zA-Z0-9_]*)\b/g, '$1');
}

export function extractPlaceholders(text: string): string[] {
  const found: string[] = [];

  // Double curly {{name}}
  const doubleCurlyRe = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = doubleCurlyRe.exec(text)) !== null) {
    if (m[1]) found.push(`{{${m[1]}}}`);
  }

  // Percent curly %{name}
  const pctCurlyRe = /%\{\s*([a-zA-Z0-9_.]+)\s*\}/g;
  while ((m = pctCurlyRe.exec(text)) !== null) {
    if (m[1]) found.push(`%{${m[1]}}`);
  }

  // Single curly {name} (excluding {{name}} and %{name})
  const withoutDoubleOrPct = text
    .replace(/\{\{\s*[a-zA-Z0-9_.]+\s*\}\}/g, '')
    .replace(/%\{\s*[a-zA-Z0-9_.]+\s*\}/g, '');
  const singleCurlyRe = /\{\s*([a-zA-Z0-9_.]+)\s*\}/g;
  while ((m = singleCurlyRe.exec(withoutDoubleOrPct)) !== null) {
    if (m[1]) found.push(`{${m[1]}}`);
  }

  // Laravel :param placeholders (skip URLs and timestamps like 12:30)
  const sanitizedForColon = text.replace(/https?:\/\/\S+/g, '');
  const laravelRe = /(^|[\s(\["'،,])(:[a-zA-Z_][a-zA-Z0-9_]*)\b/g;
  while ((m = laravelRe.exec(sanitizedForColon)) !== null) {
    if (m[2]) found.push(m[2]);
  }

  return found.sort();
}

function hasUnbalancedBraces(text: string): boolean {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth < 0) return true;
    }
  }
  return depth !== 0;
}

function looksUntranslatedEnglish(baseVal: string, targetVal: string): boolean {
  const trimmedTarget = targetVal.trim();
  if (!trimmedTarget || RTL_SCRIPT_RE.test(trimmedTarget)) {
    return false;
  }
  if (URL_OR_EMAIL_RE.test(trimmedTarget)) {
    return false;
  }
  const stripped = stripInterpolationTokens(trimmedTarget).trim();
  if (stripped.length < 12) {
    return false;
  }
  const asciiWords = stripped.match(/[A-Za-z]{2,}/g) ?? [];
  if (asciiWords.length < 2) {
    return false;
  }
  return trimmedTarget === baseVal.trim();
}

export function checkLocalePair(
  pair: LocalePair,
  config: RtlGuardConfig
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  let baseJson: unknown;
  let targetJson: unknown;
  try {
    baseJson = JSON.parse(pair.baseContent);
  } catch {
    return diagnostics;
  }
  try {
    targetJson = JSON.parse(pair.targetContent);
  } catch (err) {
    const sev = resolveRuleSeverity('i18n/mojibake-or-replacement-char', config);
    if (sev) {
      diagnostics.push({
        ruleId: 'i18n/mojibake-or-replacement-char',
        category: 'i18n',
        severity: sev,
        file: pair.targetFile,
        line: 1,
        column: 1,
        message: `Invalid JSON in RTL locale file: ${err instanceof Error ? err.message : String(err)}`,
        suggestion: 'Fix JSON syntax in the locale file.',
      });
    }
    return diagnostics;
  }

  const baseFlat = flattenLocaleObject(baseJson);
  const targetFlat = flattenLocaleObject(targetJson);

  const missingSev: Severity | null = resolveRuleSeverity('i18n/missing-translation-keys', config);
  const emptySev: Severity | null = resolveRuleSeverity('i18n/empty-or-untranslated-value', config);
  const interpSev: Severity | null = resolveRuleSeverity(
    'i18n/broken-interpolation-placeholders',
    config
  );

  for (const [key, baseVal] of Object.entries(baseFlat)) {
    if (!(key in targetFlat)) {
      if (missingSev) {
        diagnostics.push({
          ruleId: 'i18n/missing-translation-keys',
          category: 'i18n',
          severity: missingSev,
          file: pair.targetFile,
          line: 1,
          column: 1,
          message: `Missing translation key "${key}" for RTL locale "${pair.targetLocale}" (defined in ${pair.baseFile}).`,
          suggestion: `Add "${key}" translated into "${pair.targetLocale}".`,
        });
      }
      continue;
    }

    const targetVal = targetFlat[key] ?? '';
    const line = findKeyLine(pair.targetContent, key);

    if (emptySev) {
      const trimmed = targetVal.trim();
      if (trimmed.length === 0) {
        diagnostics.push({
          ruleId: 'i18n/empty-or-untranslated-value',
          category: 'i18n',
          severity: emptySev,
          file: pair.targetFile,
          line,
          column: 1,
          message: `Empty translation value for key "${key}" in locale "${pair.targetLocale}".`,
          snippet: `"${key}": "${targetVal}"`,
          suggestion: `Provide a "${pair.targetLocale}" translation for "${key}".`,
        });
      } else if (PLACEHOLDER_MARKER_RE.test(trimmed)) {
        diagnostics.push({
          ruleId: 'i18n/empty-or-untranslated-value',
          category: 'i18n',
          severity: emptySev,
          file: pair.targetFile,
          line,
          column: 1,
          message: `Unfinished placeholder marker "${trimmed}" for key "${key}" in locale "${pair.targetLocale}".`,
          snippet: `"${key}": "${targetVal}"`,
          suggestion: `Replace "${trimmed}" with a valid "${pair.targetLocale}" translation.`,
        });
      } else if (looksUntranslatedEnglish(baseVal, targetVal)) {
        diagnostics.push({
          ruleId: 'i18n/empty-or-untranslated-value',
          category: 'i18n',
          severity: emptySev,
          file: pair.targetFile,
          line,
          column: 1,
          message: `Key "${key}" in "${pair.targetLocale}" appears untranslated (matches base locale "${config.baseLocale}").`,
          snippet: `"${key}": "${targetVal}"`,
          suggestion: `Translate "${key}" into "${pair.targetLocale}".`,
        });
      }
    }

    if (interpSev) {
      if (hasUnbalancedBraces(targetVal)) {
        diagnostics.push({
          ruleId: 'i18n/broken-interpolation-placeholders',
          category: 'i18n',
          severity: interpSev,
          file: pair.targetFile,
          line,
          column: 1,
          message: `Malformed or unclosed interpolation brace in key "${key}" (${pair.targetLocale}).`,
          snippet: `"${key}": "${targetVal}"`,
          suggestion: 'Fix brace matching to match the base locale placeholders.',
        });
      } else {
        const expected = extractPlaceholders(baseVal);
        const actual = extractPlaceholders(targetVal);
        if (expected.join('|') !== actual.join('|')) {
          diagnostics.push({
            ruleId: 'i18n/broken-interpolation-placeholders',
            category: 'i18n',
            severity: interpSev,
            file: pair.targetFile,
            line,
            column: 1,
            message: `Interpolation placeholder mismatch for key "${key}": expected [${expected.join(', ') || 'none'}], found [${actual.join(', ') || 'none'}].`,
            snippet: `"${key}": "${targetVal}"`,
            suggestion: `Keep placeholders identical to ${pair.baseFile}: ${expected.join(', ') || 'none'}.`,
          });
        }
      }
    }
  }

  return diagnostics;
}
