import React, { useEffect, useState } from 'react';
import { Disc3, Headphones, Heart, Play, Radio, Sparkles } from 'lucide-react';
import { contentRegistry } from '../../services/providers';
import { playerManager } from '../../services/playerManager';
import { MOOD_DEFINITIONS } from '../../services/smartFeatures';
import { useApp } from '../../state/AppContext';
import type { MediaItem } from '../../types/media';
import { MediaCard } from '../media/MediaCard';

const GENRES = ['All', 'Electronic', 'Hip-Hop/Rap', 'Pop', 'Rock', 'Lo-Fi', 'Jazz', 'Classical', 'Ambient', 'R&B/Soul'];
const ACTIVITIES = [
  { label: 'Deep Work', query: 'ambient instrumental focus' },
  { label: 'Workout', query: 'high energy electronic workout' },
  { label: 'Late Night Drive', query: 'synthwave chill night' },
  { label: 'Morning Coffee', query: 'acoustic jazz chill' },
];

export const MusicHomeView: React.FC = () => {
  const { settings, liked, history, showToast } = useApp();
  const [genre, setGenre] = useState('All');
  const [tracks, setTracks] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    contentRegistry
      .getMusicHome(genre, settings)
      .then((res) => {
        if (active) {
          setTracks(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [genre, settings]);

  const startRadio = async (label: string, query: string) => {
    showToast(`Starting ${label} Radio...`);
    const res = await contentRegistry.search(query, 'music', settings, 'youtube');
    const pool = res.items.length ? res.items : tracks;
    if (pool.length > 0) {
      playerManager.playItem(pool[0], { queue: pool, queueIndex: 0, preferredMode: 'audio' });
    }
  };

  return (
    <div className="space-y-8 pb-8">
      {/* Music Header */}
      <section className="rounded-3xl jtube-surface border p-6 sm:p-8 bg-gradient-to-br from-rose-500/10 via-transparent to-violet-500/10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/20 text-violet-300 text-xs font-semibold">
              <Headphones className="w-3.5 h-3.5" /> JTube Music • True Audio Streams &amp; Web Audio DSP
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">Discover Music &amp; Live Audio</h1>
            <p className="text-sm jtube-muted">
              Stream full-length open tracks with 10-band EQ, real-time spectrum analysis, synchronized lyrics, and automatic radio stations.
            </p>
          </div>
          {tracks.length > 0 && (
            <button
              type="button"
              onClick={() => playerManager.playItem(tracks[0], { queue: tracks, queueIndex: 0, preferredMode: 'audio' })}
              className="px-5 py-3 rounded-full jtube-accent-bg text-white text-sm font-bold flex items-center gap-2 shadow-lg shrink-0"
            >
              <Play className="w-4 h-4" fill="currentColor" /> Play Trending Mix
            </button>
          )}
        </div>
      </section>

      {/* Mood & Activity Radio Stations */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Radio className="w-5 h-5 jtube-accent-text" /> Mood &amp; Activity Radio Stations
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {MOOD_DEFINITIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => startRadio(m.label, m.keywords.slice(0, 2).join(' '))}
              className={`p-3.5 rounded-2xl bg-gradient-to-br ${m.gradient} text-white text-left shadow hover:scale-[1.02] transition`}
            >
              <div className="font-bold text-sm">{m.label}</div>
              <div className="text-[11px] text-white/80 mt-0.5 line-clamp-2">{m.description}</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {ACTIVITIES.map((act) => (
            <button
              key={act.label}
              type="button"
              onClick={() => startRadio(act.label, act.query)}
              className="px-3.5 py-1.5 rounded-full jtube-surface-2 border text-xs font-medium hover:border-rose-500/40 flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 jtube-accent-text" /> {act.label}
            </button>
          ))}
        </div>
      </section>

      {/* Recently Played & Liked Quick Access */}
      {(liked.length > 0 || history.some((h) => h.item.kind === 'music')) && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-500" /> Your Music Rotation
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {[...liked, ...history.map((h) => h.item)]
              .filter((v, idx, arr) => v.kind === 'music' && arr.findIndex((x) => x.id === v.id) === idx)
              .slice(0, 5)
              .map((item) => (
                <MediaCard key={`rot-${item.id}`} item={item} compact />
              ))}
          </div>
        </section>
      )}

      {/* Genre Discovery Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Disc3 className="w-5 h-5 jtube-accent-text" /> Trending Songs &amp; Genres
          </h2>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {GENRES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenre(g)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition shrink-0 ${
                  genre === g ? 'jtube-accent-bg text-white' : 'jtube-surface-2 border jtube-muted hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="rounded-2xl jtube-surface border p-3 space-y-2 animate-pulse">
                <div className="aspect-square bg-white/10 rounded-xl" />
                <div className="h-4 bg-white/10 rounded w-3/4" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {tracks.map((item) => (
              <MediaCard key={item.id} item={item} queueContext={tracks} compact />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
