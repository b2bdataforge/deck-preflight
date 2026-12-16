# deck-preflight

**Zero-server Godot 4 Steam Deck & SteamOS Release Readiness CLI + Native Godot 4 EditorPlugin.**

Catch SteamOS read-only `.pck` crashes, Linux case-sensitivity bugs, `1280x800` (16:10) scaling/legibility issues, broken controller focus, missing Steam Deck (`x86_64`) / Steam Frame (`arm64`) export presets, and source-file `.pck` bloat locally in seconds—with zero telemetry and zero uploads.

---

## Quick Start (Free Offline CLI)

Run instantly in any Godot 4 project directory without installing anything:

```bash
npx deck-preflight scan .
```

Generate a Markdown audit report for PRs or Steam release checklists:

```bash
npx deck-preflight scan . --report deck-audit.md
```

---

## What It Audits (5 Buckets — 100% Offline)

1. **CRITICAL — SteamOS Crash / Read-Only PCK**
   - `FileAccess.open("res://...", FileAccess.WRITE / READ_WRITE)` and `ResourceSaver.save(..., "res://...")` runtime writes that crash on exported SteamOS `.pck` builds.
   - Case-sensitivity mismatches between `res://` paths in `load()`, `preload()`, `ResourceLoader.load()`, and `.tscn` `ExtResource` entries vs. actual filenames on disk (passes on macOS/Windows, crashes on SteamOS Linux).
2. **HIGH — Steam Deck 1280x800 (16:10) & Legibility**
   - Missing `canvas_items` or `viewport` stretch mode.
   - Rigid aspect ratio settings that clip or heavy-letterbox `1280x800` (16:10).
   - Non-resizable windowed-only traps that interfere with SteamOS Gamescope fullscreen scaling.
   - `.tscn` font size overrides `< 14px` that fail handheld legibility.
3. **HIGH — Controller-Only Navigation & InputMap**
   - Interactive `Control` nodes (`Button`, `LineEdit`, `Slider`, `OptionButton`, `CheckBox`, etc.) explicitly setting `focus_mode = 0`.
   - Custom `InputMap` actions in `project.godot` lacking `InputEventJoypadButton` or `InputEventJoypadMotion`.
   - Mouse-only click handlers without controller or InputMap action equivalents.
4. **MEDIUM — Steam Deck x86_64 & Steam Frame ARM64 Presets**
   - Missing `Linux` `x86_64` export preset in `export_presets.cfg`.
   - Missing `Linux` `arm64` preset or disabled `rendering/textures/vram_compression/import_etc2_astc` for Valve Steam Frame compatibility.
   - `assert(...)` lines invoking functions with potential side effects stripped in release exports.
5. **MEDIUM — PCK Bloat & Release Hygiene**
   - Raw `.blend`, `.psd`, `.kra`, `.xcf` source assets or `test/`/`tests/` directories not excluded via `.gdignore` or `exclude_filter`.

---

## Native Godot 4 EditorPlugin (`addons/deck_preflight`)

1. Download `deck-preflight-godot4-addon-v1.0.0.zip` from [GitHub Releases](https://github.com/b2bdataforge/deck-preflight/releases).
2. Extract `addons/deck_preflight/` into your Godot 4.2–4.6 project.
3. Enable **Deck Preflight — Steam Deck & SteamOS Readiness** under **Project -> Project Settings -> Plugins**.
4. Open the **Deck Preflight** dock on the right panel and click **Run Steam Deck Preflight Scan**.

---

## Deck Preflight Pro Auto-Fix Kit ($29 One-Time)

Unlock automated Steam Deck & SteamOS release scaffolding in both the CLI and Godot 4 EditorPlugin with a one-time **$29** Polar License Key (up to 5 machine activations, zero subscriptions):

- **Purchase Pro License ($29 one-time):** https://buy.polar.sh/polar_cl_vJhNBikfdgcwQDbFNc6cScUC8uiZQ59tKbb2A3SrKjv
- **Activate locally:**
  ```bash
  npx deck-preflight activate <YOUR-LICENSE-KEY>
  ```
- **Apply Auto-Fix Kit:**
  ```bash
  npx deck-preflight fix .
  ```

### What `fix` Generates
- **Non-destructive `export_presets.cfg` merge** (backs up existing file to `export_presets.cfg.bak`) adding `"Linux - Steam Deck (x86_64)"` and `"Linux - Steam Frame (ARM64)"` presets with source-bloat `exclude_filter` rules.
- **`addons/deck_preflight_runtime/DeckCompat.gd`** drop-in Godot 4 Autoload with automatic controller focus recovery, Steam Deck / SteamOS environment detection (`SteamDeck=1`), optional `Steam.showFloatingGamepadTextInput` virtual keyboard hook on `LineEdit` focus when GodotSteam is present, and `1280x800` 16:10 safe-area helpers.
- **`steam_depot/`** templates (`app_build.vdf`, `depot_linux_x64.vdf`, `depot_linux_arm64.vdf`) and **`.github/workflows/godot4-steam-build.yml`** CI workflow.

---

## License

MIT © 2026 b2bdataforge
