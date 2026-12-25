import type { Diagnostic, Severity } from '../types.js';

interface TailwindReplacement {
  pattern: RegExp;
  replace: (match: RegExpMatchArray) => string;
}

const TAILWIND_PHYSICAL_RULES: TailwindReplacement[] = [
  { pattern: /^(-?)ml-(.+)$/, replace: (m) => `${m[1] ?? ''}ms-${m[2] ?? ''}` },
  { pattern: /^(-?)mr-(.+)$/, replace: (m) => `${m[1] ?? ''}me-${m[2] ?? ''}` },
  { pattern: /^(-?)pl-(.+)$/, replace: (m) => `${m[1] ?? ''}ps-${m[2] ?? ''}` },
  { pattern: /^(-?)pr-(.+)$/, replace: (m) => `${m[1] ?? ''}pe-${m[2] ?? ''}` },
  { pattern: /^(-?)scroll-ml-(.+)$/, replace: (m) => `${m[1] ?? ''}scroll-ms-${m[2] ?? ''}` },
  { pattern: /^(-?)scroll-mr-(.+)$/, replace: (m) => `${m[1] ?? ''}scroll-me-${m[2] ?? ''}` },
  { pattern: /^(-?)scroll-pl-(.+)$/, replace: (m) => `${m[1] ?? ''}scroll-ps-${m[2] ?? ''}` },
  { pattern: /^(-?)scroll-pr-(.+)$/, replace: (m) => `${m[1] ?? ''}scroll-pe-${m[2] ?? ''}` },
  { pattern: /^(-?)left-(.+)$/, replace: (m) => `${m[1] ?? ''}start-${m[2] ?? ''}` },
  { pattern: /^(-?)right-(.+)$/, replace: (m) => `${m[1] ?? ''}end-${m[2] ?? ''}` },
  { pattern: /^text-left$/, replace: () => 'text-start' },
  { pattern: /^text-right$/, replace: () => 'text-end' },
  { pattern: /^float-left$/, replace: () => 'float-start' },
  { pattern: /^float-right$/, replace: () => 'float-end' },
  { pattern: /^clear-left$/, replace: () => 'clear-start' },
  { pattern: /^clear-right$/, replace: () => 'clear-end' },
  { pattern: /^border-l(?:-(.+))?$/, replace: (m) => (m[1] ? `border-s-${m[1]}` : 'border-s') },
  { pattern: /^border-r(?:-(.+))?$/, replace: (m) => (m[1] ? `border-e-${m[1]}` : 'border-e') },
  { pattern: /^rounded-tl(?:-(.+))?$/, replace: (m) => (m[1] ? `rounded-ss-${m[1]}` : 'rounded-ss') },
  { pattern: /^rounded-tr(?:-(.+))?$/, replace: (m) => (m[1] ? `rounded-se-${m[1]}` : 'rounded-se') },
  { pattern: /^rounded-bl(?:-(.+))?$/, replace: (m) => (m[1] ? `rounded-es-${m[1]}` : 'rounded-es') },
  { pattern: /^rounded-br(?:-(.+))?$/, replace: (m) => (m[1] ? `rounded-ee-${m[1]}` : 'rounded-ee') },
  { pattern: /^rounded-l(?:-(.+))?$/, replace: (m) => (m[1] ? `rounded-s-${m[1]}` : 'rounded-s') },
  { pattern: /^rounded-r(?:-(.+))?$/, replace: (m) => (m[1] ? `rounded-e-${m[1]}` : 'rounded-e') },
];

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

function getLogicalSuggestion(token: string): string | null {
  const parts = token.split(':');
  const utility = parts[parts.length - 1] ?? '';
  const variants = parts.slice(0, -1);

  if (variants.some((v) => v === 'rtl' || v === 'ltr')) {
    return null;
  }

  for (const rule of TAILWIND_PHYSICAL_RULES) {
    const match = rule.pattern.exec(utility);
    if (match) {
      const logicalUtility = rule.replace(match);
      return variants.length > 0 ? `${variants.join(':')}:${logicalUtility}` : logicalUtility;
    }
  }

  return null;
}

function getReverseSuggestion(token: string, segmentTokens: Set<string>): string | null {
  const parts = token.split(':');
  const utility = parts[parts.length - 1] ?? '';
  const variants = parts.slice(0, -1);

  if (variants.some((v) => v === 'rtl' || v === 'ltr')) {
    return null;
  }

  const family = /^-?space-x-(?!reverse$).+$/.test(utility)
    ? 'space-x'
    : /^divide-x(?:-(?!reverse$).+)?$/.test(utility)
      ? 'divide-x'
      : null;
  if (!family) {
    return null;
  }

  const reverse = `${family}-reverse`;
  const scopedReverse = [...variants, reverse].join(':');
  const rtlReverse = [...variants, 'rtl', reverse].join(':');
  const rtlFirstReverse = ['rtl', ...variants, reverse].join(':');

  if ([reverse, `rtl:${reverse}`, scopedReverse, rtlReverse, rtlFirstReverse]
    .some((companion) => segmentTokens.has(companion))) {
    return null;
  }

  return rtlReverse;
}

interface ClassSegment {
  value: string;
  offset: number;
}

function extractClassSegments(content: string): ClassSegment[] {
  const segments: ClassSegment[] = [];

  // class="..." / className="..."
  const attrQuotedRe = /\b(?:class|className)\s*=\s*(["'])([\s\S]*?)\1/g;
  let m: RegExpExecArray | null;
  while ((m = attrQuotedRe.exec(content)) !== null) {
    const val = m[2] ?? '';
    const offset = m.index + m[0].indexOf(val);
    segments.push({ value: val, offset });
  }

  // className={'...'} or className={`...`}
  const jsxExprRe = /\b(?:class|className)\s*=\s*\{([\s\S]*?)\}/g;
  while ((m = jsxExprRe.exec(content)) !== null) {
    const exprBody = m[1] ?? '';
    const exprOffset = m.index + m[0].indexOf(exprBody);
    const stringLiteralRe = /(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
    let sm: RegExpExecArray | null;
    while ((sm = stringLiteralRe.exec(exprBody)) !== null) {
      const lit = sm[2] ?? '';
      // Strip ${...} expressions so JS identifiers inside template literals aren't parsed as class tokens
      const cleaned = lit.replace(/\$\{[\s\S]*?\}/g, (expr) => ' '.repeat(expr.length));
      const litOffset = exprOffset + sm.index + 1;
      segments.push({ value: cleaned, offset: litOffset });
    }
  }

  // clsx(...), cn(...), twMerge(...), cva(...)
  const helperCallRe = /\b(?:clsx|cn|twMerge|cva)\s*\(([\s\S]*?)\)/g;
  while ((m = helperCallRe.exec(content)) !== null) {
    const argsBody = m[1] ?? '';
    const argsOffset = m.index + m[0].indexOf(argsBody);
    const stringLiteralRe = /(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
    let sm: RegExpExecArray | null;
    while ((sm = stringLiteralRe.exec(argsBody)) !== null) {
      const lit = sm[2] ?? '';
      const cleaned = lit.replace(/\$\{[\s\S]*?\}/g, (expr) => ' '.repeat(expr.length));
      const litOffset = argsOffset + sm.index + 1;
      segments.push({ value: cleaned, offset: litOffset });
    }
  }

  return segments;
}

export function checkLogicalTailwind(
  filePath: string,
  content: string,
  severity: Severity
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const seenOffsets = new Set<number>();
  const segments = extractClassSegments(content);

  for (const seg of segments) {
    const segmentTokens = new Set(seg.value.match(/\S+/g) ?? []);
    const tokenRe = /\S+/g;
    let tm: RegExpExecArray | null;
    while ((tm = tokenRe.exec(seg.value)) !== null) {
      const token = tm[0];
      const absOffset = seg.offset + tm.index;
      if (seenOffsets.has(absOffset)) {
        continue;
      }

      const suggestion = getLogicalSuggestion(token);
      const reverseSuggestion = getReverseSuggestion(token, segmentTokens);
      if (!suggestion && !reverseSuggestion) {
        continue;
      }

      seenOffsets.add(absOffset);
      const { line, column, snippet } = getLineCol(content, absOffset);
      diagnostics.push({
        ruleId: 'logical/tailwind-physical-class',
        category: 'logical',
        severity,
        file: filePath,
        line,
        column,
        message: reverseSuggestion
          ? `Horizontal Tailwind utility "${token}" is missing an RTL reverse companion.`
          : `Physical Tailwind utility "${token}" does not flip automatically in RTL.`,
        snippet,
        suggestion: reverseSuggestion
          ? `Add "${reverseSuggestion}" alongside "${token}".`
          : `Replace "${token}" with logical utility "${suggestion}".`,
      });
    }
  }

  return diagnostics;
}
