# JTube — Advanced Video and Music Streaming PWA

> **Your Media. Your Rhythm. Your Experience.**

JTube is a production-ready, unified video and music streaming Progressive Web Application built with React, TypeScript, Vite, Tailwind CSS, IndexedDB, Web Audio API, Media Session API, and a GitHub Pages–ready architecture.

---

## Key Features

- **Music-first interface:** Home, Explore, Library, mood chips, Quick picks, history-based Listen again, playlist shelves, track menus, music search rows, and a Now Playing screen with Up next, Lyrics and Related tabs. The original video home remains accessible under Videos. Discovery uses the existing configured providers; charts and new-release shortcuts are search-based, not official YouTube Music charts. No YouTube account synchronization is provided.

- **Unified Video & Music Modes:** Switch seamlessly between **JTube Video** and **JTube Music**, or toggle Audio/Video playback mid-track while preserving timestamps, queue, volume, and playback speed.
- **Real Content Integrations (Zero Fake Listings):**
  - **YouTube IFrame Player API** + optional user-supplied **YouTube Data API v3** key + configurable **Piped / Invidious** public API failover + YouTube oEmbed.
  - **Audius Open Music Discovery API** (zero API key, full-length real audio streams, artist profiles, trending genres).
  - **Internet Archive** (`archive.org`) open audio & video streams (live concerts, classic cinema, podcasts).
  - **iTunes Search & Wikipedia** metadata/autocomplete/artist bios.
  - **LRCLIB** time-synchronized `.lrc` lyrics + karaoke highlighting + tap-to-seek + unsynchronized fallback.
  - **Local Device Media** (MP3, FLAC, WAV, OGG, M4A, MP4, WebM) playing 100% offline.
- **Persistent Playback Architecture:** `<audio>`, `<video>`, and the YouTube `<iframe>` remain mounted in a root `PersistentPlayerDock`, preventing player destruction when navigating between pages.
- **JTube Sound Lab (Web Audio API DSP):** 10-band graphic EQ, parametric EQ filter, bass/treble/vocal clarity enhancers, mid-side stereo widener, channel balance, loudness normalization, compressor, brickwall limiter, volume booster (+9 dB), 14 built-in presets, JSON import/export, and real-time FFT spectrum + waveform analyzers (for CORS-enabled direct audio streams and local files).
- **Intelligent Modes:** Smart Mix, JTube Flow, JTube Focus (Pomodoro timer + offline procedural Web Audio ambient soundscapes), JTube Party visualizer, Discover, Time Machine (1960s–2020s), Mood playlists, and local Listening Insights.
- **Library & Collections:** Drag-and-drop playlists, collection folders, duplicate detection, smart playlist generation, custom artwork upload, M3U8/JSON import & export, Watch Later, Liked Media, History, and full JSON backup/restore in IndexedDB.
- **Privacy & Distraction Management:** `youtube-nocookie.com` embeds, tracking query parameter stripping, `#shorts`/promotional feed filters, distraction-free Watch view, Incognito mode, and strict Content Security Policy.
- **Installable PWA:** Valid Web App Manifest, custom Service Worker (`public/sw.js`) with offline app shell caching, update banner, app shortcuts, and platform-specific install guide.

---

## Quick Start (Local Development)

```bash
npm install
npm run dev
```

Run tests and production build:

```bash
npm run typecheck
npm test
npm run build
```

---

## Deploying to GitHub Pages

1. Push this repository to GitHub on `main` (or `master`).
2. In your GitHub repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. The included workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) automatically runs `typecheck`, `test`, `vite build` with `VITE_BASE_PATH=/<repo-name>/`, and deploys `dist/` to GitHub Pages.

### Optional API Configuration

JTube works out of the box with **zero API keys** via Audius, Internet Archive, LRCLIB, iTunes Search, YouTube oEmbed, YouTube IFrame Player, and configurable Piped/Invidious instances.

For higher-quota YouTube search & trending feeds:
1. Create a free **YouTube Data API v3** key in Google Cloud Console (restricted by HTTP referrer to your GitHub Pages domain).
2. Open **Settings → Content Providers** inside JTube and paste your key. It is stored locally in your browser's IndexedDB and never committed to source control.

---

## Documentation

- [Compatibility Matrix & Known Limitations](docs/COMPATIBILITY.md)
- [Testing Procedures & QA Checklist](docs/TESTING.md)
- [Troubleshooting Guide](docs/TROUBLESHOOTING.md)
