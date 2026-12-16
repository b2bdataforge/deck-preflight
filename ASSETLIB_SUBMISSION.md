# Godot Asset Library Submission — Deck Preflight v1.0.0

Ready-to-paste fields for https://godotengine.org/asset-library/asset/submit:

- **Title:** `Deck Preflight — Steam Deck & SteamOS Readiness`
- **Category:** `Tools`
- **Godot Version:** `4.2` (compatible with Godot `4.2` – `4.6+`)
- **Version:** `1.0.0`
- **License:** `MIT`
- **Repository Host:** `GitHub`
- **Repository URL:** `https://github.com/b2bdataforge/deck-preflight`
- **Issues URL:** `https://github.com/b2bdataforge/deck-preflight/issues`
- **Download Commit / Tag:** `94e5de6994ef74772ffefa251e86b0ec2769e2d5` (Tag: `v1.0.0`)
- **Download Asset URL (GitHub Release):** `https://github.com/b2bdataforge/deck-preflight/releases/download/v1.0.0/deck-preflight-godot4-addon-v1.0.0.zip`
- **Icon URL (128x128 PNG):** `https://raw.githubusercontent.com/b2bdataforge/deck-preflight/94e5de6994ef74772ffefa251e86b0ec2769e2d5/addons/deck_preflight/icon.png`

## Description

Offline 5-bucket Steam Deck (x86_64) & Steam Frame (ARM64) release readiness scanner for Godot 4.2–4.6+. Runs 100% locally inside the Godot 4 Editor dock with zero telemetry and zero uploads.

Detects:
1. **CRITICAL — SteamOS Crash / Read-Only PCK:** `FileAccess.open("res://...", WRITE/READ_WRITE)`, `ResourceSaver.save` targeting `res://`, and case-sensitivity mismatches between `res://` paths in `load()`/`preload()`/`ExtResource` and actual filenames on disk.
2. **HIGH — Steam Deck 1280x800 (16:10) & Legibility:** Missing `canvas_items`/`viewport` stretch mode, rigid aspect ratio settings, windowed-only traps, and `< 14px` font size overrides.
3. **HIGH — Controller-Only Navigation & InputMap:** Interactive `Control` nodes with `focus_mode = 0`, custom `InputMap` actions missing Joypad bindings, and mouse-only click handlers.
4. **MEDIUM — Steam Deck x86_64 & Steam Frame ARM64 Presets:** Missing Linux `x86_64`/`arm64` presets, disabled `import_etc2_astc`, and `assert()` lines invoking functions stripped in release exports.
5. **MEDIUM — PCK Bloat & Release Hygiene:** Raw `.blend`, `.psd`, `.kra`, `.xcf` source files and `test/`/`tests/` directories not excluded via `.gdignore` or `exclude_filter`.

Includes optional Pro Auto-Fix Kit ($29 one-time Polar license key) to generate non-destructive Steam Deck & Steam Frame export presets, `DeckCompat.gd` controller focus & virtual keyboard Autoload, SteamPipe VDFs, and GitHub Actions CI workflow.
