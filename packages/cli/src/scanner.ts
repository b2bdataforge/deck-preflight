import fs from 'node:fs';
import path from 'node:path';
import type { BucketId, Finding, ScanReport, Severity } from './types.js';

const BUCKET_LABELS: Record<BucketId, string> = {
  steamos_crash_pck: 'SteamOS Crash / Read-Only PCK',
  deck_display_legibility: 'Steam Deck 1280x800 16:10 & Legibility',
  controller_navigation: 'Controller-Only Navigation & InputMap',
  export_presets_arm64: 'Steam Deck x86_64 & Steam Frame ARM64 Presets',
  pck_bloat_hygiene: 'PCK Bloat & Release Hygiene',
};

const IGNORED_DIRS = new Set([
  '.git',
  '.godot',
  'node_modules',
  'dist',
  'release-artifacts',
  'steam_depot',
]);

const BLOAT_EXTENSIONS = new Set(['.blend', '.psd', '.kra', '.xcf']);

const INTERACTIVE_CONTROLS = new Set([
  'Button',
  'TextureButton',
  'LinkButton',
  'MenuButton',
  'OptionButton',
  'CheckBox',
  'CheckButton',
  'LineEdit',
  'TextEdit',
  'CodeEdit',
  'Slider',
  'HSlider',
  'VSlider',
  'SpinBox',
  'TabBar',
  'ItemList',
  'Tree',
]);

interface WalkResult {
  files: string[]; // relative POSIX paths with exact on-disk casing
  dirs: string[]; // relative POSIX dir paths with exact on-disk casing
  lowerToExact: Map<string, string>; // lowercase relative POSIX path -> exact on-disk path
  gdignoredDirs: Set<string>; // relative POSIX dir paths containing .gdignore
}

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

function walkProject(rootDir: string): WalkResult {
  const files: string[] = [];
  const dirs: string[] = [];
  const lowerToExact = new Map<string, string>();
  const gdignoredDirs = new Set<string>();

  function visit(absDir: string, relDir: string): void {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }

    const hasGdignore = entries.some((e) => e.isFile() && e.name === '.gdignore');
    if (hasGdignore && relDir) {
      gdignoredDirs.add(relDir);
    }

    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        const childRel = relDir ? `${relDir}/${entry.name}` : entry.name;
        dirs.push(childRel);
        lowerToExact.set(childRel.toLowerCase(), childRel);
        visit(path.join(absDir, entry.name), childRel);
      } else if (entry.isFile()) {
        const childRel = relDir ? `${relDir}/${entry.name}` : entry.name;
        files.push(childRel);
        lowerToExact.set(childRel.toLowerCase(), childRel);
      }
    }
  }

  visit(rootDir, '');
  return { files, dirs, lowerToExact, gdignoredDirs };
}

function isUnderGdignore(relPath: string, gdignoredDirs: Set<string>): boolean {
  const parts = relPath.split('/');
  for (let i = 1; i <= parts.length; i++) {
    const prefix = parts.slice(0, i).join('/');
    if (gdignoredDirs.has(prefix)) return true;
  }
  return false;
}

function parseIniSections(content: string): Map<string, Array<{ key: string; value: string; line: number }>> {
  const sections = new Map<string, Array<{ key: string; value: string; line: number }>>();
  let current = '__root__';
  sections.set(current, []);

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith(';') || raw.startsWith('#')) continue;
    const secMatch = raw.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      current = secMatch[1].trim();
      if (!sections.has(current)) sections.set(current, []);
      continue;
    }
    const eq = raw.indexOf('=');
    if (eq !== -1) {
      const key = raw.slice(0, eq).trim();
      const value = raw.slice(eq + 1).trim();
      sections.get(current)!.push({ key, value, line: i + 1 });
    }
  }
  return sections;
}

function unquote(v: string): string {
  const t = v.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}

function extractExcludePatterns(exportPresetsContent: string): string[] {
  const patterns: string[] = [];
  const regex = /^exclude_filter\s*=\s*"([^"]*)"/gm;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(exportPresetsContent)) !== null) {
    const parts = m[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    patterns.push(...parts);
  }
  return patterns;
}

function matchesGlobPattern(relPath: string, pattern: string): boolean {
  const p = pattern.trim().replace(/^res:\/\//, '');
  if (!p) return false;
  const escaped = p
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '.');
  const fullRe = new RegExp(`^${escaped}$`, 'i');
  const baseRe = new RegExp(`(^|/)${escaped}$`, 'i');
  return fullRe.test(relPath) || baseRe.test(relPath);
}

function isExcludedByFilter(relPath: string, excludePatterns: string[]): boolean {
  return excludePatterns.some((pat) => matchesGlobPattern(relPath, pat));
}

export function scanProject(inputDir: string): ScanReport {
  const projectDir = path.resolve(inputDir);
  if (!fs.existsSync(projectDir) || !fs.statSync(projectDir).isDirectory()) {
    throw new Error(`Directory not found: ${projectDir}`);
  }

  const findings: Finding[] = [];
  const addFinding = (
    id: string,
    severity: Severity,
    bucket: BucketId,
    file: string,
    line: number,
    message: string,
    fix: string
  ) => {
    findings.push({
      id,
      severity,
      bucket,
      bucketLabel: BUCKET_LABELS[bucket],
      file,
      line,
      message,
      fix,
    });
  };

  const walk = walkProject(projectDir);
  const projectGodotPath = path.join(projectDir, 'project.godot');
  const exportPresetsPath = path.join(projectDir, 'export_presets.cfg');

  let projectGodotContent = '';
  let exportPresetsContent = '';

  if (fs.existsSync(projectGodotPath)) {
    projectGodotContent = fs.readFileSync(projectGodotPath, 'utf8');
  } else {
    addFinding(
      'MISSING_PROJECT_GODOT',
      'CRITICAL',
      'steamos_crash_pck',
      'project.godot',
      1,
      'Missing project.godot in target directory.',
      'Run deck-preflight against the root directory of a Godot 4 project.'
    );
  }

  if (fs.existsSync(exportPresetsPath)) {
    exportPresetsContent = fs.readFileSync(exportPresetsPath, 'utf8');
  }

  const excludePatterns = extractExcludePatterns(exportPresetsContent);

  // =========================================================================
  // 1. Analyze project.godot (Display, InputMap, Rendering ETC2/ASTC)
  // =========================================================================
  if (projectGodotContent) {
    const sections = parseIniSections(projectGodotContent);
    const displayEntries = sections.get('display') || [];
    const displayMap = new Map(displayEntries.map((e) => [e.key, e]));

    const stretchMode = displayMap.get('window/stretch/mode');
    const stretchModeVal = stretchMode ? unquote(stretchMode.value) : '';
    if (stretchModeVal !== 'canvas_items' && stretchModeVal !== 'viewport') {
      addFinding(
        'DISPLAY_STRETCH_MODE',
        'HIGH',
        'deck_display_legibility',
        'project.godot',
        stretchMode?.line ?? 1,
        `Display stretch mode is "${stretchModeVal || 'disabled'}"; UI will not scale cleanly to Steam Deck's 1280x800 (16:10) panel.`,
        'Set display/window/stretch/mode="canvas_items" (or "viewport" for pixel art) in project.godot.'
      );
    }

    const stretchAspect = displayMap.get('window/stretch/aspect');
    const stretchAspectVal = stretchAspect ? unquote(stretchAspect.value) : 'keep';
    const vw = Number(displayMap.get('window/size/viewport_width')?.value ?? 1152);
    const vh = Number(displayMap.get('window/size/viewport_height')?.value ?? 648);
    const aspectRatio = vh > 0 ? vw / vh : 16 / 9;

    if (stretchAspectVal === 'ignore') {
      addFinding(
        'DISPLAY_ASPECT_IGNORE',
        'HIGH',
        'deck_display_legibility',
        'project.godot',
        stretchAspect?.line ?? 1,
        'Display stretch aspect is set to "ignore", which distorts UI and gameplay on Steam Deck 16:10 (1280x800).',
        'Set display/window/stretch/aspect="expand" (or "keep" with safe-area UI anchors).'
      );
    } else if (
      (stretchAspectVal === 'keep' || stretchAspectVal === 'keep_width' || stretchAspectVal === 'keep_height') &&
      Math.abs(aspectRatio - 1.6) > 0.08
    ) {
      addFinding(
        'DISPLAY_ASPECT_LETTERBOX',
        'HIGH',
        'deck_display_legibility',
        'project.godot',
        stretchAspect?.line ?? displayMap.get('window/size/viewport_width')?.line ?? 1,
        `Viewport ${vw}x${vh} with stretch/aspect="${stretchAspectVal}" causes black bars or clipping on Steam Deck 1280x800 (16:10).`,
        'Use display/window/stretch/aspect="expand" and responsive Control anchors (or target 1280x800).'
      );
    }

    const windowMode = displayMap.get('window/size/mode');
    const resizable = displayMap.get('window/size/resizable');
    const modeNum = windowMode ? Number(windowMode.value) : 0;
    const isResizableFalse = resizable && resizable.value.trim() === 'false';
    if (isResizableFalse && modeNum === 0) {
      addFinding(
        'DISPLAY_WINDOWED_TRAP',
        'HIGH',
        'deck_display_legibility',
        'project.godot',
        resizable.line,
        'Window is locked to non-resizable windowed mode (window/size/resizable=false, mode=0), which breaks Gamescope fullscreen scaling on SteamOS.',
        'Enable resizable=true or default to fullscreen (mode=3) when running under SteamOS/Gamescope.'
      );
    }

    // InputMap check: custom actions in [input] lacking Joypad bindings
    const inputEntries = sections.get('input') || [];
    // Parse raw [input] block because actions may span multiple lines
    const inputBlockMatch = projectGodotContent.match(/\[input\]([\s\S]*?)(?=\n\[|$)/);
    if (inputBlockMatch) {
      const blockStartLine =
        projectGodotContent.slice(0, inputBlockMatch.index!).split(/\r?\n/).length;
      const blockLines = inputBlockMatch[1].split(/\r?\n/);
      let currentAction: string | null = null;
      let currentActionLine = blockStartLine;
      let currentActionBuffer = '';

      const flushAction = () => {
        if (!currentAction) return;
        const hasJoypad =
          /InputEventJoypadButton/.test(currentActionBuffer) ||
          /InputEventJoypadMotion/.test(currentActionBuffer);
        if (!hasJoypad) {
          addFinding(
            'INPUTMAP_NO_JOYPAD',
            'HIGH',
            'controller_navigation',
            'project.godot',
            currentActionLine,
            `Custom InputMap action "${currentAction}" has no Joypad button or axis binding.`,
            `Add an InputEventJoypadButton or InputEventJoypadMotion event to "${currentAction}" in Project Settings -> Input Map.`
          );
        }
      };

      for (let i = 0; i < blockLines.length; i++) {
        const lineText = blockLines[i];
        const actMatch = lineText.match(/^([A-Za-z0-9_\-.]+)\s*=\s*\{/);
        if (actMatch) {
          flushAction();
          currentAction = actMatch[1];
          currentActionLine = blockStartLine + i;
          currentActionBuffer = lineText;
        } else if (currentAction) {
          currentActionBuffer += '\n' + lineText;
        }
      }
      flushAction();
    } else if (inputEntries.length > 0) {
      // fallback already handled above
    }

    // Steam Frame ARM64 ETC2/ASTC texture compression check
    const renderingEntries = sections.get('rendering') || [];
    const etc2Entry = renderingEntries.find(
      (e) => e.key === 'textures/vram_compression/import_etc2_astc'
    );
    if (!etc2Entry || etc2Entry.value.trim() !== 'true') {
      addFinding(
        'ARM64_ETC2_ASTC_DISABLED',
        'MEDIUM',
        'export_presets_arm64',
        'project.godot',
        etc2Entry?.line ?? 1,
        'ETC2/ASTC VRAM texture compression (rendering/textures/vram_compression/import_etc2_astc) is not enabled for Steam Frame (ARM64) GPUs.',
        'Set rendering/textures/vram_compression/import_etc2_astc=true in project.godot.'
      );
    }
  }

  // =========================================================================
  // 2. Analyze export_presets.cfg (x86_64 + ARM64 presets)
  // =========================================================================
  if (!exportPresetsContent) {
    addFinding(
      'EXPORT_PRESETS_MISSING',
      'MEDIUM',
      'export_presets_arm64',
      'export_presets.cfg',
      1,
      'Missing export_presets.cfg — no Linux x86_64 (Steam Deck) or Linux arm64 (Steam Frame) export presets configured.',
      'Run `npx deck-preflight fix` (Pro) or create Linux/X11 x86_64 and arm64 presets in Godot Export settings.'
    );
  } else {
    const sections = parseIniSections(exportPresetsContent);
    const presetIndices = new Set<string>();
    for (const secName of sections.keys()) {
      const m = secName.match(/^preset\.(\d+)$/);
      if (m) presetIndices.add(m[1]);
    }

    let hasLinuxX64 = false;
    let hasLinuxArm64 = false;

    for (const idx of presetIndices) {
      const base = sections.get(`preset.${idx}`) || [];
      const opts = sections.get(`preset.${idx}.options`) || [];
      const platform = unquote(base.find((e) => e.key === 'platform')?.value || '');
      if (!/linux/i.test(platform)) continue;
      const arch = unquote(opts.find((e) => e.key === 'binary_format/architecture')?.value || 'x86_64');
      if (arch === 'x86_64' || arch === 'x86_32') {
        hasLinuxX64 = true;
      }
      if (arch === 'arm64') {
        hasLinuxArm64 = true;
      }
    }

    if (!hasLinuxX64) {
      addFinding(
        'MISSING_LINUX_X64_PRESET',
        'MEDIUM',
        'export_presets_arm64',
        'export_presets.cfg',
        1,
        'No Linux x86_64 export preset found for Steam Deck / SteamOS.',
        'Add a Linux preset with binary_format/architecture="x86_64" (or run `npx deck-preflight fix`).'
      );
    }

    if (!hasLinuxArm64) {
      addFinding(
        'MISSING_LINUX_ARM64_PRESET',
        'MEDIUM',
        'export_presets_arm64',
        'export_presets.cfg',
        1,
        'No Linux arm64 export preset found for Valve Steam Frame compatibility.',
        'Add a Linux preset with binary_format/architecture="arm64" (or run `npx deck-preflight fix`).'
      );
    }
  }

  // =========================================================================
  // 3. Scan .gd scripts and .tscn scenes
  // =========================================================================
  let filesScanned = (projectGodotContent ? 1 : 0) + (exportPresetsContent ? 1 : 0);

  for (const relFile of walk.files) {
    const ext = path.extname(relFile).toLowerCase();
    const absFile = path.join(projectDir, relFile);

    // Bucket 5: Source bloat files
    if (BLOAT_EXTENSIONS.has(ext)) {
      if (!isUnderGdignore(relFile, walk.gdignoredDirs) && !isExcludedByFilter(relFile, excludePatterns)) {
        addFinding(
          'PCK_BLOAT_SOURCE_FILE',
          'MEDIUM',
          'pck_bloat_hygiene',
          relFile,
          1,
          `Raw source asset "${relFile}" (${ext}) is not excluded via .gdignore or export exclude_filter and may bloat the exported .pck.`,
          `Add *${ext} to export_presets.cfg exclude_filter or place source files inside a folder with .gdignore.`
        );
      }
      continue;
    }

    if (ext !== '.gd' && ext !== '.tscn') continue;
    // Skip our own plugin/runtime files if present in a scanned project
    if (relFile.startsWith('addons/deck_preflight/') || relFile.startsWith('addons/deck_preflight_runtime/')) {
      continue;
    }

    filesScanned++;
    const content = fs.readFileSync(absFile, 'utf8');
    const lines = content.split(/\r?\n/);

    if (ext === '.gd') {
      let hasMouseClick = false;
      let mouseClickLine = 0;
      let hasControllerOrAction = false;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNo = i + 1;
        const trimmed = line.trim();
        if (trimmed.startsWith('#')) continue;

        // Bucket 1: FileAccess.open("res://...", WRITE/READ_WRITE)
        if (
          /FileAccess\.open\s*\(\s*["']res:\/\/[^"']*["']\s*,\s*FileAccess\.(WRITE|READ_WRITE|WRITE_READ)/.test(
            line
          )
        ) {
          addFinding(
            'RES_WRITE_FILEACCESS',
            'CRITICAL',
            'steamos_crash_pck',
            relFile,
            lineNo,
            'FileAccess.open() writes to read-only "res://" path, which crashes in exported SteamOS .pck builds.',
            'Change target path from "res://" to "user://" for runtime writes.'
          );
        }

        // Bucket 1: ResourceSaver.save(..., "res://...")
        if (/ResourceSaver\.save\s*\([^)]*["']res:\/\/[^"']*["']/.test(line)) {
          addFinding(
            'RES_WRITE_RESOURCESAVER',
            'CRITICAL',
            'steamos_crash_pck',
            relFile,
            lineNo,
            'ResourceSaver.save() targets read-only "res://" path, which fails on SteamOS packaged builds.',
            'Save runtime resources under "user://" instead of "res://".'
          );
        }

        // Bucket 1: Case-sensitivity check for load()/preload()
        const resLoadRegex = /\b(?:preload|load|ResourceLoader\.load)\s*\(\s*["']res:\/\/([^"']+)["']/g;
        let m: RegExpExecArray | null;
        while ((m = resLoadRegex.exec(line)) !== null) {
          const refPath = toPosix(m[1]);
          const exact = walk.lowerToExact.get(refPath.toLowerCase());
          if (exact && exact !== refPath) {
            addFinding(
              'CASE_MISMATCH_RES_PATH',
              'CRITICAL',
              'steamos_crash_pck',
              relFile,
              lineNo,
              `Case-sensitivity mismatch: script loads "res://${refPath}" but disk filename is "res://${exact}" (crashes on SteamOS Linux).`,
              `Update the path to exact casing: "res://${exact}".`
            );
          }
        }

        // Bucket 3: Mouse-only click handlers
        if (
          /InputEventMouseButton|Input\.is_mouse_button_pressed|MOUSE_BUTTON_LEFT|MOUSE_BUTTON_RIGHT/.test(
            line
          )
        ) {
          if (!hasMouseClick) {
            hasMouseClick = true;
            mouseClickLine = lineNo;
          }
        }
        if (
          /Input\.is_action_|InputEventJoypad|is_action_pressed|is_action_just_pressed|ui_accept|ui_select/.test(
            line
          )
        ) {
          hasControllerOrAction = true;
        }

        // Bucket 4: assert(...) with function call side effects
        const assertMatch = line.match(/\bassert\s*\((.+)\)/);
        if (assertMatch) {
          const inner = assertMatch[1];
          // Detect a function/method call inside assert()
          if (/[A-Za-z_][A-Za-z0-9_]*\s*\(/.test(inner)) {
            addFinding(
              'ASSERT_SIDE_EFFECT',
              'MEDIUM',
              'export_presets_arm64',
              relFile,
              lineNo,
              'assert() invokes a function call that will be completely stripped in release SteamOS exports.',
              'Assign the function result to a variable before assert(), or handle errors explicitly.'
            );
          }
        }
      }

      if (hasMouseClick && !hasControllerOrAction) {
        addFinding(
          'MOUSE_ONLY_HANDLER',
          'HIGH',
          'controller_navigation',
          relFile,
          mouseClickLine,
          'Script handles raw mouse clicks without InputMap actions or Joypad equivalents, blocking controller-only Steam Deck play.',
          'Bind gameplay/UI actions in InputMap with Joypad events and check Input.is_action_just_pressed().'
        );
      }
    }

    if (ext === '.tscn') {
      let currentNodeType = '';
      let currentNodeName = '';

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNo = i + 1;

        // Bucket 1: ExtResource case-sensitivity mismatch
        const extResMatch = line.match(/^\[ext_resource\b[^\]]*path="res:\/\/([^"]+)"/);
        if (extResMatch) {
          const refPath = toPosix(extResMatch[1]);
          const exact = walk.lowerToExact.get(refPath.toLowerCase());
          if (exact && exact !== refPath) {
            addFinding(
              'CASE_MISMATCH_EXT_RESOURCE',
              'CRITICAL',
              'steamos_crash_pck',
              relFile,
              lineNo,
              `ExtResource case mismatch: scene references "res://${refPath}" but disk file is "res://${exact}" (fails on SteamOS Linux).`,
              `Fix ext_resource path to "res://${exact}".`
            );
          }
          continue;
        }

        // Track current [node name="..." type="..."]
        const nodeMatch = line.match(/^\[node\s+name="([^"]+)"(?:\s+type="([^"]+)")?/);
        if (nodeMatch) {
          currentNodeName = nodeMatch[1];
          currentNodeType = nodeMatch[2] || '';
          continue;
        }
        if (line.startsWith('[')) {
          currentNodeType = '';
          currentNodeName = '';
          continue;
        }

        // Bucket 2: Small font sizes < 14px
        const fontMatch = line.match(/(?:theme_override_font_sizes\/font_size|font_size)\s*=\s*(\d+)/);
        if (fontMatch) {
          const px = Number(fontMatch[1]);
          if (px > 0 && px < 14) {
            addFinding(
              'FONT_TOO_SMALL',
              'HIGH',
              'deck_display_legibility',
              relFile,
              lineNo,
              `Font size override is ${px}px on "${currentNodeName || 'Control'}" (< 14px fails Steam Deck handheld legibility).`,
              'Increase font_size to at least 14px (16–18px recommended for 1280x800 handheld displays).'
            );
          }
        }

        // Bucket 3: Interactive Control with focus_mode = 0
        if (INTERACTIVE_CONTROLS.has(currentNodeType) && /^focus_mode\s*=\s*0\b/.test(line.trim())) {
          addFinding(
            'CONTROL_FOCUS_MODE_NONE',
            'HIGH',
            'controller_navigation',
            relFile,
            lineNo,
            `Interactive ${currentNodeType} "${currentNodeName}" has focus_mode = 0 (FOCUS_NONE), making it unreachable via D-pad/gamepad.`,
            'Set focus_mode = 2 (FOCUS_ALL) so gamepad navigation can focus this control.'
          );
        }
      }
    }
  }

  // Bucket 5: test/ or tests/ directories not excluded
  for (const relDir of walk.dirs) {
    const base = path.posix.basename(relDir).toLowerCase();
    if (base === 'test' || base === 'tests') {
      const ignored =
        isUnderGdignore(relDir, walk.gdignoredDirs) ||
        isExcludedByFilter(`${relDir}/dummy.gd`, excludePatterns) ||
        isExcludedByFilter(relDir, excludePatterns);
      if (!ignored) {
        addFinding(
          'PCK_BLOAT_TEST_DIR',
          'MEDIUM',
          'pck_bloat_hygiene',
          `${relDir}/`,
          1,
          `Test directory "${relDir}/" is not excluded via .gdignore or export exclude_filter and may ship inside the release .pck.`,
          `Add a .gdignore file inside "${relDir}/" or add "${relDir}/*" to export_presets.cfg exclude_filter.`
        );
      }
    }
  }

  // Score calculation: 100 - (CRITICAL*20 + HIGH*10 + MEDIUM*5), clamped [0, 100]
  let critical = 0;
  let high = 0;
  let medium = 0;
  for (const f of findings) {
    if (f.severity === 'CRITICAL') critical++;
    else if (f.severity === 'HIGH') high++;
    else medium++;
  }
  const rawScore = 100 - (critical * 20 + high * 10 + medium * 5);
  const score = Math.max(0, Math.min(100, rawScore));

  // Sort findings by severity then file then line
  const sevRank: Record<Severity, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
  findings.sort((a, b) => {
    const sr = sevRank[a.severity] - sevRank[b.severity];
    if (sr !== 0) return sr;
    const fc = a.file.localeCompare(b.file);
    if (fc !== 0) return fc;
    return a.line - b.line;
  });

  return {
    projectDir,
    scannedAt: new Date().toISOString(),
    filesScanned,
    findings,
    summary: {
      critical,
      high,
      medium,
      total: findings.length,
      score,
    },
  };
}
