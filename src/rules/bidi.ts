import type { Diagnostic, Severity } from '../types.js';

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/;
const RTL_CONTEXT_HINT_RE =
  /(?:\bdir\s*=\s*["']rtl["']|lang\s*=\s*["'](?:ar|he|fa|ur)\b|['"](?:ar|he|fa|ur)['"]|\bisRtl\b|\brtl\b)/i;

const OVERRIDE_CHARS = new Set(['\u202D', '\u202E']);
const EMBED_OPEN_CHARS = new Set(['\u202A', '\u202B']);
const EMBED_CLOSE_CHAR = '\u202C';
const ISOLATE_OPEN_CHARS = new Set(['\u2066', '\u2067', '\u2068']);
const ISOLATE_CLOSE_CHAR = '\u2069';

function getLineCol(content: string, index: number): { line: number; column: number; snippet: string } {
  const before = content.slice(0, index);
  const lines = before.split(/\r?\n/);
  const line = lines.length;
  const lastLine = lines[line - 1] ?? '';
  const column = lastLine.length + 1;
  const allLines = content.split(/\r?\n/);
  const snippet = (allLines[line - 1] ?? '').trim();
  return { line, column, snippet };
}

function formatCodePoint(ch: string): string {
  const code = ch.codePointAt(0) ?? 0;
  return `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
}

export function checkUnsafeBidiChars(
  filePath: string,
  content: string,
  severity: Severity
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const lines = content.split(/\r?\n/);

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const lineText = lines[lineIdx] ?? '';
    let embedBalance = 0;
    let isolateBalance = 0;
    let firstUnbalancedEmbedCol: number | null = null;
    let firstUnbalancedIsolateCol: number | null = null;

    for (let colIdx = 0; colIdx < lineText.length; colIdx++) {
      const ch = lineText[colIdx] ?? '';
      if (OVERRIDE_CHARS.has(ch)) {
        diagnostics.push({
          ruleId: 'bidi/unsafe-control-chars',
          category: 'bidi',
          severity,
          file: filePath,
          line: lineIdx + 1,
          column: colIdx + 1,
          message: `Unsafe Unicode bidirectional override character (${formatCodePoint(ch)}) detected (Trojan Source risk).`,
          snippet: lineText.trim(),
          suggestion: 'Remove LRO/RLO override control characters and use explicit HTML/CSS dir attributes or balanced Unicode isolates.',
        });
      } else if (EMBED_OPEN_CHARS.has(ch)) {
        if (firstUnbalancedEmbedCol === null) {
          firstUnbalancedEmbedCol = colIdx + 1;
        }
        embedBalance++;
      } else if (ch === EMBED_CLOSE_CHAR) {
        if (embedBalance === 0) {
          diagnostics.push({
            ruleId: 'bidi/unsafe-control-chars',
            category: 'bidi',
            severity,
            file: filePath,
            line: lineIdx + 1,
            column: colIdx + 1,
            message: `Unmatched Unicode Pop Directional Formatting (${formatCodePoint(ch)}) without opening LRE/RLE.`,
            snippet: lineText.trim(),
            suggestion: 'Remove orphan PDF (U+202C) or balance bidirectional embedding characters.',
          });
        } else {
          embedBalance--;
          if (embedBalance === 0) {
            firstUnbalancedEmbedCol = null;
          }
        }
      } else if (ISOLATE_OPEN_CHARS.has(ch)) {
        if (firstUnbalancedIsolateCol === null) {
          firstUnbalancedIsolateCol = colIdx + 1;
        }
        isolateBalance++;
      } else if (ch === ISOLATE_CLOSE_CHAR) {
        if (isolateBalance === 0) {
          diagnostics.push({
            ruleId: 'bidi/unsafe-control-chars',
            category: 'bidi',
            severity,
            file: filePath,
            line: lineIdx + 1,
            column: colIdx + 1,
            message: `Unmatched Unicode Pop Directional Isolate (${formatCodePoint(ch)}) without opening LRI/RLI/FSI.`,
            snippet: lineText.trim(),
            suggestion: 'Remove orphan PDI (U+2069) or pair every isolate with U+2069.',
          });
        } else {
          isolateBalance--;
          if (isolateBalance === 0) {
            firstUnbalancedIsolateCol = null;
          }
        }
      }
    }

    if (embedBalance > 0 && firstUnbalancedEmbedCol !== null) {
      diagnostics.push({
        ruleId: 'bidi/unsafe-control-chars',
        category: 'bidi',
        severity,
        file: filePath,
        line: lineIdx + 1,
        column: firstUnbalancedEmbedCol,
        message: 'Unclosed Unicode bidirectional embedding character (missing U+202C PDF).',
        snippet: lineText.trim(),
        suggestion: 'Close embeddings with U+202C or prefer isolated CSS/HTML `dir="auto"`.',
      });
    }

    if (isolateBalance > 0 && firstUnbalancedIsolateCol !== null) {
      diagnostics.push({
        ruleId: 'bidi/unsafe-control-chars',
        category: 'bidi',
        severity,
        file: filePath,
        line: lineIdx + 1,
        column: firstUnbalancedIsolateCol,
        message: 'Unclosed Unicode bidirectional isolate character (missing U+2069 PDI).',
        snippet: lineText.trim(),
        suggestion: 'Close every LRI/RLI/FSI isolate with U+2069 (PDI).',
      });
    }
  }

  return diagnostics;
}

export function checkMissingHtmlDir(
  filePath: string,
  content: string,
  severity: Severity
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const htmlTagRe = /<html\b([^>]*)>/gi;

  let match: RegExpExecArray | null;
  while ((match = htmlTagRe.exec(content)) !== null) {
    const attrs = match[1] ?? '';
    const hasDirAttr = /(?:^|\s)(?:dir|:dir|v-bind:dir)\s*=|\{\s*\.\.\./i.test(attrs);
    if (!hasDirAttr) {
      const { line, column, snippet } = getLineCol(content, match.index);
      diagnostics.push({
        ruleId: 'bidi/missing-html-dir',
        category: 'bidi',
        severity,
        file: filePath,
        line,
        column,
        message: 'Root <html> element is missing a `dir` attribute (`dir="rtl" | "ltr" | {dir}`).',
        snippet,
        suggestion: 'Add an explicit `dir` attribute to <html> (e.g. `dir={locale === "ar" ? "rtl" : "ltr"}` or `dir="{{ app()->getLocale() === \'ar\' ? \'rtl\' : \'ltr\' }}"`).',
      });
    }
  }

  return diagnostics;
}

export function checkHardcodedLtrOnRtlContext(
  filePath: string,
  content: string,
  severity: Severity,
  isStylesheet: boolean
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  if (isStylesheet) {
    const bidiOverrideRe = /\bunicode-bidi\s*:\s*bidi-override\b/gi;
    let m: RegExpExecArray | null;
    while ((m = bidiOverrideRe.exec(content)) !== null) {
      const { line, column, snippet } = getLineCol(content, m.index);
      diagnostics.push({
        ruleId: 'bidi/hardcoded-ltr-on-rtl-context',
        category: 'bidi',
        severity,
        file: filePath,
        line,
        column,
        message: '`unicode-bidi: bidi-override` forces character reordering and breaks Arabic/mixed text.',
        snippet,
        suggestion: 'Use `unicode-bidi: isolate` or `plaintext` instead of `bidi-override`.',
      });
    }
    return diagnostics;
  }

  const hasRtlHint = ARABIC_CHAR_RE.test(content) || RTL_CONTEXT_HINT_RE.test(content);
  if (!hasRtlHint) {
    return diagnostics;
  }

  const hardcodedRootLtrRe = /<(html|body|main)\b[^>]*\bdir\s*=\s*["']ltr["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = hardcodedRootLtrRe.exec(content)) !== null) {
    const tag = m[1] ?? 'html';
    const { line, column, snippet } = getLineCol(content, m.index);
    diagnostics.push({
      ruleId: 'bidi/hardcoded-ltr-on-rtl-context',
      category: 'bidi',
      severity,
      file: filePath,
      line,
      column,
      message: `Hardcoded \`dir="ltr"\` on <${tag}> inside a file with RTL/Arabic context.`,
      snippet,
      suggestion: `Bind \`dir\` dynamically based on active locale instead of hardcoding \`dir="ltr"\` on <${tag}>.`,
    });
  }

  return diagnostics;
}

export function checkUnisolatedMixedInput(
  filePath: string,
  content: string,
  severity: Severity
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const inputTagRe = /<input\b([\s\S]*?)>/gi;

  let m: RegExpExecArray | null;
  while ((m = inputTagRe.exec(content)) !== null) {
    const attrs = m[1] ?? '';
    const typeMatch = /\btype\s*=\s*["'](tel|email|url)["']/i.exec(attrs);
    if (!typeMatch) {
      continue;
    }

    const hasDir = /\bdir\s*=|:dir\s*=|\{\s*\.\.\./i.test(attrs);
    if (!hasDir) {
      const inputType = typeMatch[1] ?? 'tel';
      const { line, column, snippet } = getLineCol(content, m.index);
      diagnostics.push({
        ruleId: 'bidi/unisolated-mixed-interpolation',
        category: 'bidi',
        severity,
        file: filePath,
        line,
        column,
        message: `<input type="${inputType}"> is missing \`dir="ltr"\` (phone/email/URL inputs scramble in RTL without explicit LTR direction).`,
        snippet,
        suggestion: `Add \`dir="ltr"\` to <input type="${inputType}"> (and use \`text-start\` or \`rtl:text-right\` if right alignment is desired).`,
      });
    }
  }

  return diagnostics;
}
