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

// A slash at an operand position can start a regex literal rather than
// division. Avoid interpreting a closing JSX tag as a regex.
function canStartAstroRegex(content: string, index: number, start: number): boolean {
  if (content[index - 1] === '<') return false;
  let previous = index - 1;
  while (previous > start && /\s/.test(content[previous] ?? '')) previous--;
  const c = content[previous] ?? '';
  if (previous === start || '([{=,:;!?&|+*/%^~<>-'.includes(c)) return true;
  if (!/[A-Za-z]/.test(c)) return false;
  const end = previous + 1;
  while (previous > start && /[\w$]/.test(content[previous] ?? '')) previous--;
  return /^(?:return|throw|case|delete|void|typeof|instanceof|in|of|yield|await)$/.test(
    content.slice(previous + 1, end)
  );
}

function skipRegexLiteral(content: string, start: number): number {
  let inClass = false;
  for (let i = start + 1; i < content.length; i++) {
    const c = content[i] ?? '';
    if (c === '\r' || c === '\n') return -1;
    if (c === '\\') i++;
    else if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) return i + 1;
  }
  return -1;
}

// Find the end of a template expression without interpreting it.
// Strings, comments and nested braces may contain markup-like text.
function skipTemplateExpression(content: string, start: number, framework: 'svelte' | 'astro'): number {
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
    } else if (framework === 'astro' && c === '/' && canStartAstroRegex(content, i, start)) {
      const end = skipRegexLiteral(content, i);
      if (end !== -1) i = end - 1;
    } else if (c === '{') {
      closing.push('}');
    } else if (c === '}') {
      closing.pop();
      if (closing.length === 0) return i + 1;
    }
  }
  return -1;
}

function maskAstroFrontmatter(content: string): string {
  const opening = /^\uFEFF?---[ \t]*\r?\n/.exec(content);
  if (!opening) return content;
  const rest = content.slice(opening[0].length);
  const closing = /^---[ \t]*(?:\r?\n|$)/m.exec(rest);
  const end = closing
    ? opening[0].length + closing.index + closing[0].length
    : content.length;
  return ' '.repeat(end) + content.slice(end);
}

function maskTemplateExpressions(markup: string, framework: 'svelte' | 'astro'): string {
  // Retain expression delimiters and absolute offsets, but mask their bodies
  // so quotes, greater-than signs and markup in JavaScript don't become tags.
  let masked = '';
  let cursor = 0;
  let inTag = false;
  let quote = '';
  for (let start = 0; start < markup.length; start++) {
    const c = markup[start] ?? '';
    if (framework === 'astro') {
      // In Astro, braces inside quoted attributes are literal, unlike Svelte
      // interpolation. Do not mistake them for JavaScript expressions.
      if (quote) {
        if (c === quote) quote = '';
        continue;
      }
      if (inTag && (c === '"' || c === "'")) {
        quote = c;
        continue;
      }
      if (c === '<' && /[A-Za-z]/.test(markup[start + 1] ?? '')) inTag = true;
      else if (c === '>') inTag = false;
    }
    if (c !== '{') continue;
    const end = skipTemplateExpression(markup, start, framework);
    masked += markup.slice(cursor, start);
    if (end === -1) {
      masked += ' '.repeat(markup.length - start);
      cursor = markup.length;
      break;
    }
    masked += '{' + ' '.repeat(end - start - 2) + '}';
    cursor = end;
    start = end - 1;
  }
  masked += markup.slice(cursor);
  return masked;
}

function maskErbCode(content: string): string {
  // Mask Ruby expressions, statements and comments before looking for tags.
  // A non-whitespace marker preserves both offsets and token boundaries:
  // ml-<%= size %> and mr-4<%= suffix %> are not static class names.
  return content.replace(/<%[\s\S]*?(?:%>|$)/g, (block) => '\0'.repeat(block.length));
}

function maskEjs(content: string): string {
  // EJS tags (<% %>, <%= %>, <%- %>, <%# %>, closed by %>, -%> or _%>) are masked
  // with a marker so a class attribute that holds one is skipped as a whole.
  // <%% writes a literal "<%" and opens no tag.
  return content.replace(/<%(?!%)[\s\S]*?(?:%>|$)/g, (block) => '\0'.repeat(block.length));
}

function skipElixirString(content: string, start: number): number {
  // Skip an Elixir string or charlist, including #{...} interpolations, which may hold braces.
  const quote = content.charAt(start);
  if (content.startsWith(quote.repeat(3), start)) {
    const end = content.indexOf(quote.repeat(3), start + 3);
    return end === -1 ? content.length : end + 3;
  }
  for (let i = start + 1; i < content.length; i++) {
    const c = content[i];
    if (c === '\\') i++;
    else if (c === '#' && content[i + 1] === '{') i = skipHeexExpression(content, i + 1) - 1;
    else if (c === quote) return i + 1;
  }
  return content.length;
}

function skipHeexExpression(content: string, start: number): number {
  // `start` is at "{". Returns the index after its matching "}".
  let depth = 0;
  for (let i = start; i < content.length; i++) {
    const c = content[i];
    if (c === '"' || c === "'") {
      i = skipElixirString(content, i) - 1;
    } else if (c === '{') {
      depth++;
    } else if (c === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return content.length;
}

function maskHeex(content: string): string {
  // Phoenix LiveView HEEx. Blank comments, <script> and <style> first, where braces are plain text.
  // Then mask EEx tags (<%= %>, <% %>) and {...} expressions such as class={...} or {@title}
  // with a marker, so a class attribute that holds one is skipped as a whole.
  const blanked = content.replace(
    /<%!--[\s\S]*?(?:--%>|$)|<!--[\s\S]*?(?:-->|$)|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    (block) => ' '.repeat(block.length),
  );
  const eex = blanked.replace(/<%(?!%)[\s\S]*?(?:%>|$)/g, (block) => '\0'.repeat(block.length));
  let masked = '';
  let cursor = 0;
  for (let i = eex.indexOf('{'); i !== -1; i = eex.indexOf('{', cursor)) {
    const end = skipHeexExpression(eex, i);
    masked += eex.slice(cursor, i) + '\0'.repeat(end - i);
    cursor = end;
  }
  return masked + eex.slice(cursor);
}

function maskHandlebars(content: string): string {
  // Match long comments first: they can contain other Handlebars expressions.
  // Keep a marker so a dynamic class attribute can be skipped as a whole.
  return content.replace(/\{\{!--[\s\S]*?(?:--\}\}|$)|\{\{\{[\s\S]*?(?:\}\}\}|$)|\{\{[\s\S]*?(?:\}\}|$)/g,
    (block) => '\0'.repeat(block.length));
}

function maskTwigLike(content: string, hashComments = true): string {
  // Twig, Nunjucks and Jinja2 share these template delimiters. Mask comments first
  // as a whole; expression and statement delimiters inside quoted strings
  // are literal text, not the end of the template block. Liquid has no
  // `{# #}` comments, so there `{#` is plain text.
  const openings = hashComments ? /\{[#%{]/g : /\{[%{]/g;
  let masked = '';
  let cursor = 0;
  for (let opening = openings.exec(content); opening; opening = openings.exec(content)) {
    const start = opening.index;
    const kind = opening[0][1];
    const closing = kind === '#' ? '#}' : kind === '%' ? '%}' : '}}';
    let end = content.length;
    if (kind === '#') {
      const close = content.indexOf(closing, start + 2);
      if (close !== -1) end = close + 2;
    } else {
      let quote = '';
      let braceDepth = 0;
      for (let i = start + 2; i < content.length; i++) {
        const c = content[i];
        if (quote) {
          if (c === '\\') i++;
          else if (c === quote) quote = '';
        } else if (c === '"' || c === "'") {
          quote = c;
        } else if (c === '{') {
          braceDepth++;
        } else if (c === '}' && braceDepth > 0) {
          braceDepth--;
        } else if (content.startsWith(closing, i)) {
          end = i + 2;
          break;
        }
      }
    }
    // Null markers preserve absolute offsets and let the extractor skip any
    // class attribute containing a template block. Mask incomplete blocks
    // through the end of the file.
    masked += content.slice(cursor, start) + '\0'.repeat(end - start);
    cursor = end;
    openings.lastIndex = end;
  }
  return masked + content.slice(cursor);
}

function maskLiquid(content: string): string {
  // A Liquid comment block can hold any markup, so it is masked as a whole
  // before the `{{ }}` and `{% %}` delimiters, which Liquid shares with Twig.
  const comments = content.replace(
    /\{%-?\s*comment\s*-?%\}[\s\S]*?(?:\{%-?\s*endcomment\s*-?%\}|$)/g,
    (block) => '\0'.repeat(block.length)
  );
  return maskTwigLike(comments, false);
}

// Find the end of a balanced Razor expression or code block. C# strings
// and comments can contain delimiters and markup-like text.
function skipRazorGroup(content: string, start: number): number {
  const matching: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  const closing = [matching[content[start] ?? '']];
  let quote = '';
  let verbatim = false;
  for (let i = start + 1; i < content.length; i++) {
    const c = content[i] ?? '';
    if (quote) {
      if (verbatim && c === quote && content[i + 1] === quote) i++;
      else if (!verbatim && c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
      verbatim = c === '"' && (content[i - 1] === '@' || content.slice(i - 2, i) === '@$');
    } else if (content.startsWith('//', i)) {
      const end = content.indexOf('\n', i + 2);
      if (end === -1) return content.length;
      i = end;
    } else if (content.startsWith('/*', i)) {
      const end = content.indexOf('*/', i + 2);
      if (end === -1) return content.length;
      i = end + 1;
    } else if (matching[c]) {
      closing.push(matching[c]);
    } else if (c === closing[closing.length - 1]) {
      closing.pop();
      if (closing.length === 0) return i + 1;
    }
  }
  return content.length;
}

function maskRazor(content: string): string {
  // Mask Razor code with non-whitespace markers before extracting tags.
  // This preserves offsets and skips class attributes containing expressions.
  let masked = '';
  let cursor = 0;
  for (let start = content.indexOf('@'); start !== -1; start = content.indexOf('@', start + 1)) {
    const next = content[start + 1];
    if (next === '@') {
      start++; // literal @@, not a Razor transition
      continue;
    }
    let end: number;
    if (next === '*') {
      const close = content.indexOf('*@', start + 2);
      end = close === -1 ? content.length : close + 2;
    } else if (next === '(' || next === '{') {
      end = skipRazorGroup(content, start + 1);
    } else {
      const identifier = /^[A-Za-z_]\w*/.exec(content.slice(start + 1));
      if (!identifier) continue;
      end = start + 1 + identifier[0].length;
      // Directives with C# blocks contain code, not static HTML attributes.
      const block = /^(?:functions|code)$/.test(identifier[0]) && /^\s*\{/.exec(content.slice(end));
      if (block) {
        end = skipRazorGroup(content, end + block[0].length - 1);
      } else {
        // Control headers may contain C# strings, but their bodies may be HTML.
        const header = /^(?:if|foreach|for|while|switch|using|lock)$/.test(identifier[0]) &&
          /^\s+\(/.exec(content.slice(end));
        if (header) end = skipRazorGroup(content, end + header[0].length - 1);
        // Implicit expressions can contain member access, call arguments and
        // indexers. Stop at plain whitespace so markup outside them is kept.
        while (end < content.length) {
          const member = /^(?:\?\.|\.)[A-Za-z_]\w*/.exec(content.slice(end));
          if (member) end += member[0].length;
          else if (content[end] === '(' || content[end] === '[') end = skipRazorGroup(content, end);
          else if (content.startsWith('?[', end)) end = skipRazorGroup(content, end + 1);
          else break;
        }
      }
    }
    masked += content.slice(cursor, start) + '\0'.repeat(end - start);
    cursor = end;
    start = end - 1;
  }
  return masked + content.slice(cursor);
}

function extractTemplateClassSegments(content: string, framework: 'svelte' | 'astro' | 'erb' | 'ejs' | 'hbs' | 'twig-like' | 'liquid' | 'razor' | 'heex'): ClassSegment[] {
  const segments: ClassSegment[] = [];
  const template = framework === 'astro' ? maskAstroFrontmatter(content)
    : framework === 'erb' ? maskErbCode(content)
    : framework === 'ejs' ? maskEjs(content)
    : framework === 'hbs' ? maskHandlebars(content)
    : framework === 'twig-like' ? maskTwigLike(content)
    : framework === 'liquid' ? maskLiquid(content)
    : framework === 'razor' ? maskRazor(content)
    : framework === 'heex' ? maskHeex(content) : content;
  const markup = template.replace(
    /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    (block) => ' '.repeat(block.length)
  );
  const masked = framework === 'erb' || framework === 'ejs' || framework === 'hbs' || framework === 'twig-like' || framework === 'liquid' || framework === 'razor' || framework === 'heex'
    ? markup
    : maskTemplateExpressions(markup, framework);
  // HEEx function components start with a dot, as in <.link class="...">.
  const tags = framework === 'heex'
    ? /<\.?[A-Za-z][\w:.-]*(?:[^>"']|"[^"]*"|'[^']*')*>/g
    : /<[A-Za-z][\w:.-]*(?:[^>"']|"[^"]*"|'[^']*')*>/g;
  for (const tag of masked.matchAll(tags)) {
    // Consume unrelated attributes and spread expressions as a whole.
    const attributes = /\s+(?:\{[^}]*\}|([^\s=/>]+)(?:\s*=\s*(?:(["'])([\s\S]*?)\2|(\{[^}]*\})|([^\s>]+?)(?=\s|\/?>|$)))?)/g;
    for (const attr of tag[0].matchAll(attributes)) {
      const name = attr[1];
      if (!name) continue;
      const attrOffset = (tag.index ?? 0) + (attr.index ?? 0);
      if (framework === 'svelte' && name.startsWith('class:') && name.length > 6) {
        // The directive's name is static even when its condition is dynamic.
        segments.push({
          value: name.slice(6),
          offset: attrOffset + attr[0].indexOf(name) + 6,
        });
      } else if (name === 'class') {
        const value = attr[3] ?? attr[4] ?? attr[5];
        if (value === undefined) continue;
        if ((framework === 'ejs' || framework === 'hbs' || framework === 'twig-like' || framework === 'liquid' || framework === 'razor' || framework === 'heex') && value.includes('\0')) continue;
        // Astro, ERB, EJS, Handlebars, Twig, Nunjucks, Jinja2, Liquid, Razor and HEEx only support quoted class attributes here;
        // Svelte also checks unquoted values.
        if (framework === 'svelte' ? value.includes('{') : !attr[2]) continue;
        const offset = attrOffset + attr[0].length - value.length - (attr[2] ? 1 : 0);
        // Blank entire interpolated tokens but retain the remaining classes
        // in this attribute, including any RTL reverse companions.
        const staticValue = framework === 'erb'
          ? value.replace(/\S+/g, (token) => token.includes('\0') ? ' '.repeat(token.length) : token)
          : value;
        segments.push({ value: staticValue, offset });
      }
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

// Pug attributes can contain JavaScript. Mask strings and nested expressions
// while finding the closing parenthesis, retaining their original offsets.
function maskPugAttributes(content: string, start: number): { end: number; masked: string } | null {
  const closing = [')'];
  const masked: string[] = [];
  for (let i = start + 1; i < content.length; i++) {
    const c = content[i] ?? '';
    const top = closing[closing.length - 1];
    if (top === '"' || top === "'" || top === '\x60') {
      masked.push('\0');
      if (c === '\\') {
        masked.push('\0');
        i++;
      } else if (c === top) {
        closing.pop();
      } else if (top === '\x60' && c === '$' && content[i + 1] === '{') {
        closing.push('}');
        masked.push('\0');
        i++;
      }
      continue;
    }
    if (c === top) {
      closing.pop();
      if (closing.length === 0) return { end: i + 1, masked: masked.join('') };
      masked.push('\0');
      continue;
    }
    if (c === '"' || c === "'" || c === '\x60') {
      closing.push(c);
    } else if (c === '(' || c === '[' || c === '{') {
      closing.push(c === '(' ? ')' : c === '[' ? ']' : '}');
    } else if (c === '/' && content[i + 1] === '/') {
      const end = content.indexOf('\n', i + 2);
      if (end === -1) return null;
      masked.push('\0'.repeat(end - i));
      i = end - 1;
      continue;
    } else if (c === '/' && content[i + 1] === '*') {
      const end = content.indexOf('*/', i + 2);
      if (end === -1) return null;
      masked.push('\0'.repeat(end + 2 - i));
      i = end + 1;
      continue;
    } else if (c === '/' && canStartAstroRegex(content, i, start)) {
      const end = skipRegexLiteral(content, i);
      if (end === -1) return null;
      masked.push('\0'.repeat(end - i));
      i = end - 1;
      continue;
    }
    masked.push(closing.length === 1 ? c : '\0');
  }
  return null;
}

function extractPugClassSegments(content: string): ClassSegment[] {
  const segments: ClassSegment[] = [];
  let skipIndent: number | null = null;
  for (let start = 0; start < content.length;) {
    const newline = content.indexOf('\n', start);
    const end = newline === -1 ? content.length : newline;
    const line = content.slice(start, end);
    const indent = /^[ \t]*/.exec(line)?.[0].length ?? 0;
    const body = line.slice(indent);
    const offset = start + indent;
    start = end + 1;
    if (!body.trim()) continue;
    if (skipIndent !== null && indent > skipIndent) continue;
    skipIndent = null;
    // Comments, filters and unbuffered code can contain indented non-Pug text.
    if (/^(?:\/\/|:|-(?:\s|$))/.test(body)) {
      skipIndent = indent;
      continue;
    }
    if (/^(?:if|unless|else|each|for|while|case|when|default|mixin|include|extends|block|append|prepend|doctype|yield)(?:\s|$)/.test(body)) continue;

    // A tag or implicit div may have adjacent class and id shorthand.
    const tag = /^(?:[A-Za-z][\w:-]*|(?=[.#][\w-]))/.exec(body);
    if (!tag) continue;
    const shorthandStart = tag[0].length;
    let cursor = shorthandStart;
    let shorthand = '';
    while (true) {
      const part = /^[.#][\w-]+/.exec(body.slice(cursor));
      if (!part) break;
      shorthand += part[0][0] === '.' ? ' ' + part[0].slice(1) : ' '.repeat(part[0].length);
      cursor += part[0].length;
    }
    // Only accept complete shorthand tokens, never interpolated or partial names.
    if (!/^(?:\s|$|\(|\.(?:\s|$)|[!=]|&attributes\b|:)/.test(body.slice(cursor))) continue;
    if (shorthand.trim()) segments.push({ value: shorthand, offset: offset + shorthandStart });

    // Pug attributes begin immediately after the tag/shorthand. The mask ensures
    // class-looking strings within other attributes are never treated as names.
    while (content[offset + cursor] === '(' || content.startsWith('&attributes(', offset + cursor)) {
      const spread = content.startsWith('&attributes(', offset + cursor);
      const opening = offset + cursor + (spread ? '&attributes'.length : 0);
      const attributes = maskPugAttributes(content, opening);
      if (!attributes) return segments;
      const attributesStart = opening + 1;
      const names = /(?:^|[\s,])class\s*=\s*/g;
      let match: RegExpExecArray | null;
      while (!spread && (match = names.exec(attributes.masked)) !== null) {
        const valueStart = attributesStart + names.lastIndex;
        const literal = /^(?:"([^"\\]*)"|'([^'\\]*)')/.exec(content.slice(valueStart, attributes.end - 1));
        if (!literal) continue;
        const value = literal[1] ?? literal[2] ?? '';
        if (/[#!]\{|\$\{/.test(value)) continue;
        // A quoted prefix of a JavaScript expression is not a static attribute.
        const rest = attributes.masked.slice(names.lastIndex + literal[0].length);
        if (!/^(?:\s*$|\s*,|(?:\s+(?!(?:in|instanceof)\b)[A-Za-z_][\w:-]*)+(?:\s*(?:,|$)|\s*!?=))/.test(rest)) continue;
        segments.push({ value, offset: valueStart + 1 });
      }
      cursor = attributes.end - offset;
      const nextLine = content.indexOf('\n', attributes.end);
      start = nextLine === -1 ? content.length : nextLine + 1;
    }
    // Pipeless text blocks are not Pug tag syntax.
    if (/^\.(?:[ \t\r]*(?:\n|$))/.test(content.slice(offset + cursor)) ||
        /^(?:script|style)$/.test(tag[0])) skipIndent = indent;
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
      ? extractTemplateClassSegments(content, 'svelte')
      : lower.endsWith('.astro')
        ? extractTemplateClassSegments(content, 'astro')
        : lower.endsWith('.erb')
          ? extractTemplateClassSegments(content, 'erb')
          : lower.endsWith('.ejs')
            ? extractTemplateClassSegments(content, 'ejs')
            : /\.(?:hbs|mustache)$/.test(lower)
              ? extractTemplateClassSegments(content, 'hbs')
              : /\.(?:twig|njk|jinja|j2)$/.test(lower)
                ? extractTemplateClassSegments(content, 'twig-like')
                : lower.endsWith('.liquid')
                  ? extractTemplateClassSegments(content, 'liquid')
                  : lower.endsWith('.cshtml')
                    ? extractTemplateClassSegments(content, 'razor')
                    : lower.endsWith('.heex')
                      ? extractTemplateClassSegments(content, 'heex')
                      : lower.endsWith('.pug')
                        ? extractPugClassSegments(content)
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
