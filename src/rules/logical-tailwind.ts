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

// Split literal array/object members without interpreting their expressions.
// Quoted text and nested brackets can contain commas of their own.
function splitBindingMembers(value: string): ClassSegment[] | null {
  const members: ClassSegment[] = [];
  const closing: string[] = [];
  let quote = '';
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const c = value[i] ?? '';
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'" || c === '\x60') quote = c;
    else if (c === '/' && (value[i + 1] === '/' || value[i + 1] === '*')) return null;
    else if (c === '(' || c === '[' || c === '{') {
      closing.push(c === '(' ? ')' : c === '[' ? ']' : '}');
    } else if (c === ')' || c === ']' || c === '}') {
      if (closing.pop() !== c) return null;
    } else if (c === ',' && closing.length === 0) {
      members.push({ value: value.slice(start, i), offset: start });
      start = i + 1;
    }
  }
  if (quote || closing.length) return null;
  members.push({ value: value.slice(start), offset: start });
  return members;
}

// Only statically readable class strings, array items and quoted object keys.
// Do not treat arbitrary JS strings in conditions/calls as class names.
function extractVueBinding(value: string, offset: number, depth = 0): ClassSegment[] {
  if (depth > 20) return [];
  const trimmed = value.trim();
  const start = offset + value.length - value.trimStart().length;
  const literal = /^(["'])((?:(?!\1|\\)[\s\S])*)\1$/.exec(trimmed);
  if (literal) return [{ value: literal[2] ?? '', offset: start + 1 }];
  const array = trimmed.startsWith('[') && trimmed.endsWith(']');
  const object = trimmed.startsWith('{') && trimmed.endsWith('}');
  if (!array && !object) return [];
  const members = splitBindingMembers(trimmed.slice(1, -1));
  if (!members) return [];
  const result: ClassSegment[] = [];
  for (const member of members) {
    const memberOffset = start + 1 + member.offset;
    if (array) {
      result.push(...extractVueBinding(member.value, memberOffset, depth + 1));
    } else {
      const key = /^\s*(["'])((?:(?!\1|\\)[\s\S])*)\1\s*:/.exec(member.value);
      if (key) {
        const whitespace = member.value.length - member.value.trimStart().length;
        result.push({ value: key[2] ?? '', offset: memberOffset + whitespace + 1 });
      }
    }
  }
  return result;
}

function extractVueClassSegments(content: string): ClassSegment[] {
  const segments: ClassSegment[] = [];
  // Mask non-template code and comments, retaining absolute offsets.
  const masked = content.replace(
    /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    (block) => ' '.repeat(block.length)
  );
  const tags = /<\/?[A-Za-z][\w:.-]*(?:[^>"']|"[^"]*"|'[^']*')*>/g;
  let depth = 0;
  for (const tag of masked.matchAll(tags)) {
    const text = tag[0];
    if (/^<\/template\s*>$/i.test(text)) {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (text.startsWith('</')) continue;
    const template = /^<template(?=[\s/>])/i.test(text);
    if (template) {
      if (!/\/>$/.test(text)) depth++;
    }
    if (depth === 0) continue;
    // Consume each entire attribute, including unrelated quoted values.
    const attributes = /\s+([^\s=/>]+)(?:\s*=\s*(?:(["'])([\s\S]*?)\2|([^\s>]+)))?/g;
    for (const attr of text.matchAll(attributes)) {
      const name = attr[1];
      if (name !== 'class' && name !== ':class' && name !== 'v-bind:class') continue;
      const value = attr[3] ?? attr[4];
      if (value === undefined) continue;
      const offset = (tag.index ?? 0) + (attr.index ?? 0) +
        attr[0].length - value.length - (attr[2] ? 1 : 0);
      if (name === 'class') segments.push({ value, offset });
      else if (attr[2]) segments.push(...extractVueBinding(value, offset));
    }
  }
  return segments;
}

// Find the end of a Svelte expression without interpreting it.
// Strings, comments and nested braces may contain markup-like text.
function skipSvelteExpression(content: string, start: number): number {
  const closing = ['}'];
  for (let i = start + 1; i < content.length; i++) {
    const c = content[i] ?? '';
    const end = closing[closing.length - 1];
    if (end !== '}') {
      if (c === '\\') i++;
      else if (c === end) closing.pop();
      else if (end === '\x60' && c === '$' && content[i + 1] === '{') {
        closing.push('}');
        i++;
      }
      continue;
    }
    if (c === '"' || c === "'" || c === '\x60') {
      closing.push(c);
    } else if (c === '/' && content[i + 1] === '/') {
      i = content.indexOf('\n', i + 2);
      if (i === -1) return -1;
    } else if (c === '/' && content[i + 1] === '*') {
      i = content.indexOf('*/', i + 2);
      if (i === -1) return -1;
      i++;
    } else if (c === '{') {
      closing.push('}');
    } else if (c === '}') {
      closing.pop();
      if (closing.length === 0) return i + 1;
    }
  }
  return -1;
}

function extractSvelteClassSegments(content: string): ClassSegment[] {
  const segments: ClassSegment[] = [];
  const markup = content.replace(
    /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    (block) => ' '.repeat(block.length)
  );

  // Retain expression delimiters and absolute offsets, but mask their bodies
  // so quotes, greater-than signs and markup in JavaScript don't become tags.
  let masked = '';
  let cursor = 0;
  for (let start = markup.indexOf('{'); start !== -1; start = markup.indexOf('{', cursor)) {
    const end = skipSvelteExpression(markup, start);
    masked += markup.slice(cursor, start);
    if (end === -1) {
      masked += ' '.repeat(markup.length - start);
      cursor = markup.length;
      break;
    }
    masked += '{' + ' '.repeat(end - start - 2) + '}';
    cursor = end;
  }
  masked += markup.slice(cursor);

  const tags = /<[A-Za-z][\w:.-]*(?:[^>"']|"[^"]*"|'[^']*')*>/g;
  for (const tag of masked.matchAll(tags)) {
    // Consume unrelated attributes and spread expressions as a whole.
    const attributes = /\s+(?:\{[^}]*\}|([^\s=/>]+)(?:\s*=\s*(?:(["'])([\s\S]*?)\2|(\{[^}]*\})|([^\s>]+?)(?=\s|\/?>|$)))?)/g;
    for (const attr of tag[0].matchAll(attributes)) {
      const name = attr[1];
      if (!name) continue;
      const attrOffset = (tag.index ?? 0) + (attr.index ?? 0);
      if (name.startsWith('class:') && name.length > 6) {
        // The directive's name is static even when its condition is dynamic.
        segments.push({
          value: name.slice(6),
          offset: attrOffset + attr[0].indexOf(name) + 6,
        });
      } else if (name === 'class') {
        const value = attr[3] ?? attr[4] ?? attr[5];
        if (value === undefined || value.includes('{')) continue;
        const offset = attrOffset + attr[0].length - value.length - (attr[2] ? 1 : 0);
        segments.push({ value, offset });
      }
    }
  }
  return segments;
}

function extractAstroClassSegments(content: string): ClassSegment[] {
  const segments: ClassSegment[] = [];
  // Mask frontmatter, comments, scripts and styles while keeping line breaks and absolute offsets.
  const maskedBlocks = content.replace(
    /^\s*---[\s\S]*?---(?:\r?\n|$)|<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    (block) => block.replace(/[^\r\n]/g, ' ')
  );

  // Mask dynamic expressions so class={...} and class:list={...} are skipped safely.
  let masked = '';
  let cursor = 0;
  for (let start = maskedBlocks.indexOf('{'); start !== -1; start = maskedBlocks.indexOf('{', cursor)) {
    const end = skipSvelteExpression(maskedBlocks, start);
    masked += maskedBlocks.slice(cursor, start);
    if (end === -1) {
      masked += maskedBlocks.slice(start).replace(/[^\r\n]/g, ' ');
      cursor = maskedBlocks.length;
      break;
    }
    masked += '{' + maskedBlocks.slice(start + 1, end - 1).replace(/[^\r\n]/g, ' ') + '}';
    cursor = end;
  }
  masked += maskedBlocks.slice(cursor);

  const tags = /<[A-Za-z][\w:.-]*(?:[^>"']|"[^"]*"|'[^']*')*>/g;
  for (const tag of masked.matchAll(tags)) {
    const attributes = /\s+([^\s=/>]+)(?:\s*=\s*(?:(["'])([\s\S]*?)\2|(\{[^}]*\})|([^\s>]+)))?/g;
    for (const attr of tag[0].matchAll(attributes)) {
      if (attr[1] !== 'class') continue;
      const value = attr[3];
      if (value === undefined || value.includes('{')) continue;
      const offset = (tag.index ?? 0) + (attr.index ?? 0) + attr[0].length - value.length - 1;
      segments.push({ value, offset });
    }
  }
  return segments;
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
  const lower = filePath.toLowerCase();
  const segments = lower.endsWith('.vue')
    ? extractVueClassSegments(content)
    : lower.endsWith('.svelte')
      ? extractSvelteClassSegments(content)
      : lower.endsWith('.astro')
        ? extractAstroClassSegments(content)
        : extractClassSegments(content);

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
