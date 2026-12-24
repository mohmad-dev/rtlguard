export type Severity = 'error' | 'warning';

export type RuleSeveritySetting = Severity | 'off';

export type RuleCategory = 'logical' | 'bidi' | 'i18n';

export type RuleId =
  | 'logical/css-physical-property'
  | 'logical/tailwind-physical-class'
  | 'bidi/unsafe-control-chars'
  | 'bidi/missing-html-dir'
  | 'bidi/hardcoded-ltr-on-rtl-context'
  | 'bidi/unisolated-mixed-interpolation'
  | 'i18n/mojibake-or-replacement-char'
  | 'i18n/missing-translation-keys'
  | 'i18n/empty-or-untranslated-value'
  | 'i18n/broken-interpolation-placeholders';

export interface Diagnostic {
  ruleId: RuleId;
  category: RuleCategory;
  severity: Severity;
  file: string;
  line: number;
  column: number;
  message: string;
  snippet?: string;
  suggestion?: string;
}

export interface RtlGuardConfig {
  include?: string[];
  ignore: string[];
  baseLocale: string;
  rtlLocales: string[];
  rules: Partial<Record<RuleId, RuleSeveritySetting>>;
  failOn: Severity;
  maxWarnings?: number;
}

export interface ScanOptions {
  rootDir: string;
  config?: Partial<RtlGuardConfig>;
  configPath?: string;
}

export interface ScanResult {
  diagnostics: Diagnostic[];
  filesScanned: number;
  localePairsScanned: number;
  errorCount: number;
  warningCount: number;
  durationMs: number;
  passed: boolean;
}

export interface FileInput {
  path: string;
  content: string;
}

export interface LocalePair {
  baseFile: string;
  baseContent: string;
  targetFile: string;
  targetContent: string;
  targetLocale: string;
}

export type ReportFormat = 'text' | 'json' | 'github' | 'sarif';
