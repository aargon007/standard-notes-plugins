<div align="center">

# Standard Notes Custom Plugins

**Free, open-source rich-text editors and plugins for [Standard Notes](https://standardnotes.com/) — starting with a Lexical-powered Super Editor.**

[![Build & Publish](https://img.shields.io/github/actions/workflow/status/aargon007/standard-notes-plugins/publish-plugins.yml?branch=main&label=build)](https://github.com/aargon007/standard-notes-plugins/actions/workflows/publish-plugins.yml)
[![Super Editor Version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Faargon007.github.io%2Fstandard-notes-plugins%2Fsuper-editor%2Fext.json&query=%24.version&label=super-editor&color=8b66ff)](https://aargon007.github.io/standard-notes-plugins/super-editor/ext.json)
[![License: MIT](https://img.shields.io/github/license/aargon007/standard-notes-plugins?color=8b66ff)](LICENSE)
[![Built with Lexical](https://img.shields.io/badge/editor-Lexical-blue)](https://lexical.dev/)
[![Privacy: E2EE Safe](https://img.shields.io/badge/privacy-E2EE%20safe-brightgreen)](#notes-on-limitations)

[Live Preview](https://aargon007.github.io/standard-notes-plugins/super-editor/) ·
[Install](#install-in-standard-notes) ·
[Features](#super-editor-lexical-powered-super-note-editor) ·
[Development](#local-development) ·
[License](#license)

<br />

[![Super Editor live preview](docs/super-editor-preview.png)](https://aargon007.github.io/standard-notes-plugins/super-editor/)

</div>

---

## Included Plugins

### `super-editor` (Lexical-powered Super Note editor)

A fast, lightweight block editor designed to bring rich Super Note workflows to Standard Notes:
- **Rich Text & Blocks:** Headings (H1–H3), Paragraph, Quote, Horizontal Divider, Bold / Italic / Underline / Strikethrough / Inline Code, **Text & Highlight Colors**, **Alignment**, and **Indent / Outdent**
- **Notion-Style Links:** Custom link dialog (`Cmd/Ctrl+K` or `/link`) with display text, auto-linking for pasted/typed URLs & emails, and hover popover to **Open**, **Copy**, **Edit**, or **Unlink** (works reliably inside Standard Notes Desktop, Web, and Mobile with zero `window.prompt()`)
- **Outline Sidebar:** Live collapsible Table of Contents generated from H1–H3 headings with click-to-jump highlight
- **Lists & Checklists:** Bullet, Numbered, and interactive nested Checklists
- **Slash Commands (`/`):** Keyboard-navigable menu for inserting any block quickly
- **Markdown Live Shortcuts:** `# `, `## `, `- `, `1. `, `[] `, `> `, ```` ``` ````, `---`, `**bold**`, `*italic*`, `` `code` ``
- **Code Blocks:** Syntax highlighting via Prism with language selector & copy button
- **Notion-Style Tables:** Visual 6×6 grid picker, edge `+ New row` / `+` column buttons, per-cell action menu (insert above/below/left/right, toggle header row/column, cell color tints, clear cell, delete row/column/table), live drag-to-resize interior columns (fixed 100% outer width, double-click divider to reset), horizontal scroll, and `Tab` in the last cell to append a row
- **Collapsible Toggle Sections:** Expandable nested sections with persisted open/closed state (still inspectable when note is locked!)
- **Callouts:** Info, Tip, Warning, and Caution boxes
- **Images:** External HTTPS URLs **and** drag-drop/paste/upload inline images with automatic client-side Canvas compression (WebP/JPEG, max 1280px, ≤ 180 KB target + size warning for large payloads)
- **Find & Replace (`Cmd/Ctrl+F`):** Inline search with match counter, case sensitivity, Replace & Replace All
- **Light / Dark Theme Toggle:** Consistent indigo-dark & crisp light purple-accent palette with hidden scrollbars across Desktop, Web, and Mobile
- **Import / Export:** Export `.md`, standalone `.html`, Print/PDF, and import `.md`
- **Safe Plain Text Migration:** Existing free Plain Text notes open cleanly without losing content; saves use a versioned JSON envelope (`custom-super-editor` v1) with clean plain-text `snApi.preview` generation

## Monorepo Layout

```text
packages/
├── sn-bridge/        # Typed wrapper over sn-extension-api + SN theme CSS variables
├── plugin-packager/  # Emits ext.json, offline dist.zip, and entries/*.json
└── super-editor/     # React + Vite + Lexical Super Editor plugin
```

## Local Development

```bash
pnpm install
pnpm dev
```

When opened directly in a browser, a **Standalone Dev Host** bar appears automatically so you can:
- Switch between **Starter**, **Plain Text**, and **Empty** notes
- Toggle **Locked** (read-only) mode
- Toggle **Light / Dark** Standard Notes theme variables
- Preview **Mobile (`390px`)** layout
- Inspect live serialized `snApi.text` and `snApi.preview`

## Test, Build & Package

```bash
pnpm typecheck
pnpm test
pnpm build
SN_PLUGIN_BASE_URL="https://aargon007.github.io/standard-notes-plugins" pnpm package
```

Outputs are written to `release/`:
- `release/super-editor/index.html` (single self-contained bundle)
- `release/super-editor/dist.zip` (offline cache bundle for Standard Notes Desktop)
- `release/super-editor/ext.json`
- `release/entries/dev.custom.super-editor.json`

## Install in Standard Notes

This repository automatically builds and publishes to GitHub Pages (`https://aargon007.github.io/standard-notes-plugins/`) on every push to `main` and release tag (`v*`).

1. In Standard Notes (Desktop or Web), open **Preferences → General → Advanced Options → Install External Package**.
2. Paste the published descriptor URL:
   ```text
   https://aargon007.github.io/standard-notes-plugins/super-editor/ext.json
   ```
3. Confirm installation and select **Super Editor** as the editor for any note.

Direct offline bundle (`dist.zip`) and entry JSON are published alongside it:
- Entry JSON: `https://aargon007.github.io/standard-notes-plugins/entries/dev.custom.super-editor.json`
- Offline ZIP: `https://aargon007.github.io/standard-notes-plugins/super-editor/dist.zip`

## Notes on Limitations
- Custom iframe plugins cannot access Standard Notes' native encrypted FileSafe/Files uploader directly. Inline images are therefore auto-compressed and embedded as WebP/JPEG data URLs (with size warnings), and external HTTPS URLs are also supported.
- Desktop & Web apps cache `dist.zip` cleanly for offline use; mobile clients run custom plugins inside WebView iframes.

## License

[MIT](LICENSE) © 2026 Md Muhaiminul
