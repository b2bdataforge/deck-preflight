# v1.0.0 — Godot 4 Steam Deck & SteamOS Preflight

Initial public release of **deck-preflight** — a zero-server Godot 4 Steam Deck & SteamOS release readiness scanner and Pro Auto-Fix Kit.

## Included in v1.0.0

### Free Offline Audit Engine (CLI + Native Godot 4.2–4.6 EditorPlugin)
- **CRITICAL — SteamOS Crash / Read-Only PCK**: Detects `FileAccess.open("res://...", WRITE/READ_WRITE)`, `ResourceSaver.save` to `res://`, and case-sensitivity mismatches in `load()` / `preload()` / `ExtResource` paths.
- **HIGH — Steam Deck 1280x800 (16:10) & Legibility**: Checks stretch mode, 16:10 aspect handling, windowed-only traps, and `< 14px` font size overrides.
- **HIGH — Controller-Only Navigation & InputMap**: Detects interactive `Control` nodes with `focus_mode = 0`, custom `InputMap` actions missing Joypad bindings, and mouse-only click handlers.
- **MEDIUM — Steam Deck x86_64 & Steam Frame ARM64 Presets**: Checks `Linux` `x86_64` and `arm64` presets, `import_etc2_astc` texture compression, and `assert()` function calls stripped in release exports.
- **MEDIUM — PCK Bloat & Release Hygiene**: Flags unexcluded `.blend`, `.psd`, `.kra`, `.xcf` source files and `test/`/`tests/` directories.

### Pro Auto-Fix Kit ($29 One-Time Polar License Key)
- Non-destructive `export_presets.cfg` backup & merge (`Linux - Steam Deck (x86_64)` + `Linux - Steam Frame (ARM64)` + bloat `exclude_filter`).
- Drop-in `addons/deck_preflight_runtime/DeckCompat.gd` Autoload (controller focus recovery, `SteamDeck=1` detection, optional GodotSteam floating keyboard hook, 16:10 safe-area helpers).
- Ready-to-edit `steam_depot/` SteamPipe VDFs (`app_build.vdf`, `depot_linux_x64.vdf`, `depot_linux_arm64.vdf`) and `.github/workflows/godot4-steam-build.yml`.

## Install
- **CLI:** `npx deck-preflight scan .`
- **Godot 4 Addon:** Download `deck-preflight-godot4-addon-v1.0.0.zip` below and extract `addons/deck_preflight/` into your Godot 4 project.
- **Pro License ($29 one-time):** https://buy.polar.sh/polar_cl_vJhNBikfdgcwQDbFNc6cScUC8uiZQ59tKbb2A3SrKjv
