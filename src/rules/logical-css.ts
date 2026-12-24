import type { Diagnostic, Severity } from '../types.js';

const CSS_PHYSICAL_PROPS: Array<{ prop: string; logical: string }> = [
  { prop: 'margin-left', logical: 'margin-inline-start' },
  { prop: 'margin-right', logical: 'margin-inline-end' },
  { prop: 'padding-left', logical: 'padding-inline-start' },
  { prop: 'padding-right', logical: 'padding-inline-end' },
  { prop: 'border-left-width', logical: 'border-inline-start-width' },
  { prop: 'border-left-style', logical: 'border-inline-start-style' },
  { prop: 'border-left-color', logical: 'border-inline-start-color' },
  { prop: 'border-left', logical: 'border-inline-start' },
  { prop: 'border-right-width', logical: 'border-inline-end-width' },
  { prop: 'border-right-style', logical: 'border-inline-end-style' },
  { prop: 'border-right-color', logical: 'border-inline-end-color' },
  { prop: 'border-right', logical: 'border-inline-end' },
  { prop: 'border-top-left-radius', logical: 'border-start-start-radius' },
  { prop: 'border-top-right-radius', logical: 'border-start-end-radius' },
  { prop: 'border-bottom-left-radius', logical: 'border-end-start-radius' },
  { prop: 'border-bottom-right-radius', logical: 'border-end-end-radius' },
  { prop: 'scroll-margin-left', logical: 'scroll-margin-inline-start' },
  { prop: 'scroll-margin-right', logical: 'scroll-margin-inline-end' },
  { prop: 'scroll-padding-left', logical: 'scroll-padding-inline-start' },
  { prop: 'scroll-padding-right', logical: 'scroll-padding-inline-end' },
  { prop: 'left', logical: 'inset-inline-start' },
  { prop: 'right', logical: 'inset-inline-end' },
];

const CSS_PHYSICAL_VALUE_PROPS: Array<{ prop: string; values: Record<string, string> }> = [
  { prop: 'text-align', values: { left: 'start', right: 'end' } },
  { prop: 'float', values: { left: 'inline-start', right: 'inline-end' } },
  { prop: 'clear', values: { left: 'inline-start', right: 'inline-end' } },
];

const INLINE_STYLE_PHYSICAL_PROPS: Array<{ prop: string; logical: string }> = [
  { prop: 'marginLeft', logical: 'marginInlineStart' },
  { prop: 'marginRight', logical: 'marginInlineEnd' },
  { prop: 'paddingLeft', logical: 'paddingInlineStart' },
  { prop: 'paddingRight', logical: 'paddingInlineEnd' },
  { prop: 'borderLeft', logical: 'borderInlineStart' },
  { prop: 'borderLeftWidth', logical: 'borderInlineStartWidth' },
  { prop: 'borderLeftColor', logical: 'borderInlineStartColor' },
  { prop: 'borderLeftStyle', logical: 'borderInlineStartStyle' },
  { prop: 'borderRight', logical: 'borderInlineEnd' },
  { prop: 'borderRightWidth', logical: 'borderInlineEndWidth' },
  { prop: 'borderRightColor', logical: 'borderInlineEndColor' },
  { prop: 'borderRightStyle', logical: 'borderInlineEndStyle' },
  { prop: 'borderTopLeftRadius', logical: 'borderStartStartRadius' },
  { prop: 'borderTopRightRadius', logical: 'borderStartEndRadius' },
  { prop: 'borderBottomLeftRadius', logical: 'borderEndStartRadius' },
  { prop: 'borderBottomRightRadius', logical: 'borderEndEndRadius' },
  { prop: 'left', logical: 'insetInlineStart' },
  { prop: 'right', logical: 'insetInlineEnd' },
];

const INLINE_STYLE_VALUE_PROPS: Array<{ prop: string; values: Record<string, string> }> = [
  { prop: 'textAlign', values: { left: 'start', right: 'end' } },
  { prop: 'float', values: { left: 'inline-start', right: 'inline-end' } },
  { prop: 'clear', values: { left: 'inline-start', right: 'inline-end' } },
];

const DIR_SCOPED_SELECTOR_RE = /(?:\[dir\s*=\s*["']?(?:rtl|ltr)["']?\]|:dir\((?:rtl|ltr)\))/i;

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

function stripCssCommentsPreserveLines(content: string): string {
  return content.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\r\n]/g, ' '));
}

function computeDirScopedRanges(maskedCss: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  let braceDepth = 0;
  let scopedDepth: number | null = null;
  let scopedStart = -1;
  let selectorBuffer = '';

  for (let i = 0; i < maskedCss.length; i++) {
    const ch = maskedCss[i];
    if (ch === '{') {
      if (scopedDepth === null && DIR_SCOPED_SELECTOR_RE.test(selectorBuffer)) {
        scopedDepth = braceDepth + 1;
        scopedStart = i;
      }
      braceDepth++;
      selectorBuffer = '';
    } else if (ch === '}') {
      if (scopedDepth !== null && braceDepth === scopedDepth) {
        ranges.push({ start: scopedStart, end: i });
        scopedDepth = null;
        scopedStart = -1;
      }
      braceDepth = Math.max(0, braceDepth - 1);
      selectorBuffer = '';
    } else if (ch === ';') {
      selectorBuffer = '';
    } else {
      selectorBuffer += ch;
    }
  }

  return ranges;
}

function isInRanges(index: number, ranges: Array<{ start: number; end: number }>): boolean {
  for (const r of ranges) {
    if (index >= r.start && index <= r.end) {
      return true;
    }
  }
  return false;
}

export function checkLogicalCss(
  filePath: string,
  content: string,
  severity: Severity
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const masked = stripCssCommentsPreserveLines(content);
  const dirRanges = computeDirScopedRanges(masked);

  // Match CSS declarations: property: value;
  const propNames = CSS_PHYSICAL_PROPS.map((p) => p.prop).join('|');
  const propRe = new RegExp(`(^|[\\s{;])(${propNames})\\s*:`, 'gim');

  let match: RegExpExecArray | null;
  while ((match = propRe.exec(masked)) !== null) {
    const prefix = match[1] ?? '';
    const rawProp = match[2] ?? '';
    const propStart = match.index + prefix.length;

    if (isInRanges(propStart, dirRanges)) {
      continue;
    }

    // Ensure not preceded by `--` (CSS custom property) or `-`
    if (propStart > 0 && masked[propStart - 1] === '-') {
      continue;
    }

    const lower = rawProp.toLowerCase();
    const mapping = CSS_PHYSICAL_PROPS.find((p) => p.prop === lower);
    if (!mapping) {
      continue;
    }

    const { line, column, snippet } = getLineCol(content, propStart);
    diagnostics.push({
      ruleId: 'logical/css-physical-property',
      category: 'logical',
      severity,
      file: filePath,
      line,
      column,
      message: `Physical CSS property "${rawProp}" does not flip automatically in RTL.`,
      snippet,
      suggestion: `Replace "${rawProp}" with logical property "${mapping.logical}".`,
    });
  }

  const valPropNames = CSS_PHYSICAL_VALUE_PROPS.map((p) => p.prop).join('|');
  const valRe = new RegExp(`(^|[\\s{;])(${valPropNames})\\s*:\\s*(left|right)\\b`, 'gim');
  while ((match = valRe.exec(masked)) !== null) {
    const prefix = match[1] ?? '';
    const rawProp = match[2] ?? '';
    const rawVal = match[3] ?? '';
    const propStart = match.index + prefix.length;

    if (isInRanges(propStart, dirRanges)) {
      continue;
    }
    if (propStart > 0 && masked[propStart - 1] === '-') {
      continue;
    }

    const entry = CSS_PHYSICAL_VALUE_PROPS.find((p) => p.prop === rawProp.toLowerCase());
    const logicalVal = entry?.values[rawVal.toLowerCase()];
    if (!logicalVal) {
      continue;
    }

    const { line, column, snippet } = getLineCol(content, propStart);
    diagnostics.push({
      ruleId: 'logical/css-physical-property',
      category: 'logical',
      severity,
      file: filePath,
      line,
      column,
      message: `Physical CSS value "${rawProp}: ${rawVal}" is direction-dependent.`,
      snippet,
      suggestion: `Use "${rawProp}: ${logicalVal}" for automatic RTL/LTR adaptation.`,
    });
  }

  return diagnostics;
}

export function checkInlineStylePhysicalProps(
  filePath: string,
  content: string,
  severity: Severity
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const styleBlockRe = /style\s*=\s*\{\s*\{([\s\S]*?)\}\s*\}/g;

  let blockMatch: RegExpExecArray | null;
  while ((blockMatch = styleBlockRe.exec(content)) !== null) {
    const blockBody = blockMatch[1] ?? '';
    const bodyOffset = blockMatch.index + blockMatch[0].indexOf(blockBody);

    const inlinePropNames = INLINE_STYLE_PHYSICAL_PROPS.map((p) => p.prop).join('|');
    const propRe = new RegExp(`\\b(${inlinePropNames})\\s*:`, 'g');
    let propMatch: RegExpExecArray | null;
    while ((propMatch = propRe.exec(blockBody)) !== null) {
      const rawProp = propMatch[1] ?? '';
      const mapping = INLINE_STYLE_PHYSICAL_PROPS.find((p) => p.prop === rawProp);
      if (!mapping) continue;

      const absIndex = bodyOffset + propMatch.index;
      const { line, column, snippet } = getLineCol(content, absIndex);
      diagnostics.push({
        ruleId: 'logical/css-physical-property',
        category: 'logical',
        severity,
        file: filePath,
        line,
        column,
        message: `Physical inline style "${rawProp}" does not adapt to RTL.`,
        snippet,
        suggestion: `Replace "${rawProp}" with "${mapping.logical}".`,
      });
    }

    const valNames = INLINE_STYLE_VALUE_PROPS.map((p) => p.prop).join('|');
    const valRe = new RegExp(`\\b(${valNames})\\s*:\\s*['"](left|right)['"]`, 'g');
    while ((propMatch = valRe.exec(blockBody)) !== null) {
      const rawProp = propMatch[1] ?? '';
      const rawVal = propMatch[2] ?? '';
      const entry = INLINE_STYLE_VALUE_PROPS.find((p) => p.prop === rawProp);
      const logicalVal = entry?.values[rawVal];
      if (!logicalVal) continue;

      const absIndex = bodyOffset + propMatch.index;
      const { line, column, snippet } = getLineCol(content, absIndex);
      diagnostics.push({
        ruleId: 'logical/css-physical-property',
        category: 'logical',
        severity,
        file: filePath,
        line,
        column,
        message: `Physical inline style "${rawProp}: '${rawVal}'" is direction-dependent.`,
        snippet,
        suggestion: `Use "${rawProp}: '${logicalVal}'" instead.`,
      });
    }
  }

  return diagnostics;
}
