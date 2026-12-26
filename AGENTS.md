<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Desktop Release & Signing Workflow

This project uses a **hybrid release pipeline** (see [desktop.yml](.github/workflows/desktop.yml), [release.mjs](scripts/release.mjs), and local `docs/RELEASE_WORKFLOW.md` if present):

- **macOS (`aarch64` & `x64`)**: built locally on Apple Silicon Mac via `npm run release:macos -- <version>` (avoids stalling GitHub Actions `macos-latest` runners).
- **Windows (`x64`)**: built on GitHub Actions `windows-latest` automatically when pushing a `desktop-v*` tag.
- **Signing & website sync**: triggered manually on `ubuntu-latest` after both builds finish:
  ```bash
  gh workflow run desktop.yml -f action=sign-and-sync -f tag=desktop-v<version>
  ```
  It signs any unsigned macOS `.app.tar.gz` bundles, synthesizes the 3-platform `latest.json`, updates `website/public/`, uploads the GitHub fallback `latest.json`, and commits/pushes to `master` (triggering Cloudflare Workers deployment).

### Standard 3-Step Release

```bash
# 1. Add changelog entry in release-meta.json, sync version, commit, tag, and push (starts cloud Windows build)
npm run release:prepare -- <version>
git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock release-meta.json desktop/changelog.ts website/src/data/releases.json
git commit -m "release: 照片分分 v<version>"
git tag desktop-v<version>
git push origin master desktop-v<version>

# 2. Build, sign (if local key exists), and upload macOS Apple Silicon + Intel bundles
npm run release:macos -- <version>

# 3. After both local macOS upload and cloud Windows build finish:
gh workflow run desktop.yml -f action=sign-and-sync -f tag=desktop-v<version>
```

### Tauri Updater Signing Key Convention

- **Default local path**: `~/.tauri/zhaopianfenfen-updater.key` (paired `.pub` alongside; auto-loaded by `scripts/release.mjs macos-upload`, overridable via `TAURI_SIGNING_PRIVATE_KEY_PATH` or `TAURI_SIGNING_PRIVATE_KEY`).
- **CI secret**: GitHub Actions Secret `TAURI_SIGNING_PRIVATE_KEY` (used by `build-windows` and as fallback in `sign-and-sync`).
- **Public key ID** configured in `src-tauri/tauri.conf.json`: `B7BCA86057244D42`.
- Never commit private keys to git or store them inside IDE chat/scratch folders.

## Preview & Banner Maintenance

Whenever desktop UI layout, navigation copy, or key product positioning changes, regenerate **both** the website screenshot and the composite GitHub README banner by running:

```bash
npm run desktop:ui && node scripts/generate-previews.mjs
```

- `website/public/desktop-preview.png` — standalone 2× Retina desktop app preview captured from `desktop/dist` with generic multi-scene demo data (`标签管理`, `商品分类`, `活动照片`, `摄影素材`, `设备巡检`).
- `docs/github-banner.png` — composite GitHub README banner captured from the built website hero (`.hero-visual`), which **must** include the desktop window frame, the curved red connector arrow, **and** the floating exported archive folder tree together (never just the raw app screenshot alone).
- Reusable sample photo thumbnails live in `scripts/preview-assets/`.
