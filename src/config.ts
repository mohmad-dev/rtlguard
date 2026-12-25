import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { RtlGuardConfig, RuleId, RuleSeveritySetting, Severity } from './types.js';

export const DEFAULT_RULE_SEVERITIES: Record<RuleId, Severity> = {
  'logical/css-physical-property': 'warning',
  'logical/tailwind-physical-class': 'warning',
  'bidi/unsafe-control-chars': 'error',
  'bidi/missing-html-dir': 'error',
  'bidi/hardcoded-ltr-on-rtl-context': 'warning',
  'bidi/unisolated-mixed-interpolation': 'warning',
  'i18n/mojibake-or-replacement-char': 'error',
  'i18n/missing-translation-keys': 'error',
  'i18n/empty-or-untranslated-value': 'warning',
  'i18n/broken-interpolation-placeholders': 'error',
};

export const ALL_RULE_IDS = Object.keys(DEFAULT_RULE_SEVERITIES) as RuleId[];

export const DEFAULT_IGNORE_PATTERNS: string[] = [
  'node_modules',
  '.next',
  'dist',
  'build',
  '.git',
  'vendor',
  'storage',
  'public/build',
  'coverage',
  '.nuxt',
  '.svelte-kit',
  '.astro',
];

export const DEFAULT_CONFIG: RtlGuardConfig = {
  ignore: [...DEFAULT_IGNORE_PATTERNS],
  baseLocale: 'en',
  rtlLocales: ['ar', 'he', 'fa', 'ur'],
  rules: { ...DEFAULT_RULE_SEVERITIES },
  failOn: 'error',
};

export function resolveRuleSeverity(ruleId: RuleId, config: RtlGuardConfig): Severity | null {
  const configured: RuleSeveritySetting | undefined = config.rules[ruleId];
  const effective = configured ?? DEFAULT_RULE_SEVERITIES[ruleId];
  return effective === 'off' ? null : effective;
}

export function mergeConfig(
  base: RtlGuardConfig,
  override?: Partial<RtlGuardConfig>
): RtlGuardConfig {
  if (!override) {
    return {
      ...base,
      ignore: [...base.ignore],
      rtlLocales: [...base.rtlLocales],
      rules: { ...base.rules },
    };
  }

  return {
    include: override.include ? [...override.include] : base.include ? [...base.include] : undefined,
    ignore: override.ignore ? [...override.ignore] : [...base.ignore],
    baseLocale: override.baseLocale ?? base.baseLocale,
    rtlLocales: override.rtlLocales ? [...override.rtlLocales] : [...base.rtlLocales],
    rules: {
      ...base.rules,
      ...(override.rules ?? {}),
    },
    failOn: override.failOn ?? base.failOn,
    maxWarnings: override.maxWarnings ?? base.maxWarnings,
  };
}

export function loadConfig(cwd: string, configPath?: string): RtlGuardConfig {
  const candidate = configPath
    ? resolve(cwd, configPath)
    : join(cwd, 'rtlguard.config.json');

  if (!existsSync(candidate)) {
    if (configPath) {
      throw new Error(`Config file not found: ${candidate}`);
    }
    return mergeConfig(DEFAULT_CONFIG);
  }

  const raw = readFileSync(candidate, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `Invalid JSON in config file ${candidate}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Config file ${candidate} must contain a JSON object`);
  }

  return mergeConfig(DEFAULT_CONFIG, parsed as Partial<RtlGuardConfig>);
}
