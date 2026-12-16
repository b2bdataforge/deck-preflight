import { PKG_SLUG, PKG_VERSION, POLAR_CHECKOUT_URL } from './config.js';
import type { ScanReport, Severity } from './types.js';

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  magenta: '\x1b[35m',
  gray: '\x1b[90m',
};

function color(code: string, text: string, useColor: boolean): string {
  return useColor ? `${code}${text}${ANSI.reset}` : text;
}

function severityBadge(sev: Severity, useColor: boolean): string {
  if (sev === 'CRITICAL') return color(ANSI.bold + ANSI.red, '[CRITICAL]', useColor);
  if (sev === 'HIGH') return color(ANSI.bold + ANSI.yellow, '[HIGH]    ', useColor);
  return color(ANSI.bold + ANSI.cyan, '[MEDIUM]  ', useColor);
}

export function formatTerminalReport(report: ScanReport, useColor = true): string {
  const lines: string[] = [];
  const { summary } = report;

  const scoreColor =
    summary.score >= 85 ? ANSI.green : summary.score >= 55 ? ANSI.yellow : ANSI.red;

  lines.push('');
  lines.push(
    color(
      ANSI.bold + ANSI.cyan,
      `=== ${PKG_SLUG} v${PKG_VERSION} — Godot 4 Steam Deck & SteamOS Preflight ===`,
      useColor
    )
  );
  lines.push(`${color(ANSI.dim, 'Project:', useColor)} ${report.projectDir}`);
  lines.push(
    `${color(ANSI.dim, 'Scanned:', useColor)} ${report.filesScanned} project/scene/script files (100% offline, zero telemetry)`
  );
  lines.push(
    `${color(ANSI.bold, 'Readiness Score:', useColor)} ${color(
      ANSI.bold + scoreColor,
      `${summary.score}/100`,
      useColor
    )}  ` +
      `(${color(ANSI.red, `${summary.critical} CRITICAL`, useColor)}, ` +
      `${color(ANSI.yellow, `${summary.high} HIGH`, useColor)}, ` +
      `${color(ANSI.cyan, `${summary.medium} MEDIUM`, useColor)})`
  );
  lines.push('');

  if (report.findings.length === 0) {
    lines.push(
      color(
        ANSI.bold + ANSI.green,
        'All 5 Steam Deck & SteamOS readiness buckets passed with 0 issues!',
        useColor
      )
    );
  } else {
    for (const f of report.findings) {
      lines.push(
        `${severityBadge(f.severity, useColor)} ${color(ANSI.bold, `${f.file}:${f.line}`, useColor)} ${color(
          ANSI.gray,
          `(${f.bucketLabel})`,
          useColor
        )}`
      );
      lines.push(`  Issue: ${f.message}`);
      lines.push(`  ${color(ANSI.green, 'Fix:', useColor)}   ${f.fix}`);
      lines.push('');
    }
  }

  lines.push(color(ANSI.dim, '--------------------------------------------------------------------', useColor));
  lines.push(
    `${color(ANSI.bold, 'Auto-Fix Kit (Pro — $29 one-time):', useColor)} Generate Steam Deck (x86_64) & Steam Frame (ARM64)`
  );
  lines.push(
    'export presets, DeckCompat.gd controller focus & virtual keyboard autoload, SteamPipe VDFs, and CI workflow.'
  );
  lines.push(`  1. Get a Pro license: ${color(ANSI.cyan, POLAR_CHECKOUT_URL, useColor)}`);
  lines.push(`  2. Activate locally:  ${color(ANSI.bold, `npx ${PKG_SLUG} activate <YOUR-LICENSE-KEY>`, useColor)}`);
  lines.push(`  3. Run Auto-Fix Kit:  ${color(ANSI.bold, `npx ${PKG_SLUG} fix`, useColor)}`);
  lines.push('');

  return lines.join('\n');
}

export function formatMarkdownReport(report: ScanReport): string {
  const { summary } = report;
  const lines: string[] = [
    `# Steam Deck & SteamOS Release Readiness Report`,
    '',
    `- **Scanner:** \`${PKG_SLUG}\` v${PKG_VERSION} (offline local scan)`,
    `- **Project:** \`${report.projectDir}\``,
    `- **Scanned At:** ${report.scannedAt}`,
    `- **Files Scanned:** ${report.filesScanned}`,
    `- **Readiness Score:** **${summary.score}/100** (${summary.critical} CRITICAL, ${summary.high} HIGH, ${summary.medium} MEDIUM)`,
    '',
  ];

  if (report.findings.length === 0) {
    lines.push('## Result', '', 'No Steam Deck or SteamOS readiness issues detected across all 5 audit buckets.');
  } else {
    lines.push(
      '## Findings',
      '',
      '| Severity | Bucket | Location | Issue | Recommended Fix |',
      '| :--- | :--- | :--- | :--- | :--- |'
    );
    for (const f of report.findings) {
      const loc = `\`${f.file}:${f.line}\``;
      const msg = f.message.replace(/\|/g, '\\|');
      const fix = f.fix.replace(/\|/g, '\\|');
      lines.push(`| **${f.severity}** | ${f.bucketLabel} | ${loc} | ${msg} | ${fix} |`);
    }
  }

  lines.push(
    '',
    '## Pro Auto-Fix Kit ($29 One-Time)',
    '',
    `Unlock \`npx ${PKG_SLUG} fix\` to automatically generate Steam Deck (x86_64) & Steam Frame (ARM64) export presets, \`DeckCompat.gd\` controller focus recovery & virtual keyboard autoload, SteamPipe VDFs, and GitHub Actions CI:`,
    '',
    `- Checkout: ${POLAR_CHECKOUT_URL}`,
    `- Activate: \`npx ${PKG_SLUG} activate <YOUR-LICENSE-KEY>\``,
    `- Apply Kit: \`npx ${PKG_SLUG} fix\``,
    ''
  );

  return lines.join('\n');
}
