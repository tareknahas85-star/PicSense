# Changelog

## 2.0.1 (2026-12-29)

- New TaNa Lab app icon for the program and the in-app logo.
- Fixed the Copy/Move buttons layout in the Organize window.
- First published build of the 2.0 redesign below.
- Rebuilt on 2027-01-02: duplicate detection now catches more resized copies in the **balanced** and **loose** sensitivity modes (dHash distance raised from 6 to 8 and from 10 to 12). **Strict** is unchanged. If you downloaded 2.0.1 before this date, download it again to get this fix.

## 2.0.0 (2026-12-28) — TaNa Lab Brand Kit v2 Redesign & Core Upgrade

### Design & Identity
- Unified PicSense with **TaNa Lab Brand Kit v2** (`#0B192C`, `#00B4D8`, `#F15A24`, `#F4A261`, `#F4F7FB`) while keeping bundled `Cairo` and `Inter` fonts.
- Replaced `build/icon.png`, `build/icon.ico`, and in-app SVG logo with the official TaNa Lab viewfinder icon.
- Redesigned layout from a scrolling landing page into an **Alto AI-inspired Sidebar + Workspace** app so photos fill the viewport immediately.
- Added **3-way theme mode**: **Light (default)**, **Dark**, and **System** (live `prefers-color-scheme` sync).
- Custom dark-mode-friendly accessible checkboxes, styled scrollbars, full-window drag-and-drop overlay, and `prefers-reduced-motion` support.

### Features
- Recursive **folder scanning** (pick or drop nested folders) and expanded formats (`AVIF`, `GIF`, `TIFF`, `BMP` alongside `JPG`, `PNG`, `WEBP`).
- **Offline local duplicate mode** — scan duplicates without a Gemini API key.
- **Side-by-side duplicate comparison modal** with 1-click "Keep this & trash others".
- **Manual override** for AI decision (`keep`/`review`) and category in the Detail modal, plus Prev/Next navigation.
- Live **search**, **quality filter**, **5 sort modes** (newest, oldest, size, quality, name), and grid/list toggle in both Workspace and History.
- **Queue controls** (Pause, Resume, Cancel All) with smart auto-pause on rejected API keys or repeated `429` rate limits.
- **Organize** (copy/move selected or keep photos into folders, optionally grouped by category) and **Export** (`CSV` / `JSON`).
- **Preferences tab** (theme, Gemini model selector, concurrency 1–4, duplicate sensitivity strict/balanced/loose, max history items, auto-analyze, open data folder, reset defaults).
- **Keyboard shortcuts**: `Ctrl/Cmd+A`, `Delete`, `←`/`→` in Detail modal, `Esc`.

### Fixes & Hardening
- Fixed delete-during-analysis race condition (`cancelledIds` + `AbortController`).
- Externalized history thumbnails to `userData/thumbs/`, switched to compact JSON with debounced writes, persisted computed hashes, and flagged missing files.
- Prevented duplicate session entries when adding the same file path twice.
- Added `app.requestSingleInstanceLock()`, persisted window bounds (default `1360×860`), and hardened `will-navigate` prefix check.
- Added IPC path allow-list verification against ingested/history paths for delete, reveal, preview, and organize operations.
- Localized all main-process dialogs and errors (`ar`/`en`), added English fallback category keywords, and warned when `safeStorage` falls back to local AES obfuscation.
- Expanded unit tests (`stores`, `queue`, `i18n` parity, `dHash` clustering, folder walk) and updated CI/Release workflows.

## 1.0.0
- Initial release: Gemini photo triage, local SHA-256 + dHash duplicate detection, Recycle Bin deletion, Arabic/English UI, light/dark themes, local history, and update check.
