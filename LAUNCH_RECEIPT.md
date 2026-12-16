# Launch Receipt — `deck-preflight` v1.0.0

- **Publisher:** `b2bdataforge` (`b2bdataforge@gmail.com`)
- **Release Date:** 2026-12-16
- **Version:** `1.0.0`
- **Clean AssetLib Archive Commit:** `2b31c0a8a1b6ff2ce576ff5cafc0b6b46256df96`

## Live Distribution Endpoints

| Surface | URL | Verification |
| :--- | :--- | :--- |
| **npm Package** | https://www.npmjs.com/package/deck-preflight | `dist-tags.latest === "1.0.0"`, clean-room `npx --yes deck-preflight@1.0.0 scan` verified |
| **GitHub Repository** | https://github.com/b2bdataforge/deck-preflight | Public repo under `b2bdataforge`, HTTP 200 |
| **GitHub Release (`v1.0.0`)** | https://github.com/b2bdataforge/deck-preflight/releases/tag/v1.0.0 | Published with `RELEASE_NOTES.md` |
| **Godot 4 Addon Archive** | https://github.com/b2bdataforge/deck-preflight/releases/download/v1.0.0/deck-preflight-godot4-addon-v1.0.0.zip | HTTP 200, AssetLib structure verified |
| **Godot Asset Library Submission** | https://godotengine.org/asset-library/asset/edit/25494 | Submitted (`Tools`, MIT, Godot 4.2+, commit `2b31c0a8a1b6ff2ce576ff5cafc0b6b46256df96`), pending moderator review |
| **itch.io Public Tool Listing** | https://b2bdataforge.itch.io/deck-preflight | Public (`$0 / No payments`), `butler` channel `godot4-addon` (Upload `#21508466`, Build `#2740242`, v1.0.0), cover `630x500` & preview `1280x720` live |
| **Polar Pro Checkout ($29 One-Time)** | https://buy.polar.sh/polar_cl_vJhNBikfdgcwQDbFNc6cScUC8uiZQ59tKbb2A3SrKjv | HTTP 200 |

## Public Polar Customer Portal IDs (Zero Secrets)

- **Organization ID:** `60405e01-f298-4487-9dea-37761f3a953f`
- **License Key Benefit ID:** `f285041c-1142-4482-b88c-35df53147364` (Prefix: `DFP`, 5 activations)
- **Product ID:** `dafb7eb9-7658-4107-a4fe-3871ca9baffa`

## Local Credentials Note (Gitignored)

All generated store account credentials and deployment keys (`ITCH_USERNAME`, `ITCH_EMAIL`, `ITCH_PASSWORD`, `BUTLER_API_KEY`, `GODOT_ASSETLIB_USERNAME`, `GODOT_ASSETLIB_EMAIL`, `GODOT_ASSETLIB_PASSWORD`, and Polar IDs) are stored locally in the gitignored `.env.publish` file (`chmod 600`) at the repository root. Native Apple Silicon `butler` (`v15.32.0`) is installed in gitignored `.tools/butler`.

## Verification Summary

- **Vitest Test Suite:** 6/6 tests passing (all 5 scanner buckets, case-mismatch detection, Markdown/terminal reports, Polar license activation/validation gate, non-destructive `export_presets.cfg` merge, `DeckCompat.gd` & SteamPipe VDF/CI generation).
- **Godot 4 Headless Parse Check:** Passed with 0 script errors on Godot 4.7.2 (`plugin.gd`, `scanner.gd`, `fixer.gd`, `dock.gd`, and generated `DeckCompat.gd`).
- **Zero-Leak Artifact Guard (`npm run verify:artifacts`):** Passed with 0 violations across git tracked files, git commit log metadata, `.tgz`, and `.zip`.
