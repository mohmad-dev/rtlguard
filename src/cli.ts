#!/usr/bin/env node
import { existsSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ALL_RULE_IDS, DEFAULT_CONFIG, loadConfig } from './config.js';
import { formatReport } from './formatters.js';
import { scanProject } from './scanner.js';
import type { ReportFormat, RtlGuardConfig, RuleId, Severity } from './types.js';

export const CLI_VERSION = '1.15.1';

export function getHelpText(): string {
  return [
    'RTLGuard — Automated RTL, CSS logical properties, safe bidi & i18n CI checker',
    '',
    'Usage:',
    '  rtlguard [path] [options]',
    '',
    'Options:',
    '  --format <text|json|github|sarif>   Output format (default: text)',
    '  --config <path>                     Path to rtlguard.config.json',
    '  --base-locale <locale>              Base locale code (default: en)',
    '  --rtl-locales <csv>                 Comma-separated RTL locales (default: ar,he,fa,ur)',
    '  --fail-on <error|warning>           Minimum severity to exit non-zero (default: error)',
    '  --max-warnings <n>                  Fail if warning count exceeds <n>',
    '  --ignore <pattern>                  Additional ignore path/directory (repeatable)',
    '  --disable <ruleId>                  Disable a rule (repeatable)',
    '  --init                              Generate starter rtlguard.config.json',
    '  -v, --version                       Print version',
    '  -h, --help                          Print this help message',
  ].join('\n');
}

interface ParsedArgs {
  targetPath: string;
  format: ReportFormat;
  configPath?: string;
  baseLocale?: string;
  rtlLocales?: string[];
  failOn?: Severity;
  maxWarnings?: number;
  extraIgnore: string[];
  disabledRules: RuleId[];
  init: boolean;
  help: boolean;
  version: boolean;
}

function parseCliArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    targetPath: '.',
    format: 'text',
    extraIgnore: [],
    disabledRules: [],
    init: false,
    help: false,
    version: false,
  };

  let positionalSet = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '-h' || arg === '--help') {
      parsed.help = true;
    } else if (arg === '-v' || arg === '--version') {
      parsed.version = true;
    } else if (arg === '--init') {
      parsed.init = true;
    } else if (arg === '--format') {
      const val = argv[++i];
      if (val !== 'text' && val !== 'json' && val !== 'github' && val !== 'sarif') {
        throw new Error(`Invalid --format value: ${val ?? '(missing)'}`);
      }
      parsed.format = val;
    } else if (arg === '--config') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --config');
      parsed.configPath = val;
    } else if (arg === '--base-locale') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --base-locale');
      parsed.baseLocale = val;
    } else if (arg === '--rtl-locales') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --rtl-locales');
      parsed.rtlLocales = val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg === '--fail-on') {
      const val = argv[++i];
      if (val !== 'error' && val !== 'warning') {
        throw new Error(`Invalid --fail-on value: ${val ?? '(missing)'}`);
      }
      parsed.failOn = val;
    } else if (arg === '--max-warnings') {
      const val = argv[++i];
      const num = Number(val);
      if (!val || !Number.isInteger(num) || num < 0) {
        throw new Error(`Invalid --max-warnings value: ${val ?? '(missing)'}`);
      }
      parsed.maxWarnings = num;
    } else if (arg === '--ignore') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --ignore');
      parsed.extraIgnore.push(val);
    } else if (arg === '--disable') {
      const val = argv[++i];
      if (!val || !ALL_RULE_IDS.includes(val as RuleId)) {
        throw new Error(`Unknown rule ID for --disable: ${val ?? '(missing)'}`);
      }
      parsed.disabledRules.push(val as RuleId);
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!positionalSet) {
      parsed.targetPath = arg;
      positionalSet = true;
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }

  return parsed;
}

export interface CliIo {
  stdout: (msg: string) => void;
  stderr: (msg: string) => void;
  cwd: () => string;
}

const defaultIo: CliIo = {
  stdout: (msg) => process.stdout.write(`${msg}\n`),
  stderr: (msg) => process.stderr.write(`${msg}\n`),
  cwd: () => process.cwd(),
};

export async function runCli(argv: string[], io: CliIo = defaultIo): Promise<number> {
  let args: ParsedArgs;
  try {
    args = parseCliArgs(argv);
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }

  if (args.help) {
    io.stdout(getHelpText());
    return 0;
  }

  if (args.version) {
    io.stdout(CLI_VERSION);
    return 0;
  }

  const rootDir = resolve(io.cwd(), args.targetPath);

  if (args.init) {
    const outPath = resolve(rootDir, 'rtlguard.config.json');
    if (existsSync(outPath)) {
      io.stderr(`rtlguard.config.json already exists at ${outPath}`);
      return 2;
    }
    const starter: RtlGuardConfig = {
      ...DEFAULT_CONFIG,
      ignore: [...DEFAULT_CONFIG.ignore],
      rtlLocales: [...DEFAULT_CONFIG.rtlLocales],
      rules: { ...DEFAULT_CONFIG.rules },
    };
    writeFileSync(outPath, `${JSON.stringify(starter, null, 2)}\n`, 'utf8');
    io.stdout(`Created ${outPath}`);
    return 0;
  }

  try {
    const baseCfg = loadConfig(rootDir, args.configPath);
    const override: Partial<RtlGuardConfig> = {};
    if (args.baseLocale) override.baseLocale = args.baseLocale;
    if (args.rtlLocales) override.rtlLocales = args.rtlLocales;
    if (args.failOn) override.failOn = args.failOn;
    if (args.maxWarnings !== undefined) override.maxWarnings = args.maxWarnings;
    if (args.extraIgnore.length > 0) {
      override.ignore = [...baseCfg.ignore, ...args.extraIgnore];
    }
    if (args.disabledRules.length > 0) {
      override.rules = { ...baseCfg.rules };
      for (const r of args.disabledRules) {
        override.rules[r] = 'off';
      }
    }

    const result = scanProject({
      rootDir,
      configPath: args.configPath,
      config: override,
    });

    io.stdout(formatReport(result, args.format));
    return result.passed ? 0 : 1;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }
}

const isDirectExecution = (() => {
  if (typeof process === 'undefined' || !Array.isArray(process.argv) || typeof process.argv[1] !== 'string') {
    return false;
  }
  try {
    return import.meta.url === pathToFileURL(realpathSync(resolve(process.argv[1]))).href;
  } catch {
    return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
  }
})();

if (isDirectExecution) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
