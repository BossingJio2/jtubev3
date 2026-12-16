import React, { useEffect, useRef, useState } from 'react';
import {
  Database,
  Download,
  Info,
  KeyRound,
  Palette,
  RotateCcw,
  Shield,
  Sliders,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { dbService } from '../../services/db';
import { detectPlatform, getInstallInstructions, isStandalonePwa } from '../../services/pwa';
import { useApp } from '../../state/AppContext';
import type { ThemeMode } from '../../types/media';

const ACCENT_SWATCHES = ['#f43f5e', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ec4899'];

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    resetSettings,
    refreshLibrary,
    installPrompt,
    triggerInstall,
    showToast,
    navigate,
  } = useApp();

  const [ytKeyDraft, setYtKeyDraft] = useState(settings.youtubeApiKey);
  const [keyStatus, setKeyStatus] = useState('');
  const [testingKey, setTestingKey] = useState(false);
  useEffect(() => { setYtKeyDraft(settings.youtubeApiKey); }, [settings.youtubeApiKey]);
  const [pipedDraft, setPipedDraft] = useState(settings.pipedInstances.join('\n'));
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const platform = detectPlatform();
  const installGuide = getInstallInstructions(platform);
  const installed = isStandalonePwa();

  const handleExportBackup = async () => {
    const json = await dbService.exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jtube-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported full JTube library & settings backup.');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const res = await dbService.importBackup(await file.text());
      const freshSettings = await dbService.getSettings();
      updateSettings(freshSettings);
      await refreshLibrary();
      showToast(`Restored ${res.playlistsImported} playlist(s) and ${res.likedImported} liked item(s).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import backup.');
    }
  };

  return (
    <div className="space-y-6 pb-10 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Settings &amp; Personalization</h1>
          <p className="text-xs jtube-muted mt-0.5">All preferences persist automatically in IndexedDB.</p>
        </div>
        <button
          type="button"
          onClick={resetSettings}
          className="px-4 py-2 rounded-full jtube-surface border text-xs font-semibold flex items-center gap-1.5 hover:bg-white/10"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset All to Defaults
        </button>
      </div>

      {/* 1. Appearance & Themes */}
      <section className="jtube-surface border rounded-2xl p-5 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Palette className="w-4 h-4 jtube-accent-text" /> Appearance, Themes &amp; Accessibility
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(
            [
              { id: 'dark', label: 'Dark' },
              { id: 'amoled', label: 'AMOLED Black' },
              { id: 'light', label: 'Light' },
              { id: 'system', label: 'System Adaptive' },
              { id: 'dynamic', label: 'Dynamic Artwork' },
            ] as Array<{ id: ThemeMode; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => updateSettings({ theme: t.id })}
              className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition ${
                settings.theme === t.id ? 'jtube-accent-bg text-white border-transparent' : 'jtube-surface-2 hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="flex items-center gap-2">
            <span className="text-xs jtube-muted">Accent Color:</span>
            {ACCENT_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => updateSettings({ accentColor: hex })}
                style={{ backgroundColor: hex }}
                className={`w-6 h-6 rounded-full border-2 ${settings.accentColor === hex ? 'border-white scale-110' : 'border-transparent'}`}
                aria-label={`Select accent color ${hex}`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="jtube-muted">Text Scale:</span>
            <input
              type="range"
              min={0.875}
              max={1.25}
              step={0.05}
              value={settings.fontScale}
              onChange={(e) => updateSettings({ fontScale: Number(e.target.value) })}
              className="accent-rose-500"
            />
            <span className="tabular-nums">{Math.round(settings.fontScale * 100)}%</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          {[
            { label: 'High Contrast Mode', key: 'highContrast' as const },
            { label: 'Reduced Motion', key: 'reducedMotion' as const },
            { label: 'Low-Performance Device Mode', key: 'lowPerformanceMode' as const },
          ].map((item) => (
            <label key={item.key} className="flex items-center justify-between p-3 rounded-xl jtube-surface-2 border text-xs cursor-pointer">
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={(e) => updateSettings({ [item.key]: e.target.checked })}
                className="accent-rose-500"
              />
            </label>
          ))}
        </div>
      </section>

      {/* 2. Playback, Background & Data Saver */}
      <section className="jtube-surface border rounded-2xl p-5 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Sliders className="w-4 h-4 jtube-accent-text" /> Playback, Background &amp; Data Usage
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-between p-3 rounded-xl jtube-surface-2 border text-xs">
            <span>Default Playback Mode</span>
            <select
              value={settings.defaultMode}
              onChange={(e) => updateSettings({ defaultMode: e.target.value as 'video' | 'audio' })}
              className="bg-slate-900 px-2.5 py-1 rounded border border-white/10"
            >
              <option value="video">Video</option>
              <option value="audio">Audio</option>
            </select>
          </label>
          <label className="flex items-center justify-between p-3 rounded-xl jtube-surface-2 border text-xs">
            <span>Default Video Quality</span>
            <select
              value={settings.defaultQuality}
              onChange={(e) => updateSettings({ defaultQuality: e.target.value as typeof settings.defaultQuality })}
              className="bg-slate-900 px-2.5 py-1 rounded border border-white/10"
            >
              <option value="auto">Auto</option>
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="360p">360p (Data Saver)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { label: 'Continuous Autoplay Queue', key: 'autoplay' as const },
            { label: 'Restore Last Session on Reopen', key: 'restoreLastSession' as const },
            { label: 'Prefer Direct Audio Streams (Enables DSP & Bandwidth Savings)', key: 'preferDirectAudioStreams' as const },
            { label: 'Data-Saving Mode', key: 'dataSaverMode' as const },
            { label: 'Karaoke Word-Progress Highlight in Lyrics', key: 'karaokeHighlight' as const },
            { label: 'Show PWA Update Notifications', key: 'showUpdateNotifications' as const },
          ].map((opt) => (
            <label key={opt.key} className="flex items-center justify-between p-3 rounded-xl jtube-surface-2 border text-xs cursor-pointer gap-3">
              <span>{opt.label}</span>
              <input
                type="checkbox"
                checked={settings[opt.key]}
                onChange={(e) => updateSettings({ [opt.key]: e.target.checked })}
                className="accent-rose-500 shrink-0"
              />
            </label>
          ))}
        </div>
      </section>

      {/* 3. Privacy & Distraction Management */}
      <section className="jtube-surface border rounded-2xl p-5 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Shield className="w-4 h-4 jtube-accent-text" /> Privacy, Ad &amp; Distraction Filtering
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { label: 'Incognito Listening (Pause Local History)', key: 'incognitoMode' as const },
            { label: 'Privacy-Enhanced YouTube No-Cookie Embeds & Ad Filter', key: 'adAndDistractionFilter' as const },
            { label: 'Filter Promotional & Sponsored Feed Clutter', key: 'blockPromotionalBanners' as const },
            { label: 'Strip Tracking Parameters (utm_, fbclid, si) from Links', key: 'stripTrackingParams' as const },
            { label: 'Hide Short-Form Clutter (#shorts) from Feeds', key: 'hideRecommendedShortsAndClutter' as const },
            { label: 'Distraction-Free Watch Mode', key: 'distractionFreeWatch' as const },
          ].map((opt) => (
            <label key={opt.key} className="flex items-center justify-between p-3 rounded-xl jtube-surface-2 border text-xs cursor-pointer gap-3">
              <span>{opt.label}</span>
              <input
                type="checkbox"
                checked={settings[opt.key]}
                onChange={(e) => updateSettings({ [opt.key]: e.target.checked })}
                className="accent-rose-500 shrink-0"
              />
            </label>
          ))}
        </div>
      </section>

      {/* 4. Content Providers & Optional YouTube Data API v3 Key */}
      <section className="jtube-surface border rounded-2xl p-5 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <KeyRound className="w-4 h-4 jtube-accent-text" /> YouTube Source &amp; API Key
        </h2>
        <p className="text-xs jtube-muted">
          YouTube is the only media source. Direct links can play without an API key; search and discovery depend on available YouTube endpoints. Lyrics.ovh provides optional plain lyrics; import an LRC file for synchronized lyrics.
          Optionally provide your own Google Cloud YouTube Data API v3 key (stored only in your browser’s IndexedDB) for official YouTube search &amp; trending within your API quota.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="password"
            value={ytKeyDraft}
            onChange={(e) => setYtKeyDraft(e.target.value)}
            placeholder="Optional YouTube Data API v3 Key..."
            className="flex-1 px-3 py-2 rounded-xl jtube-surface-2 border text-xs"
            aria-label="YouTube API Key"
          />
          <button
            type="button"
            onClick={() => {
              updateSettings({ youtubeApiKey: ytKeyDraft.trim() });
              showToast('YouTube API key saved locally.');
            }}
            className="px-4 py-2 rounded-xl jtube-accent-bg text-white text-xs font-semibold"
          >
            Save Key
          </button>
          <button type="button" disabled={testingKey || !ytKeyDraft.trim()} className="px-4 py-2 rounded-xl jtube-surface-2 border text-xs font-semibold" onClick={async () => {
            setTestingKey(true); setKeyStatus('Testing…');
            const controller = new AbortController();
            const timer = window.setTimeout(() => controller.abort(), 8000);
            try {
              const params = new URLSearchParams({ part: 'id', id: 'jNQXAC9IVRw', key: ytKeyDraft.trim() });
              const res = await fetch('https://www.googleapis.com/youtube/v3/videos?' + params, { signal: controller.signal });
              setKeyStatus(res.ok ? 'YouTube API connection successful. Click Save Key to store it.' : 'YouTube API rejected the request (' + res.status + '). Check API enablement, quota and website restrictions.');
            } catch { setKeyStatus('Unable to reach the YouTube API. Check your network and try again.'); }
            finally { window.clearTimeout(timer); setTestingKey(false); }
          }}>{testingKey ? 'Testing…' : 'Test Key'}</button>
        </div>
        {keyStatus && <p role="status" className="text-xs jtube-muted">{keyStatus}</p>}
        <p className="text-xs jtube-muted">Use a website-restricted key for YouTube Data API v3. Stored in this browser only; never included in public builds.</p>

        <div className="space-y-1.5">
          <label className="text-xs jtube-muted block">Piped Public API Endpoints (one URL per line, automatic failover):</label>
          <textarea
            rows={3}
            value={pipedDraft}
            onChange={(e) => setPipedDraft(e.target.value)}
            className="w-full px-3 py-2 rounded-xl jtube-surface-2 border text-xs font-mono"
          />
          <button
            type="button"
            onClick={() => {
              const list = pipedDraft.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
              updateSettings({ pipedInstances: list });
              showToast('Updated Piped instance list.');
            }}
            className="px-3.5 py-1.5 rounded-xl jtube-surface-2 border text-xs font-medium hover:bg-white/10"
          >
            Update Providers
          </button>
        </div>
      </section>

      {/* 5. Homepage Widgets */}
      <section className="jtube-surface border rounded-2xl p-5 space-y-3">
        <h2 className="font-bold text-base">Customizable Homepage Widgets</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label: 'Quick Modes Strip', key: 'showQuickModes' as const },
            { label: 'Continue Watching', key: 'showContinueWatching' as const },
            { label: 'Smart Mix Row', key: 'showSmartMix' as const },
            { label: 'Following Channels', key: 'showSubscriptions' as const },
            { label: 'Trending Videos Feed', key: 'showTrending' as const },
          ].map((w) => (
            <label key={w.key} className="flex items-center justify-between p-3 rounded-xl jtube-surface-2 border text-xs cursor-pointer">
              <span>{w.label}</span>
              <input
                type="checkbox"
                checked={settings.widgets[w.key]}
                onChange={(e) => updateSettings({ widgets: { ...settings.widgets, [w.key]: e.target.checked } })}
                className="accent-rose-500"
              />
            </label>
          ))}
        </div>
      </section>

      {/* 6. Storage, Backup & Restore */}
      <section className="jtube-surface border rounded-2xl p-5 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Database className="w-4 h-4 jtube-accent-text" /> Storage, Backup &amp; Restore
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="px-4 py-2 rounded-xl jtube-accent-bg text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Export Full Backup (JSON)
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportBackup(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="px-4 py-2 rounded-xl jtube-surface-2 border text-xs font-semibold flex items-center gap-1.5 hover:bg-white/10"
          >
            <Upload className="w-4 h-4" /> Restore Backup
          </button>
          <button
            type="button"
            onClick={async () => {
              await dbService.clearAllData();
              await refreshLibrary();
              showToast('Cleared all local JTube IndexedDB data.');
            }}
            className="px-4 py-2 rounded-xl border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-500/10"
          >
            <Trash2 className="w-4 h-4" /> Wipe Local Data
          </button>
        </div>
      </section>

      {/* 7. PWA Installation & Platform Compatibility */}
      <section className="jtube-surface border rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Smartphone className="w-4 h-4 jtube-accent-text" /> Progressive Web App &amp; Compatibility
          </h2>
          {installed ? (
            <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
              Installed (Standalone Mode)
            </span>
          ) : installPrompt ? (
            <button
              type="button"
              onClick={triggerInstall}
              className="px-4 py-2 rounded-full jtube-accent-bg text-white text-xs font-bold"
            >
              Install JTube App
            </button>
          ) : null}
        </div>

        <div className="p-4 rounded-xl jtube-surface-2 border space-y-2 text-xs">
          <div className="font-semibold">{installGuide.title}</div>
          <ol className="list-decimal list-inside space-y-1 jtube-muted">
            {installGuide.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>

        <div className="p-4 rounded-xl jtube-surface-2 border space-y-2 text-xs">
          <div className="font-semibold flex items-center gap-1.5">
            <Info className="w-4 h-4 text-sky-400" /> Honest Platform &amp; Source Compatibility Summary
          </div>
          <ul className="space-y-1 jtube-muted">
            <li><strong>Supported:</strong> YouTube playback, Lyrics.ovh lyrics and imported LRC/TXT, IndexedDB library/playlists and offline app shell.</li>
            <li><strong>Partially Supported (Browser/Provider Limits):</strong> YouTube IFrame playback (official embed; cross-origin sandbox restricts Web Audio EQ &amp; independent audio-only bandwidth savings; mobile background YouTube IFrame playback depends on OS browser policies; Picture-in-Picture &amp; background audio work best with direct audio streams).</li>
            <li><strong>Keyboard Shortcuts:</strong> Space (Play/Pause), N (Next), P (Prev), M (Mute), A (Audio/Video), T (Theater), Ctrl+K (Command Palette), Arrow Left/Right (Seek 5s).</li>
          </ul>
          <button type="button" onClick={() => navigate('sound-lab')} className="text-xs jtube-accent-text hover:underline pt-1">
            Open Sound Lab DSP →
          </button>
        </div>
      </section>
    </div>
  );
};
