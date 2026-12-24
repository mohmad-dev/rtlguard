import type { RuleId } from './types.js';

const IGNORE_CURRENT_RE = /rtlguard-ignore(?:\s+([a-z0-9/,-]+(?:\s+[a-z0-9/,-]+)*))?/i;
const IGNORE_NEXT_RE = /rtlguard-disable-next-line(?:\s+([a-z0-9/,-]+(?:\s+[a-z0-9/,-]+)*))?/i;

function matchesRuleScope(scopeText: string | undefined, ruleId: RuleId): boolean {
  if (!scopeText) {
    return true;
  }
  const cleaned = scopeText
    .replace(/\*\/|--\}\}|-->/g, '')
    .trim();
  if (!cleaned) {
    return true;
  }
  const tokens = cleaned
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) {
    return true;
  }
  return tokens.includes(ruleId);
}

/**
 * Checks whether a 1-based line number is suppressed via an inline
 * `rtlguard-ignore` on the same line or `rtlguard-disable-next-line`
 * on the preceding line.
 */
export function isLineIgnored(lines: string[], lineNumber1Based: number, ruleId: RuleId): boolean {
  const currentLine = lines[lineNumber1Based - 1];
  if (currentLine) {
    const currentMatch = IGNORE_CURRENT_RE.exec(currentLine);
    if (currentMatch && matchesRuleScope(currentMatch[1], ruleId)) {
      return true;
    }
  }

  if (lineNumber1Based > 1) {
    const prevLine = lines[lineNumber1Based - 2];
    if (prevLine) {
      const nextMatch = IGNORE_NEXT_RE.exec(prevLine);
      if (nextMatch && matchesRuleScope(nextMatch[1], ruleId)) {
        return true;
      }
    }
  }

  return false;
}
