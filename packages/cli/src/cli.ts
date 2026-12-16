#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { PKG_SLUG, PKG_VERSION, POLAR_CHECKOUT_URL } from './config.js';
import { applyAutoFixKit } from './fixer.js';
import { activateLicenseKey, readStoredLicense, validateStoredLicense } from './license.js';
import { formatMarkdownReport, formatTerminalReport } from './reporter.js';
import { scanProject } from './scanner.js';

function printHelp(): void {
  console.log(`
${PKG_SLUG} v${PKG_VERSION} — Godot 4 Steam Deck & SteamOS Release Readiness CLI

Usage:
  npx ${PKG_SLUG} scan [dir] [--report deck-audit.md] [--json] [--no-color]
  npx ${PKG_SLUG} activate <license-key>
  npx ${PKG_SLUG} status
  npx ${PKG_SLUG} fix [dir]

Commands:
  scan [dir]        Offline 5-bucket Steam Deck & SteamOS audit (default: current directory).
                    Zero telemetry, zero uploads.
  activate <key>    Activate your $29 one-time Polar Pro License Key locally.
  status            Show local Pro license activation status.
  fix [dir]         [Pro] Generate Steam Deck (x86_64) & Steam Frame (ARM64) export presets,
                    DeckCompat.gd autoload, SteamPipe VDFs, and GitHub Actions CI workflow.

Pro License ($29 one-time):
  ${POLAR_CHECKOUT_URL}
`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    printHelp();
    process.exit(0);
  }
  if (args.includes('-v') || args.includes('--version')) {
    console.log(PKG_VERSION);
    process.exit(0);
  }

  const cmd = args[0];

  if (cmd === 'scan') {
    let targetDir = '.';
    let reportPath: string | null = null;
    let jsonMode = false;
    let noColor = !process.stdout.isTTY;

    for (let i = 1; i < args.length; i++) {
      const a = args[i];
      if (a === '--report') {
        reportPath = args[++i] ?? 'deck-audit.md';
      } else if (a.startsWith('--report=')) {
        reportPath = a.slice('--report='.length);
      } else if (a === '--json') {
        jsonMode = true;
      } else if (a === '--no-color') {
        noColor = true;
      } else if (!a.startsWith('-')) {
        targetDir = a;
      }
    }

    const report = scanProject(targetDir);
    if (reportPath) {
      const absReport = path.resolve(reportPath);
      fs.writeFileSync(absReport, formatMarkdownReport(report), 'utf8');
      if (!jsonMode) {
        console.error(`Wrote Markdown audit report to ${absReport}`);
      }
    }

    if (jsonMode) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(formatTerminalReport(report, !noColor));
    }
    return;
  }

  if (cmd === 'activate') {
    const key = args[1];
    if (!key) {
      console.error(`Usage: npx ${PKG_SLUG} activate <YOUR-LICENSE-KEY>`);
      console.error(`Get a $29 one-time Pro license at ${POLAR_CHECKOUT_URL}`);
      process.exit(1);
    }
    const record = await activateLicenseKey(key);
    console.log(`Activated Deck Preflight Pro license on "${record.label}".`);
    console.log(`Activation ID: ${record.activationId}`);
    console.log(`Now run: npx ${PKG_SLUG} fix [project-dir]`);
    return;
  }

  if (cmd === 'status') {
    const stored = readStoredLicense();
    if (!stored) {
      console.log('License Status: Not activated (Free offline scanner mode)');
      console.log(`Upgrade to Pro ($29 one-time): ${POLAR_CHECKOUT_URL}`);
      return;
    }
    console.log('License Status: Activated');
    console.log(`  Label:          ${stored.label}`);
    console.log(`  Activation ID:  ${stored.activationId}`);
    console.log(`  Activated At:   ${stored.activatedAt}`);
    console.log(`  Last Validated: ${stored.lastValidatedAt}`);
    return;
  }

  if (cmd === 'fix') {
    const targetDir = args[1] && !args[1].startsWith('-') ? args[1] : '.';
    const check = await validateStoredLicense();
    if (!check.valid) {
      console.error(`Pro License Required: ${check.reason}`);
      process.exit(1);
    }
    const result = applyAutoFixKit(targetDir);
    console.log(`\nDeck Preflight Pro Auto-Fix Kit applied to ${result.projectDir}`);
    if (result.backupCreated) {
      console.log(`  Backup: ${result.backupCreated}`);
    }
    if (result.presetsAdded.length > 0) {
      console.log(`  Presets added: ${result.presetsAdded.join(', ')}`);
    } else {
      console.log('  Presets: Linux x86_64 and ARM64 presets already present.');
    }
    console.log('  Files written:');
    for (const f of result.filesWritten) {
      console.log(`    - ${f}`);
    }
    console.log('\nNext step: Add addons/deck_preflight_runtime/DeckCompat.gd as an Autoload in Project Settings.');
    return;
  }

  console.error(`Unknown command: "${cmd}". Run \`npx ${PKG_SLUG} --help\` for usage.`);
  process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
