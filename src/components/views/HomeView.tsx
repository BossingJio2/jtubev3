import React, { useEffect, useMemo, useState } from 'react';
import { Flame, History, Link2, Play, Radio, Sparkles, Tv } from 'lucide-react';
import { contentRegistry } from '../../services/providers';
import { extractYouTubeVideoId } from '../../services/privacyFilter';
import { playerManager } from '../../services/playerManager';
import { buildSmartMix } from '../../services/smartFeatures';
import { useApp } from '../../state/AppContext';
import type { MediaItem } from '../../types/media';
import { MediaCard } from '../media/MediaCard';

const VIDEO_CATEGORIES = ['All', 'Music', 'Technology', 'Science', 'Documentary', 'Education', 'Cinema', 'Gaming'];

export const HomeView: React.FC = () => {
  const { settings, history, liked, subscriptions, navigate, showToast } = useApp();
  const [category, setCategory] = useState('All');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [directInput, setDirectInput] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    contentRegistry
      .getVideoHome(category, settings)
      .then((res) => {
        if (active) {
          setItems(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category, settings]);

  const smartMix = useMemo(() => buildSmartMix(history, liked, items, undefined, 8), [history, liked, items]);

  const handleDirectPlay = (e: React.FormEvent) => {
    e.preventDefault();
    const ytId = extractYouTubeVideoId(directInput);
    if (ytId) {
      navigate('watch', { v: `youtube:${ytId}` });
      setDirectInput('');
      return;
    }
    if (directInput.trim()) {
      navigate('search', { q: directInput.trim() });
    } else {
      showToast('Enter a YouTube URL, Video ID, or search query.');
    }
  };

  return (
    <div className="space-y-8 pb-8">
      {/* Hero Banner & Quick Launcher */}
      <section className="rounded-3xl jtube-surface border p-5 sm:p-7 relative overflow-hidden">
        <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-rose-500/15 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/15 text-rose-300 text-xs font-semibold">
              <Tv className="w-3.5 h-3.5" /> JTube Video &amp; Unified Media
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Your Media. Your Rhythm. Your Experience.
            </h1>
            <p className="text-sm jtube-muted">
              Stream real videos and open music without visual clutter, switch seamlessly between Video and Audio modes, and keep listening across every page.
            </p>
          </div>

          <form onSubmit={handleDirectPlay} className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto lg:min-w-[380px]">
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl jtube-surface-2 border flex-1">
              <Link2 className="w-4 h-4 jtube-muted shrink-0" />
              <input
                type="text"
                value={directInput}
                onChange={(e) => setDirectInput(e.target.value)}
                placeholder="Paste YouTube URL / ID or topic..."
                className="bg-transparent text-sm w-full focus:outline-none"
                aria-label="Paste YouTube URL or search topic"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl jtube-accent-bg text-white text-sm font-semibold flex items-center justify-center gap-1.5 shrink-0"
            >
              <Play className="w-4 h-4" fill="currentColor" /> Launch
            </button>
          </form>
        </div>
      </section>

      {/* Quick Modes Strip */}
      {settings.widgets.showQuickModes && (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { title: 'JTube Music', sub: 'Songs, Artists & Lyrics', action: () => navigate('music'), color: 'from-rose-500/20 to-purple-500/20' },
            { title: 'Smart Mix', sub: 'Personalized Queue', action: () => navigate('modes', { tab: 'mix' }), color: 'from-cyan-500/20 to-blue-500/20' },
            { title: 'JTube Focus', sub: 'Pomodoro & Ambient', action: () => navigate('modes', { tab: 'focus' }), color: 'from-emerald-500/20 to-teal-500/20' },
            { title: 'Sound Lab', sub: '10-Band EQ & DSP', action: () => navigate('sound-lab'), color: 'from-amber-500/20 to-orange-500/20' },
          ].map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={card.action}
              className={`text-left p-4 rounded-2xl border border-white/10 bg-gradient-to-br ${card.color} hover:border-white/25 transition`}
            >
              <div className="font-bold text-sm">{card.title}</div>
              <div className="text-xs jtube-muted mt-0.5">{card.sub}</div>
            </button>
          ))}
        </section>
      )}

      {/* Continue Watching */}
      {settings.widgets.showContinueWatching && history.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <History className="w-5 h-5 jtube-accent-text" /> Continue Watching &amp; Listening
            </h2>
            <button type="button" onClick={() => navigate('library', { tab: 'history' })} className="text-xs jtube-accent-text hover:underline">
              View All
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {history.slice(0, 4).map((h) => (
              <MediaCard key={h.item.id} item={h.item} queueContext={history.map((x) => x.item)} />
            ))}
          </div>
        </section>
      )}

      {/* Following Channels Strip */}
      {settings.widgets.showSubscriptions && subscriptions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Radio className="w-5 h-5 jtube-accent-text" /> Following Channels &amp; Artists
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {subscriptions.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => navigate('channel', { id: sub.id, name: sub.name })}
                className="flex items-center gap-2.5 px-3.5 py-2 rounded-full jtube-surface border hover:border-white/25 shrink-0"
              >
                {sub.avatar ? (
                  <img src={sub.avatar} alt="" className="w-6 h-6 rounded-full object-cover" />
                ) : (
                  <div className="w-6 h-6 rounded-full jtube-accent-bg" />
                )}
                <span className="text-xs font-medium">{sub.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Smart Mix Widget */}
      {settings.widgets.showSmartMix && smartMix.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 jtube-accent-text" /> JTube Smart Mix
            </h2>
            <button
              type="button"
              onClick={() => {
                if (smartMix[0]) playerManager.playItem(smartMix[0], { queue: smartMix, queueIndex: 0 });
              }}
              className="text-xs px-3 py-1 rounded-full jtube-accent-bg text-white font-semibold"
            >
              Play Mix
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {smartMix.slice(0, 4).map((item) => (
              <MediaCard key={`mix-${item.id}`} item={item} queueContext={smartMix} />
            ))}
          </div>
        </section>
      )}

      {/* Category Filter + Main Feed */}
      {settings.widgets.showTrending && (
        <section className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Flame className="w-5 h-5 jtube-accent-text" /> Trending &amp; Featured Videos
            </h2>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {VIDEO_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition shrink-0 ${
                    category === cat ? 'jtube-accent-bg text-white' : 'jtube-surface-2 border jtube-muted hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="rounded-2xl jtube-surface border p-3 space-y-3 animate-pulse">
                  <div className="aspect-video bg-white/10 rounded-xl" />
                  <div className="h-4 bg-white/10 rounded w-3/4" />
                  <div className="h-3 bg-white/10 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl jtube-surface border p-8 text-center space-y-3">
              <p className="font-semibold">No video listings returned for this category right now.</p>
              <p className="text-xs jtube-muted max-w-lg mx-auto">
                Public YouTube proxy instances can experience temporary rate limits. You can paste any YouTube URL above, add your own YouTube Data API v3 key in Settings, or switch to JTube Music Mode.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {items.map((item) => (
                <MediaCard key={item.id} item={item} queueContext={items} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
