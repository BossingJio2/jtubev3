import React, { useMemo, useState } from 'react';
import {
  Activity,
  AudioLines,
  Compass,
  FolderHeart,
  Home,
  Moon,
  Music,
  Search,
  Settings,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    navigate,
    playlists,
    setSleepModalOpen,
    settings,
    updateSettings,
  } = useApp();
  const [filter, setFilter] = useState('');

  const actions = useMemo(
    () => [
      { id: 'home', label: 'Go to JTube Video Home', icon: Home, run: () => navigate('home') },
      { id: 'music', label: 'Go to JTube Music Mode', icon: Music, run: () => navigate('music') },
      { id: 'modes', label: 'Open Smart Modes (Smart Mix, Flow, Focus, Party, Time Machine)', icon: Sparkles, run: () => navigate('modes') },
      { id: 'soundlab', label: 'Open Sound Lab (Equalizer & Audio DSP)', icon: Sliders, run: () => navigate('sound-lab') },
      { id: 'library', label: 'Open Your Library & Playlists', icon: FolderHeart, run: () => navigate('library') },
      { id: 'insights', label: 'View Listening Insights & Analytics', icon: Activity, run: () => navigate('insights') },
      { id: 'settings', label: 'Open Settings & Preferences', icon: Settings, run: () => navigate('settings') },
      { id: 'av', label: 'Toggle Audio / Video Playback Mode', icon: AudioLines, run: () => playerManager.toggleMode() },
      { id: 'sleep', label: 'Configure JTube Sleep Timer', icon: Moon, run: () => setSleepModalOpen(true) },
      {
        id: 'incognito',
        label: settings.incognitoMode ? 'Disable Incognito Listening Mode' : 'Enable Incognito Listening Mode',
        icon: Compass,
        run: () => updateSettings({ incognitoMode: !settings.incognitoMode }),
      },
      ...playlists.map((pl) => ({
        id: `pl-${pl.id}`,
        label: `Play Playlist: ${pl.name} (${pl.items.length} items)`,
        icon: Music,
        run: () => {
          if (pl.items.length > 0) playerManager.playItem(pl.items[0], { queue: pl.items, queueIndex: 0 });
          else navigate('library', { tab: 'playlists', id: pl.id });
        },
      })),
    ],
    [navigate, playlists, setSleepModalOpen, settings.incognitoMode, updateSettings]
  );

  if (!commandPaletteOpen) return null;

  const filtered = actions.filter((a) => a.label.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
      onClick={() => setCommandPaletteOpen(false)}
      role="dialog"
      aria-label="Command Palette"
    >
      <div
        className="w-full max-w-lg rounded-2xl jtube-surface border shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-white/10">
          <Search className="w-4 h-4 jtube-muted" />
          <input
            autoFocus
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setCommandPaletteOpen(false);
              if (e.key === 'Enter' && filtered[0]) {
                filtered[0].run();
                setCommandPaletteOpen(false);
              }
            }}
            placeholder="Type a command, page, or playlist..."
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <button type="button" onClick={() => setCommandPaletteOpen(false)} className="p-1 jtube-muted hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  act.run();
                  setCommandPaletteOpen(false);
                }}
                className="w-full text-left px-3 py-2.5 rounded-xl text-sm hover:bg-white/10 flex items-center gap-3 transition"
              >
                <Icon className="w-4 h-4 jtube-accent-text shrink-0" />
                <span className="truncate">{act.label}</span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="py-8 text-center text-xs jtube-muted">
              No matching commands. Press Enter in the search bar to search media.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
