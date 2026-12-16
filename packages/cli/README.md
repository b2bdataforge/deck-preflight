# deck-preflight

**Zero-server Godot 4 Steam Deck & SteamOS Release Readiness CLI.**

Audit any Godot 4 project locally in seconds (zero telemetry, zero uploads) for SteamOS read-only `.pck` crashes, Linux case-sensitivity mismatches, `1280x800` (16:10) scaling & font legibility, broken controller navigation, missing Steam Deck (`x86_64`) / Steam Frame (`arm64`) export presets, and source-file `.pck` bloat.

## Usage

```bash
# Free offline 5-bucket audit
npx deck-preflight scan .

# Export Markdown report
npx deck-preflight scan . --report deck-audit.md

# Activate $29 one-time Pro License Key
npx deck-preflight activate <YOUR-LICENSE-KEY>

# Generate Steam Deck & Steam Frame presets, DeckCompat.gd, SteamPipe VDFs, and CI workflow
npx deck-preflight fix .
```

## Pro Auto-Fix Kit ($29 One-Time)

Get a one-time Polar License Key (5 activations, no subscription):
https://buy.polar.sh/polar_cl_vJhNBikfdgcwQDbFNc6cScUC8uiZQ59tKbb2A3SrKjv

## Repository & Godot 4 EditorPlugin

Download the native Godot 4.2–4.6 EditorPlugin zip from GitHub Releases:
https://github.com/b2bdataforge/deck-preflight

## License

MIT © 2026 b2bdataforge
