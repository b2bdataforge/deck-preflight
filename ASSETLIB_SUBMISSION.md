# Godot Asset Library Submission — Deck Preflight v1.0.0

- **Status:** Submitted (pending Godot Asset Library moderator review)
- **Submission URL:** https://godotengine.org/asset-library/asset/edit/25494
- **Publisher Account:** `b2bdataforge`

## Submitted Metadata

- **Title:** `Deck Preflight - Steam Deck & SteamOS Readiness`
- **Category:** `Tools`
- **Godot Version (Minimum):** `4.2` (compatible with Godot `4.2` – `4.6+`)
- **Asset Version:** `1.0.0`
- **License:** `MIT`
- **Repository Host:** `GitHub`
- **Repository URL:** `https://github.com/b2bdataforge/deck-preflight`
- **Issues URL:** `https://github.com/b2bdataforge/deck-preflight/issues`
- **Download Commit:** `2b31c0a8a1b6ff2ce576ff5cafc0b6b46256df96` (clean `.gitattributes` `export-ignore` archive containing only `addons/deck_preflight/`, `LICENSE`, and `README.md`)
- **Computed Archive URL:** `https://github.com/b2bdataforge/deck-preflight/archive/2b31c0a8a1b6ff2ce576ff5cafc0b6b46256df96.zip`
- **Icon URL (128x128 PNG):** `https://raw.githubusercontent.com/b2bdataforge/deck-preflight/2b31c0a8a1b6ff2ce576ff5cafc0b6b46256df96/addons/deck_preflight/icon.png`

## Description

Offline 5-bucket Steam Deck (x86_64) and Steam Frame (ARM64) release readiness scanner for Godot 4.2-4.6+. Runs 100% locally inside the Godot 4 Editor dock (and optional CLI via `npx deck-preflight scan`) with zero telemetry and zero uploads.

Detects:
1. **CRITICAL — SteamOS Crash / Read-Only PCK:** `FileAccess.open("res://...", WRITE/READ_WRITE)`, `ResourceSaver.save` targeting `res://`, and Linux filename case-sensitivity mismatches in `load()`/`preload()`/`ExtResource`.
2. **HIGH — Steam Deck 1280x800 (16:10) & Legibility:** Missing `canvas_items`/`viewport` stretch mode, rigid aspect ratio settings, windowed-only traps, and `< 14px` font size overrides.
3. **HIGH — Controller-Only Navigation & InputMap:** Interactive `Control` nodes with `focus_mode = 0`, custom `InputMap` actions missing Joypad bindings, and mouse-only click handlers.
4. **MEDIUM — Steam Deck x86_64 & Steam Frame ARM64 Presets:** Missing Linux `x86_64`/`arm64` presets, disabled `import_etc2_astc`, and `assert()` lines invoking functions stripped in release exports.
5. **MEDIUM — PCK Bloat & Release Hygiene:** Raw `.blend`, `.psd`, `.kra`, `.xcf` source files and `test/`/`tests/` directories not excluded via `.gdignore` or `exclude_filter`.

Includes an optional external Pro Auto-Fix Kit ($29 one-time Polar license key) to generate non-destructive Steam Deck & Steam Frame export presets, `DeckCompat.gd` controller focus & virtual keyboard Autoload, SteamPipe VDFs, and GitHub Actions CI workflow.
