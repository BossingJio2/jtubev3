# JTube Compatibility Matrix & Known Limitations

JTube prioritizes transparency about what browser security models, static hosting (GitHub Pages), and third-party media providers allow.

## Feature Compatibility Matrix

| Capability | Audius / Internet Archive / Local Files | YouTube IFrame (Default) | YouTube via Healthy Piped Audio Stream |
| --- | --- | --- | --- |
| Real Media Playback | Fully Supported | Fully Supported (embeddable videos) | Fully Supported |
| Persistent Playback Across JTube Pages | Fully Supported | Fully Supported (root-docked IFrame) | Fully Supported |
| True Audio-Only Bandwidth Reduction | Fully Supported (`<audio>`) | Unsupported (YouTube embeds require video iframe) | Fully Supported (`<audio>`) |
| Web Audio 10-Band EQ & Spectrum Analyzer | Fully Supported | Unsupported (cross-origin iframe sandbox) | Partially Supported (depends on CORS headers of stream node) |
| Background Playback (App Switched / Minimized) | Fully Supported (Desktop & Android; iOS Safari allows `<audio>` background) | Partially Supported (Desktop OK; mobile browsers often pause hidden iframes unless PiP/OS permits) | Fully Supported (`<audio>`) |
| Media Session Lock-Screen / Headset Controls | Fully Supported | Partially Supported (OS-dependent when iframe holds focus) | Fully Supported |
| Picture-in-Picture (PiP) | Fully Supported (`<video>`) + JTube Floating Player | JTube Floating Mini-Player + native player controls | JTube Floating Mini-Player |
| Offline Playback | Fully Supported for Local Files; Metadata/Playlists cached offline | Unsupported (third-party streams are never cached by SW) | Unsupported (third-party streams are never cached by SW) |
| Synced Lyrics (LRCLIB) & Artist Bios | Fully Supported | Fully Supported | Fully Supported |
| Installable PWA (Win / macOS / Linux / Android / ChromeOS) | Fully Supported | Fully Supported | Fully Supported |
| Installable PWA (iOS / iPadOS) | Fully Supported via Safari "Add to Home Screen" | Fully Supported via Safari | Fully Supported via Safari |

## Architectural Notes on Limitations

1. **YouTube Embed Restrictions:** Video owners can disable third-party embedding (`Error 101 / 150`). JTube detects this automatically, displays a clear error message, and can auto-advance to the next item in the queue.
2. **YouTube Ads & Cross-Origin Sandboxing:** JTube uses `youtube-nocookie.com`, `modestbranding`, and `iv_load_policy=3`, and filters promotional clutter from JTube feeds. However, ads served inside YouTube's own official iframe cannot be stripped without violating provider terms or breaking playback.
3. **Public Proxy Rate Limits:** Public Piped and Invidious community instances may occasionally throttle requests. JTube automatically fails over across your configured instance list, supports direct YouTube URL/ID pasting via official oEmbed + IFrame API, and lets you supply your own YouTube Data API v3 key in Settings.
