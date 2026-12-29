import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DEFAULT_CONFIG, loadConfig, mergeConfig, resolveRuleSeverity } from './config.js';
import { isLineIgnored } from './ignore.js';
import {
  checkHardcodedLtrOnRtlContext,
  checkMissingHtmlDir,
  checkUnisolatedMixedInput,
  checkUnsafeBidiChars,
} from './rules/bidi.js';
import { checkBrokenText } from './rules/broken-text.js';
import { checkLocalePair } from './rules/i18n-locales.js';
import { checkInlineStylePhysicalProps, checkLogicalCss } from './rules/logical-css.js';
import { checkLogicalTailwind } from './rules/logical-tailwind.js';
import { checkPhysicalShorthand, checkPositionKeywords, checkLangDirMismatch, checkDirectionalIcons, checkHardcodedLocaleFormat, checkHardcodedDirectionCss } from './rules/extra.js';
import type {
  Diagnostic,
  FileInput,
  LocalePair,
  RtlGuardConfig,
  ScanOptions,
  ScanResult,
} from './types.js';

const STYLE_EXTS = ['.css', '.scss', '.sass', '.less'];
const MARKUP_EXTS = ['.tsx', '.jsx', '.blade.php', '.vue', '.svelte', '.astro', '.html', '.mdx', '.erb', '.ejs', '.pug', '.hbs', '.mustache', '.twig', '.njk', '.jinja', '.j2', '.liquid', '.cshtml', '.heex'];
const SCRIPT_EXTS = ['.ts', '.js', '.mjs', '.cjs'];
const ALL_SCANNABLE_EXTS = [...STYLE_EXTS, ...MARKUP_EXTS, ...SCRIPT_EXTS, '.json'];

function toPosixPath(p: string): string {
  return p.replace(/\\/g, '/');
}

function isStyleFile(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return STYLE_EXTS.some((ext) => lower.endsWith(ext));
}

function isMarkupFile(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return MARKUP_EXTS.some((ext) => lower.endsWith(ext));
}

function isScriptFile(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return SCRIPT_EXTS.some((ext) => lower.endsWith(ext));
}

function isJsonFile(filePath: string): boolean {
  return filePath.toLowerCase().endsWith('.json');
}

function isScannableFile(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return ALL_SCANNABLE_EXTS.some((ext) => lower.endsWith(ext));
}

function shouldIgnore(relPosixPath: string, ignorePatterns: string[]): boolean {
  const segments = relPosixPath.split('/').filter(Boolean);
  for (const pattern of ignorePatterns) {
    const norm = toPosixPath(pattern).replace(/^\/+|\/+$/g, '');
    if (!norm) continue;
    if (norm.includes('/')) {
      if (relPosixPath === norm || relPosixPath.startsWith(`${norm}/`)) {
        return true;
      }
    } else if (segments.includes(norm)) {
      return true;
    }
  }
  return false;
}

function maskMarkdownCode(content: string): string {
  const blank = (s: string) => s.replace(/./g, ' ');
  return content
    .replace(/```[\s\S]*?```/g, blank)
    .replace(/~~~[\s\S]*?~~~/g, blank)
    .replace(/`[^`]+`/g, blank);
}

export function scanContent(
  filePath: string,
  content: string,
  partialConfig?: Partial<RtlGuardConfig>
): Diagnostic[] {
  const config = mergeConfig(DEFAULT_CONFIG, partialConfig);
  const normPath = toPosixPath(filePath);
  const rawDiagnostics: Diagnostic[] = [];

  const bidiControlSev = resolveRuleSeverity('bidi/unsafe-control-chars', config);
  const brokenTextSev = resolveRuleSeverity('i18n/mojibake-or-replacement-char', config);
  const logicalCssSev = resolveRuleSeverity('logical/css-physical-property', config);
  const logicalTwSev = resolveRuleSeverity('logical/tailwind-physical-class', config);
  const missingDirSev = resolveRuleSeverity('bidi/missing-html-dir', config);
  const hardcodedLtrSev = resolveRuleSeverity('bidi/hardcoded-ltr-on-rtl-context', config);
  const mixedInputSev = resolveRuleSeverity('bidi/unisolated-mixed-interpolation', config);

  if (bidiControlSev) {
    rawDiagnostics.push(...checkUnsafeBidiChars(normPath, content, bidiControlSev));
  }
  if (brokenTextSev) {
    rawDiagnostics.push(...checkBrokenText(normPath, content, brokenTextSev));
  }

  if (isStyleFile(normPath)) {
    if (logicalCssSev) {
      rawDiagnostics.push(...checkLogicalCss(normPath, content, logicalCssSev));
    }
    if (hardcodedLtrSev) {
      rawDiagnostics.push(...checkHardcodedLtrOnRtlContext(normPath, content, hardcodedLtrSev, true));
    }
    const directionSev = resolveRuleSeverity('bidi/hardcoded-direction-css', config);
    if (directionSev) rawDiagnostics.push(...checkHardcodedDirectionCss(normPath, content, directionSev, true));
    const positionSev = resolveRuleSeverity('logical/css-position-keywords', config);
    if (positionSev) rawDiagnostics.push(...checkPositionKeywords(normPath, content, positionSev));
    const shorthandSev = resolveRuleSeverity('logical/css-physical-shorthand', config);
    if (shorthandSev) rawDiagnostics.push(...checkPhysicalShorthand(normPath, content, shorthandSev));
  } else if (/\.(?:erb|ejs|pug|hbs|mustache|twig|njk|jinja|j2|liquid|cshtml|heex)$/i.test(normPath)) {
    // Only check static Tailwind classes in ERB, EJS, Handlebars, Mustache, Twig, Nunjucks, Jinja2, Liquid, Razor, HEEx, and Pug templates.
    if (logicalTwSev) {
      rawDiagnostics.push(...checkLogicalTailwind(normPath, content, logicalTwSev));
    }
  } else if (isMarkupFile(normPath)) {
    const markupContent = normPath.toLowerCase().endsWith('.mdx') ? maskMarkdownCode(content) : content;
    if (logicalCssSev) {
      rawDiagnostics.push(...checkInlineStylePhysicalProps(normPath, content, logicalCssSev));
    }
    if (logicalTwSev) {
      rawDiagnostics.push(...checkLogicalTailwind(normPath, markupContent, logicalTwSev));
    }
    if (missingDirSev) {
      rawDiagnostics.push(...checkMissingHtmlDir(normPath, markupContent, missingDirSev));
    }
    if (hardcodedLtrSev) {
      rawDiagnostics.push(...checkHardcodedLtrOnRtlContext(normPath, content, hardcodedLtrSev, false));
    }
    if (mixedInputSev) {
      rawDiagnostics.push(...checkUnisolatedMixedInput(normPath, content, mixedInputSev));
    }
    const inlineDirectionSev = resolveRuleSeverity('bidi/hardcoded-direction-css', config);
    if (inlineDirectionSev) rawDiagnostics.push(...checkHardcodedDirectionCss(normPath, content, inlineDirectionSev, false));
    const localeFmtSev = resolveRuleSeverity('i18n/hardcoded-locale-format', config);
    if (localeFmtSev) rawDiagnostics.push(...checkHardcodedLocaleFormat(normPath, content, localeFmtSev));
    const iconSev = resolveRuleSeverity('logical/directional-icon-not-flipped', config);
    if (iconSev) rawDiagnostics.push(...checkDirectionalIcons(normPath, markupContent, iconSev));
    const langDirSev = resolveRuleSeverity('bidi/lang-dir-mismatch', config);
    if (langDirSev) rawDiagnostics.push(...checkLangDirMismatch(normPath, markupContent, langDirSev));
  } else if (isScriptFile(normPath)) {
    if (logicalCssSev) {
      rawDiagnostics.push(...checkInlineStylePhysicalProps(normPath, content, logicalCssSev));
    }
    const scriptLocaleSev = resolveRuleSeverity('i18n/hardcoded-locale-format', config);
    if (scriptLocaleSev) rawDiagnostics.push(...checkHardcodedLocaleFormat(normPath, content, scriptLocaleSev));
  }

  const lines = content.split(/\r?\n/);
  return rawDiagnostics.filter((d) => !isLineIgnored(lines, d.line, d.ruleId));
}

export function scanLocalePairs(
  pairs: LocalePair[],
  partialConfig?: Partial<RtlGuardConfig>
): Diagnostic[] {
  const config = mergeConfig(DEFAULT_CONFIG, partialConfig);
  const diagnostics: Diagnostic[] = [];

  for (const pair of pairs) {
    const targetLines = pair.targetContent.split(/\r?\n/);
    const pairDiags = checkLocalePair(pair, config).filter(
      (d) => !isLineIgnored(targetLines, d.line, d.ruleId)
    );
    diagnostics.push(...pairDiags);
  }

  return diagnostics;
}

export function discoverLocalePairsFromFiles(
  files: FileInput[],
  config: RtlGuardConfig
): LocalePair[] {
  const byPath = new Map<string, string>();
  for (const f of files) {
    const posix = toPosixPath(f.path);
    if (isJsonFile(posix)) {
      byPath.set(posix, f.content);
    }
  }

  const pairs: LocalePair[] = [];
  const seenPairs = new Set<string>();
  const base = config.baseLocale;

  for (const [posixPath, baseContent] of byPath.entries()) {
    const parts = posixPath.split('/');
    const fileName = parts[parts.length - 1] ?? '';

    // Case 1: Flat locale files like lang/en.json, messages/en.json, locales/en.json, resources/lang/en.json
    if (fileName === `${base}.json`) {
      const dir = parts.slice(0, -1).join('/');
      const parentName = parts[parts.length - 2] ?? '';
      const isLocaleDir = /^(?:lang|langs|locale|locales|messages|i18n|translations)$/i.test(
        parentName
      );
      if (isLocaleDir) {
        for (const rtlLocale of config.rtlLocales) {
          const targetPath = dir ? `${dir}/${rtlLocale}.json` : `${rtlLocale}.json`;
          const targetContent = byPath.get(targetPath);
          if (targetContent !== undefined) {
            const pairKey = `${posixPath}->${targetPath}`;
            if (!seenPairs.has(pairKey)) {
              seenPairs.add(pairKey);
              pairs.push({
                baseFile: posixPath,
                baseContent,
                targetFile: targetPath,
                targetContent,
                targetLocale: rtlLocale,
              });
            }
          }
        }
      }
    }

    // Case 2: Nested locale directories like locales/en/common.json or public/locales/en/common.json
    const baseDirIdx = parts.lastIndexOf(base);
    if (baseDirIdx !== -1 && baseDirIdx < parts.length - 1) {
      for (const rtlLocale of config.rtlLocales) {
        const targetParts = [...parts];
        targetParts[baseDirIdx] = rtlLocale;
        const targetPath = targetParts.join('/');
        const targetContent = byPath.get(targetPath);
        if (targetContent !== undefined) {
          const pairKey = `${posixPath}->${targetPath}`;
          if (!seenPairs.has(pairKey)) {
            seenPairs.add(pairKey);
            pairs.push({
              baseFile: posixPath,
              baseContent,
              targetFile: targetPath,
              targetContent,
              targetLocale: rtlLocale,
            });
          }
        }
      }
    }
  }

  return pairs;
}

function walkDirectory(rootDir: string, currentDir: string, ignorePatterns: string[], out: string[]): void {
  const entries = readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const absPath = join(currentDir, entry.name);
    const relPath = toPosixPath(relative(rootDir, absPath));
    if (shouldIgnore(relPath, ignorePatterns)) {
      continue;
    }

    if (entry.isDirectory()) {
      walkDirectory(rootDir, absPath, ignorePatterns, out);
    } else if (entry.isFile() && isScannableFile(relPath)) {
      out.push(relPath);
    }
  }
}

function buildScanResult(
  diagnostics: Diagnostic[],
  filesScanned: number,
  localePairsScanned: number,
  durationMs: number,
  config: RtlGuardConfig
): ScanResult {
  const sorted = [...diagnostics].sort((a, b) => {
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    if (a.line !== b.line) return a.line - b.line;
    if (a.column !== b.column) return a.column - b.column;
    return a.ruleId.localeCompare(b.ruleId);
  });

  let errorCount = 0;
  let warningCount = 0;
  for (const d of sorted) {
    if (d.severity === 'error') errorCount++;
    else warningCount++;
  }

  let passed = config.failOn === 'warning' ? errorCount === 0 && warningCount === 0 : errorCount === 0;
  if (config.maxWarnings !== undefined && warningCount > config.maxWarnings) {
    passed = false;
  }

  return {
    diagnostics: sorted,
    filesScanned,
    localePairsScanned,
    errorCount,
    warningCount,
    durationMs,
    passed,
  };
}

export function scanFiles(
  files: FileInput[],
  partialConfig?: Partial<RtlGuardConfig>
): ScanResult {
  const start = Date.now();
  const config = mergeConfig(DEFAULT_CONFIG, partialConfig);
  const diagnostics: Diagnostic[] = [];

  for (const file of files) {
    const normPath = toPosixPath(file.path);
    if (shouldIgnore(normPath, config.ignore)) {
      continue;
    }
    diagnostics.push(...scanContent(normPath, file.content, config));
  }

  const localePairs = discoverLocalePairsFromFiles(files, config);
  diagnostics.push(...scanLocalePairs(localePairs, config));

  return buildScanResult(
    diagnostics,
    files.length,
    localePairs.length,
    Date.now() - start,
    config
  );
}

export function scanProject(options: ScanOptions): ScanResult {
  const start = Date.now();
  const loaded = loadConfig(options.rootDir, options.configPath);
  const config = mergeConfig(loaded, options.config);

  const relPaths: string[] = [];
  walkDirectory(options.rootDir, options.rootDir, config.ignore, relPaths);

  const files: FileInput[] = relPaths.map((relPath) => ({
    path: relPath,
    content: readFileSync(join(options.rootDir, relPath), 'utf8'),
  }));

  const diagnostics: Diagnostic[] = [];
  for (const file of files) {
    diagnostics.push(...scanContent(file.path, file.content, config));
  }

  const localePairs = discoverLocalePairsFromFiles(files, config);
  diagnostics.push(...scanLocalePairs(localePairs, config));

  return buildScanResult(
    diagnostics,
    files.length,
    localePairs.length,
    Date.now() - start,
    config
  );
}
