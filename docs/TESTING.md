# JTube Testing Procedures & QA Checklist

## Automated Unit & Integration Tests

Run the automated Vitest suite:

```bash
npm run typecheck
npm test
npm run build
```

Automated coverage includes:
- `src/__tests__/privacyFilter.test.ts`: URL sanitization, tracking parameter stripping, XSS URL blocking, YouTube ID extraction, chapter timestamp parsing, feed filtering.
- `src/__tests__/lyrics.test.ts`: `.lrc` timestamp parsing, multi-timestamp sorting, active lyric line & karaoke interpolation.
- `src/__tests__/smartFeatures.test.ts`: Smart Mix weighting, duplicate detection, M3U8 export/import round-trip, Listening Insights computation, natural-language query parsing.
- `src/__tests__/audioEngine.test.ts`: dB-to-linear gain math and all 14 built-in EQ presets.
- `src/__tests__/playerManager.test.ts`: Queue add/reorder/clear, shuffle/repeat state, Audio/Video mode toggle, volume/playback speed persistence.
- `src/__tests__/appRender.test.tsx`: Full `<App />` render, search input, and Home view mounting.

## Manual E2E Verification Checklist

1. **Real Search:** Search for a song on Music Mode and a video on Video Mode; verify results load from YouTube only.
2. **Direct YouTube Link:** Paste a `youtube.com/watch?v=...` or `youtu.be/...` link into the Search bar or Home launcher and confirm playback starts.
3. **Persistent Navigation:** Start playback, then navigate across Home → Music → Library → Sound Lab → Insights → Settings; confirm playback never resets.
4. **Audio/Video Switch:** Toggle Audio ↔ Video in the Mini-Player or Watch toolbar; verify timestamp and queue stay intact.
5. **Web Audio DSP:** Play a supported direct YouTube audio stream, open Sound Lab, toggle presets (e.g., `Bass Boost`, `Vocal Clarity`), and verify live spectrum/waveform animation and audible EQ changes.
6. **Playlists & IndexedDB:** Create a playlist, drag-and-drop to reorder items, export M3U8, reload the browser tab, and confirm data persists.
7. **Session Recovery:** Pause playback, close and reopen JTube, and click **Restore Session** on the banner.
8. **Offline App Shell:** In DevTools → Network → Offline (after a production build preview), reload JTube and verify the cached app shell loads and saved library metadata remains accessible; streaming requires internet.
9. **Lyrics:** Search for a music video with a known artist and title, check Lyrics.ovh attribution, test the Genius link if unavailable, and import a test LRC file to verify timestamp highlighting.
10. **API Key:** In Settings, enter a website-restricted YouTube API key, click Test Key, then Save Key; reload and verify the stored key works.
11. **PWA Install:** Verify Web App Manifest and Service Worker status in Chrome DevTools → Application, and test installing to Desktop/Android/iOS.
