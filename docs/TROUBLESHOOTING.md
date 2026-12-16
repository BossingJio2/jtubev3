# JTube Troubleshooting Guide

## 1. YouTube Trending or Search Shows Few Results
- **Cause:** Public Piped/Invidious proxy nodes can occasionally be rate-limited or offline.
- **Fix:**
  1. Paste a direct YouTube URL or Video ID into the search bar or Home launcher (uses official oEmbed + IFrame API directly).
  2. Add your own free **YouTube Data API v3** key in **Settings → YouTube Source & API Key**.
  3. Update the Piped instance list in **Settings → YouTube Source & API Key**.

## 2. Sound Lab EQ / Spectrum Analyzer Shows "Waiting for direct audio stream"
- **Cause:** The currently playing item is running inside a YouTube IFrame embed, which browsers isolate in a cross-origin sandbox that cannot be tapped by `AudioContext.createMediaElementSource()`.
- **Fix:** Use a supported direct YouTube audio stream when available; the official iframe cannot provide Web Audio EQ or spectrum data.

## 3. Autoplay Blocked on Session Restore
- **Cause:** Desktop and mobile browsers block unmuted `play()` calls until the user interacts with the page.
- **Fix:** Click the **Play** button on the mini-player after clicking **Restore Session**.

## 4. Background Playback Pauses on Mobile When Screen Locks
- **Cause:** Mobile OS battery savers and Safari/Chrome iframe policies can suspend hidden video iframes.
- **Fix:** Use **Audio Mode** with direct audio streams when available for improved lock-screen playback and Media Session controls. On Android, set browser battery usage to *Unrestricted* if needed.

## 5. Lyrics Not Found
- Lyrics.ovh matches artist and song title and does not provide timestamps. Use the Genius search link or import your own LRC/TXT file for the selected track. Playback is unaffected when lyrics are unavailable.

## 6. GitHub Pages Shows 404 or Blank Page After Deploying
- **Cause:** Vite `base` path mismatch or Pages source not set to GitHub Actions.
- **Fix:**
  1. Confirm **Settings → Pages → Source** is set to **GitHub Actions**.
  2. Verify `.github/workflows/deploy.yml` sets `VITE_BASE_PATH: /${{ github.event.repository.name }}/` (or `./` for custom domains).
  3. JTube uses hash routing (`#/home`, `#/watch`, etc.) and includes `public/404.html` so deep links resolve safely.
