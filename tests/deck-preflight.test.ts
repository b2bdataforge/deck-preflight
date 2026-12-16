import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  POLAR_BENEFIT_ID,
  POLAR_CHECKOUT_URL,
  POLAR_ORG_ID,
  activateLicenseKey,
  applyAutoFixKit,
  formatMarkdownReport,
  formatTerminalReport,
  mergeExportPresets,
  scanProject,
  validateStoredLicense,
} from '../packages/cli/src/index.js';

const FIXTURE_DIR = path.resolve(process.cwd(), 'fixtures/flawed-godot-game');

describe('deck-preflight offline 5-bucket scanner', () => {
  it('detects all 5 buckets in flawed-godot-game fixture', () => {
    const report = scanProject(FIXTURE_DIR);
    expect(report.filesScanned).toBeGreaterThanOrEqual(4);
    expect(report.summary.critical).toBeGreaterThanOrEqual(4);
    expect(report.summary.high).toBeGreaterThanOrEqual(5);
    expect(report.summary.medium).toBeGreaterThanOrEqual(5);
    expect(report.summary.score).toBe(0);

    const ids = new Set(report.findings.map((f) => f.id));
    // Bucket 1: SteamOS Crash / Read-Only PCK
    expect(ids.has('RES_WRITE_FILEACCESS')).toBe(true);
    expect(ids.has('RES_WRITE_RESOURCESAVER')).toBe(true);
    expect(ids.has('CASE_MISMATCH_RES_PATH')).toBe(true);
    expect(ids.has('CASE_MISMATCH_EXT_RESOURCE')).toBe(true);

    // Bucket 2: Steam Deck 1280x800 16:10 & Legibility
    expect(ids.has('DISPLAY_STRETCH_MODE')).toBe(true);
    expect(ids.has('DISPLAY_ASPECT_LETTERBOX')).toBe(true);
    expect(ids.has('DISPLAY_WINDOWED_TRAP')).toBe(true);
    expect(ids.has('FONT_TOO_SMALL')).toBe(true);

    // Bucket 3: Controller-Only Navigation & InputMap
    expect(ids.has('CONTROL_FOCUS_MODE_NONE')).toBe(true);
    expect(ids.has('INPUTMAP_NO_JOYPAD')).toBe(true);
    expect(ids.has('MOUSE_ONLY_HANDLER')).toBe(true);

    // Bucket 4: Steam Deck x86_64 & Steam Frame ARM64 Presets
    expect(ids.has('MISSING_LINUX_X64_PRESET')).toBe(true);
    expect(ids.has('MISSING_LINUX_ARM64_PRESET')).toBe(true);
    expect(ids.has('ARM64_ETC2_ASTC_DISABLED')).toBe(true);
    expect(ids.has('ASSERT_SIDE_EFFECT')).toBe(true);

    // Bucket 5: PCK Bloat & Release Hygiene
    expect(ids.has('PCK_BLOAT_SOURCE_FILE')).toBe(true);
    expect(ids.has('PCK_BLOAT_TEST_DIR')).toBe(true);
  });

  it('generates Markdown and terminal reports with Pro CTA', () => {
    const report = scanProject(FIXTURE_DIR);
    const md = formatMarkdownReport(report);
    expect(md).toContain('# Steam Deck & SteamOS Release Readiness Report');
    expect(md).toContain('Readiness Score:');
    expect(md).toContain(POLAR_CHECKOUT_URL);
    expect(md).toContain('CASE_MISMATCH_RES_PATH'.includes('CASE') ? 'Case-sensitivity mismatch' : '');

    const term = formatTerminalReport(report, false);
    expect(term).toContain('Readiness Score: 0/100');
    expect(term).toContain('npx deck-preflight fix');
    expect(term).toContain(POLAR_CHECKOUT_URL);
  });
});

describe('Polar Pro license gate', () => {
  it('rejects unactivated license validation', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-lic-empty-'));
    const licensePath = path.join(tmpDir, 'license.json');
    const res = await validateStoredLicense({ licensePath });
    expect(res.valid).toBe(false);
    if (!res.valid) {
      expect(res.reason).toContain(POLAR_CHECKOUT_URL);
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('activates and validates mocked Polar Customer Portal responses', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-lic-valid-'));
    const licensePath = path.join(tmpDir, 'license.json');

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/activate')) {
        return new Response(
          JSON.stringify({
            id: 'act_test_12345',
            license_key: {
              organization_id: POLAR_ORG_ID,
              benefit_id: POLAR_BENEFIT_ID,
              status: 'granted',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/validate')) {
        return new Response(
          JSON.stringify({
            organization_id: POLAR_ORG_ID,
            benefit_id: POLAR_BENEFIT_ID,
            status: 'granted',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not Found', { status: 404 });
    };

    const record = await activateLicenseKey('DFP-TEST-1234-5678', {
      fetchImpl: mockFetch,
      licensePath,
    });
    expect(record.activationId).toBe('act_test_12345');
    expect(record.benefitId).toBe(POLAR_BENEFIT_ID);

    const validation = await validateStoredLicense({ fetchImpl: mockFetch, licensePath });
    expect(validation.valid).toBe(true);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects license keys belonging to a different Polar benefit', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-lic-bad-'));
    const licensePath = path.join(tmpDir, 'license.json');

    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          id: 'act_wrong',
          license_key: {
            organization_id: POLAR_ORG_ID,
            benefit_id: '00000000-0000-0000-0000-000000000000',
            status: 'granted',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    await expect(
      activateLicenseKey('DFP-WRONG-BENEFIT', { fetchImpl: mockFetch, licensePath })
    ).rejects.toThrow(/benefit/i);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});

describe('Pro Auto-Fix Kit generator', () => {
  it('non-destructively merges export_presets.cfg and emits DeckCompat.gd + SteamPipe VDFs + CI workflow', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-fix-'));
    fs.cpSync(FIXTURE_DIR, tmpDir, { recursive: true });

    const res = applyAutoFixKit(tmpDir);
    expect(res.backupCreated).toBe('export_presets.cfg.bak');
    expect(res.presetsAdded).toEqual([
      'Linux - Steam Deck (x86_64)',
      'Linux - Steam Frame (ARM64)',
    ]);

    // Original Windows Desktop preset preserved
    const mergedPresets = fs.readFileSync(path.join(tmpDir, 'export_presets.cfg'), 'utf8');
    expect(mergedPresets).toContain('name="Windows Desktop"');
    expect(mergedPresets).toContain('name="Linux - Steam Deck (x86_64)"');
    expect(mergedPresets).toContain('name="Linux - Steam Frame (ARM64)"');
    expect(mergedPresets).toContain('binary_format/architecture="x86_64"');
    expect(mergedPresets).toContain('binary_format/architecture="arm64"');
    expect(mergedPresets).toContain('*.psd');

    // DeckCompat.gd emitted with focus recovery, SteamDeck=1, floating keyboard, safe area
    const deckCompat = fs.readFileSync(
      path.join(tmpDir, 'addons/deck_preflight_runtime/DeckCompat.gd'),
      'utf8'
    );
    expect(deckCompat).toContain('gui_get_focus_owner');
    expect(deckCompat).toContain('SteamDeck');
    expect(deckCompat).toContain('showFloatingGamepadTextInput');
    expect(deckCompat).toContain('get_deck_safe_rect');

    // SteamPipe VDFs and GitHub Actions workflow emitted
    const appBuild = fs.readFileSync(path.join(tmpDir, 'steam_depot/app_build.vdf'), 'utf8');
    expect(appBuild).toContain('"AppBuild"');
    expect(appBuild).toContain('depot_linux_x64.vdf');
    expect(appBuild).toContain('depot_linux_arm64.vdf');

    const wf = fs.readFileSync(
      path.join(tmpDir, '.github/workflows/godot4-steam-build.yml'),
      'utf8'
    );
    expect(wf).toContain('Linux - Steam Deck (x86_64)');
    expect(wf).toContain('Linux - Steam Frame (ARM64)');

    // Re-scanning after fix resolves preset & bloat findings
    const postReport = scanProject(tmpDir);
    const postIds = new Set(postReport.findings.map((f) => f.id));
    expect(postIds.has('MISSING_LINUX_X64_PRESET')).toBe(false);
    expect(postIds.has('MISSING_LINUX_ARM64_PRESET')).toBe(false);
    expect(postIds.has('PCK_BLOAT_SOURCE_FILE')).toBe(false);
    expect(postIds.has('PCK_BLOAT_TEST_DIR')).toBe(false);

    // Idempotent merge does not duplicate presets
    const secondMerge = mergeExportPresets(mergedPresets);
    expect(secondMerge.presetsAdded).toEqual([]);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
