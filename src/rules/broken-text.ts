import type { Diagnostic, Severity } from '../types.js';

// Matches UTF-8 bytes of Arabic (0xD8 0x80..0xBF, 0xD9 0x80..0xBF) misdecoded as Latin-1/Windows-1252.
// Require at least 2 consecutive pairs to avoid false positives on isolated European accented characters.
const ARABIC_MOJIBAKE_RE = /[\u00D8\u00D9][\u0080-\u00BF](?:[\u00D8\u00D9][\u0080-\u00BF]){1,}/;
const REPLACEMENT_CHAR_RE = /\uFFFD/;
const PRESENTATION_FORM_RE = /[\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function checkBrokenText(
  filePath: string,
  content: string,
  severity: Severity
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i] ?? '';
    if (!lineText) {
      continue;
    }

    const repMatch = REPLACEMENT_CHAR_RE.exec(lineText);
    if (repMatch) {
      diagnostics.push({
        ruleId: 'i18n/mojibake-or-replacement-char',
        category: 'i18n',
        severity,
        file: filePath,
        line: i + 1,
        column: repMatch.index + 1,
        message: 'Unicode replacement character (U+FFFD) found — likely corrupted UTF-8 text.',
        snippet: lineText.trim(),
        suggestion: 'Re-save the file as UTF-8 and restore the corrupted characters.',
      });
      continue;
    }

    const mojibakeMatch = ARABIC_MOJIBAKE_RE.exec(lineText);
    if (mojibakeMatch) {
      diagnostics.push({
        ruleId: 'i18n/mojibake-or-replacement-char',
        category: 'i18n',
        severity,
        file: filePath,
        line: i + 1,
        column: mojibakeMatch.index + 1,
        message: `Corrupted Arabic UTF-8 mojibake sequence detected ("${mojibakeMatch[0]}").`,
        snippet: lineText.trim(),
        suggestion: 'Decode/re-encode the string as UTF-8 instead of Latin-1/Windows-1252.',
      });
      continue;
    }

    const presMatch = PRESENTATION_FORM_RE.exec(lineText);
    if (presMatch) {
      diagnostics.push({
        ruleId: 'i18n/mojibake-or-replacement-char',
        category: 'i18n',
        severity,
        file: filePath,
        line: i + 1,
        column: presMatch.index + 1,
        message: 'Arabic Presentation Forms glyph detected — text may render disconnected or fail search/shaping.',
        snippet: lineText.trim(),
        suggestion: 'Normalize Arabic characters to standard Unicode block U+0600..U+06FF.',
      });
    }
  }

  return diagnostics;
}
