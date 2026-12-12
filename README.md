# DayPulse — Personal OS (GitHub Pages iPhone PWA)

Clean, zero-build-step multi-folder Progressive Web App ready for GitHub Pages and iPhone Home Screen installation.

## Project Structure

```text
├── index.html          # Standalone PWA entry point + iOS safe-area headers
├── manifest.json       # Web App Manifest (standalone dark mode + Home Screen icon)
├── sw.js               # Service Worker for fast app-shell caching
├── .nojekyll           # Disables Jekyll processing on GitHub Pages
├── css/
│   └── styles.css      # Matte obsidian theme, iOS safe-area insets & animations
├── icons/
│   ├── icon-192.png    # iPhone apple-touch-icon
│   ├── icon-512.png    # High-res PWA icon
│   └── icon.svg        # Vector icon
└── js/
    ├── config.js       # Evolution tiers, The Floor, Room/Skin micro-steps, Food staples, Categories
    ├── store.js        # LocalStorage state store, date/time utils, XP & modal helpers
    ├── engines.js      # 5-axis scoring, Readiness, Streaks, Proof Locker, Patterns, Web Audio & Timers
    ├── sync.js         # PG2027 Sync Bridge (Quick, Batch & Same-Origin Auto-Scan), Apple/Google Health parser
    ├── views.js        # All 6 tab renderers & modal renderers
    └── app.js          # Stealth/PIN vault, event wiring, keyboard shortcuts & bootstrap
```

## Deploy to iPhone via GitHub Pages (2 Minutes)

1. Unzip this archive and upload all files & folders (`index.html`, `manifest.json`, `sw.js`, `.nojekyll`, `css/`, `js/`, `icons/`) into your GitHub repository root (either drag-and-drop into GitHub **Add file → Upload files**, or `git add . && git commit -m "Deploy DayPulse PWA" && git push`).
2. In GitHub repo **Settings → Pages**, make sure **Branch** is `main` and folder is `/ (root)`.
3. Open `https://<your-username>.github.io/<repo-name>/` in **iPhone Safari**.
4. Tap **Share → Add to Home Screen → Add**.

## Same-Origin PG2027 Sync Tip

If this repo is hosted under the same GitHub account as your `neetpg-2027` app, both run under `https://<your-username>.github.io/` and share browser storage—tap **PG2027 Sync → Auto-Scan PG2027** to pull compatible local logs directly.
