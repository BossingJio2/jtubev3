import React, { useEffect, useRef, useState } from 'react';
import {
  Command,
  Download,
  EyeOff,
  Mic,
  Music,
  Search,
  Tv,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { contentRegistry } from '../../services/providers';
import { extractYouTubeVideoId } from '../../services/privacyFilter';
import { useApp } from '../../state/AppContext';

export const TopBar: React.FC = () => {
  const {
    route,
    navigate,
    player,
    settings,
    updateSettings,
    setCommandPaletteOpen,
    installPrompt,
    triggerInstall,
    importLocalFiles,
    showToast,
  } = useApp();

  const [query, setQuery] = useState(route.params.get('q') || '');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const qParam = route.params.get('q');
    if (route.name === 'search' && qParam !== null) {
      setQuery(qParam);
    }
  }, [route]);

  useEffect(() => {
    if (!focused || query.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      contentRegistry.getAutocomplete(query).then(setSuggestions);
    }, 260);
    return () => clearTimeout(timer);
  }, [query, focused]);

  const submitSearch = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setFocused(false);
    setSuggestions([]);

    const ytId = extractYouTubeVideoId(trimmed);
    if (ytId) {
      navigate('watch', { v: `youtube:${ytId}` });
      return;
    }
    navigate('search', { q: trimmed });
  };

  const startVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognition; webkitSpeechRecognition?: new () => SpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition }).webkitSpeechRecognition;

    if (!SpeechRec) {
      showToast('Voice search is not supported in this browser.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    setListeningVoice(true);
    rec.onresult = (event: SpeechRecognitionEvent) => {
      const spoken = event.results[0]?.[0]?.transcript || '';
      setListeningVoice(false);
      if (spoken) {
        setQuery(spoken);
        submitSearch(spoken);
      }
    };
    rec.onerror = () => setListeningVoice(false);
    rec.onend = () => setListeningVoice(false);
    rec.start();
  };

  return (
    <header className="sticky top-0 z-30 h-16 jtube-glass border-b px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
      {/* Mobile Brand */}
      <button
        type="button"
        onClick={() => navigate('home')}
        className="flex md:hidden items-center gap-2 shrink-0"
        aria-label="JTube Home"
      >
        <img src="./icons/jtube-logo.svg" alt="JTube" className="w-8 h-8 rounded-lg" />
      </button>

      {/* Video / Music Mode Pill */}
      <div className="hidden sm:flex items-center p-1 rounded-full jtube-surface-2 border shrink-0">
        <button
          type="button"
          onClick={() => navigate('home')}
          className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
            route.name === 'home' || route.name === 'watch' ? 'jtube-accent-bg text-white' : 'jtube-muted hover:text-white'
          }`}
        >
          <Tv className="w-3.5 h-3.5" /> Video
        </button>
        <button
          type="button"
          onClick={() => navigate('music')}
          className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
            route.name === 'music' ? 'jtube-accent-bg text-white' : 'jtube-muted hover:text-white'
          }`}
        >
          <Music className="w-3.5 h-3.5" /> Music
        </button>
      </div>

      {/* Search + Autocomplete */}
      <div className="relative flex-1 max-w-xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitSearch(query);
          }}
          className="flex items-center jtube-surface-2 border rounded-full px-3.5 py-1.5 focus-within:ring-2 focus-within:ring-rose-500/50"
        >
          <Search className="w-4 h-4 jtube-muted shrink-0" />
          <input
            type="search"
            value={query}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 180)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search videos, songs, artists, or paste YouTube URL..."
            className="w-full bg-transparent px-2.5 text-sm focus:outline-none"
            aria-label="Search JTube"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 jtube-muted hover:text-white"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={startVoiceSearch}
            aria-label="Voice search"
            title="Voice Search"
            className={`p-1.5 rounded-full transition ${
              listeningVoice ? 'text-rose-500 animate-pulse' : 'jtube-muted hover:text-white'
            }`}
          >
            <Mic className="w-4 h-4" />
          </button>
        </form>

        {focused && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 mt-1.5 rounded-2xl jtube-surface border shadow-2xl overflow-hidden z-50">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onMouseDown={() => {
                  setQuery(s);
                  submitSearch(s);
                }}
                className="w-full text-left px-4 py-2.5 text-sm hover:bg-white/10 flex items-center gap-2.5"
              >
                <Search className="w-3.5 h-3.5 jtube-muted shrink-0" />
                <span className="truncate">{s}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right Status & Quick Tools */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {!player.isOnline && (
          <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs font-medium flex items-center gap-1">
            <WifiOff className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Offline</span>
          </span>
        )}

        <button
          type="button"
          onClick={() => updateSettings({ incognitoMode: !settings.incognitoMode })}
          title={settings.incognitoMode ? 'Incognito Listening Active (History Paused)' : 'Enable Incognito Mode'}
          aria-label="Toggle Incognito Mode"
          className={`p-2 rounded-full border transition ${
            settings.incognitoMode
              ? 'bg-violet-500/20 border-violet-500/40 text-violet-300'
              : 'jtube-surface-2 jtube-muted hover:text-white'
          }`}
        >
          <EyeOff className="w-4 h-4" />
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              importLocalFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Play Local Audio / Video Files"
          aria-label="Open local media files"
          className="p-2 rounded-full jtube-surface-2 border jtube-muted hover:text-white hidden sm:inline-flex"
        >
          <Upload className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title="Command Palette (Ctrl+K)"
          aria-label="Open Command Palette"
          className="px-2.5 py-1.5 rounded-full jtube-surface-2 border text-xs jtube-muted hover:text-white hidden lg:flex items-center gap-1.5"
        >
          <Command className="w-3.5 h-3.5" />
          <span>Ctrl+K</span>
        </button>

        {installPrompt && (
          <button
            type="button"
            onClick={triggerInstall}
            className="px-3 py-1.5 rounded-full jtube-accent-bg text-white text-xs font-semibold flex items-center gap-1.5 shadow hover:opacity-95"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Install App</span>
          </button>
        )}
      </div>
    </header>
  );
};

interface SpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
}
interface SpeechRecognitionEvent extends Event {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
