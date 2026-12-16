# Launch Receipt — `deck-preflight` v1.0.0

- **Publisher:** `b2bdataforge` (`b2bdataforge@gmail.com`)
- **Release Date:** 2026-12-16
- **Version:** `1.0.0`
- **Base Release Commit:** `94e5de6994ef74772ffefa251e86b0ec2769e2d5`

## Live Distribution Endpoints

| Surface | URL | Verification |
| :--- | :--- | :--- |
| **npm Package** | https://www.npmjs.com/package/deck-preflight | `dist-tags.latest === "1.0.0"`, clean-room `npx --yes deck-preflight@1.0.0 scan` verified |
| **GitHub Repository** | https://github.com/b2bdataforge/deck-preflight | Public repo under `b2bdataforge`, HTTP 200 |
| **GitHub Release (`v1.0.0`)** | https://github.com/b2bdataforge/deck-preflight/releases/tag/v1.0.0 | Published with `RELEASE_NOTES.md` |
| **Godot 4 Addon Archive** | https://github.com/b2bdataforge/deck-preflight/releases/download/v1.0.0/deck-preflight-godot4-addon-v1.0.0.zip | HTTP 200, AssetLib structure verified |
| **Polar Pro Checkout ($29 One-Time)** | https://buy.polar.sh/polar_cl_vJhNBikfdgcwQDbFNc6cScUC8uiZQ59tKbb2A3SrKjv | HTTP 200 |

## Public Polar Customer Portal IDs (Zero Secrets)

- **Organization ID:** `60405e01-f298-4487-9dea-37761f3a953f`
- **License Key Benefit ID:** `f285041c-1142-4482-b88c-35df53147364` (Prefix: `DFP`, 5 activations)
- **Product ID:** `dafb7eb9-7658-4107-a4fe-3871ca9baffa`

## Verification Summary

- **Vitest Test Suite:** 6/6 tests passing (all 5 scanner buckets, case-mismatch detection, Markdown/terminal reports, Polar license activation/validation gate, non-destructive `export_presets.cfg` merge, `DeckCompat.gd` & SteamPipe VDF/CI generation).
- **Godot 4 Headless Parse Check:** Passed with 0 script errors on Godot 4.7.2 (`plugin.gd`, `scanner.gd`, `fixer.gd`, `dock.gd`, and generated `DeckCompat.gd`).
- **Zero-Leak Artifact Guard (`npm run verify:artifacts`):** Passed with 0 violations across git tracked files, git commit log metadata, `.tgz`, and `.zip`.
