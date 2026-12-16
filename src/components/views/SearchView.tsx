import React, { useEffect, useState } from 'react';
import { Filter, Search } from 'lucide-react';
import { contentRegistry } from '../../services/providers';
import { useApp } from '../../state/AppContext';
import type { MediaItem, MediaKind } from '../../types/media';
import { MediaCard } from '../media/MediaCard';

export const SearchView: React.FC = () => {
  const { route, settings } = useApp();
  const q = route.params.get('q') || '';
  const [kind, setKind] = useState<MediaKind | 'all'>('all');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [providersUsed, setProvidersUsed] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!q.trim()) return;
    let active = true;
    setLoading(true);
    contentRegistry
      .search(q, kind, settings)
      .then((res) => {
        if (active) {
          setItems(res.items);
          setProvidersUsed(res.providersQueried);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [q, kind, settings]);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 jtube-surface border rounded-2xl p-4">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Search className="w-5 h-5 jtube-accent-text" />
            Results for “{q || '...'}”
          </h1>
          <p className="text-xs jtube-muted mt-0.5">
            Supports natural-language modifiers like “lofi under 5m” or “jazz 1990s”.
            {providersUsed.length > 0 && ` Sources: ${providersUsed.join(', ')}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="w-4 h-4 jtube-muted" />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as MediaKind | 'all')}
            className="px-3 py-1.5 rounded-xl jtube-surface-2 border text-xs bg-transparent"
            aria-label="Filter by media type"
          >
            <option value="all" className="bg-slate-900">All Types</option>
            <option value="video" className="bg-slate-900">Videos</option>
            <option value="music" className="bg-slate-900">Music</option>
          </select>

          <span className="text-xs jtube-muted">YouTube only</span>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(8)].map((_, idx) => (
            <div key={idx} className="rounded-2xl jtube-surface border p-3 space-y-2 animate-pulse">
              <div className="aspect-video bg-white/10 rounded-xl" />
              <div className="h-4 bg-white/10 rounded w-3/4" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl jtube-surface border p-10 text-center space-y-2">
          <p className="font-semibold">No results matched your query.</p>
          <p className="text-xs jtube-muted">Try another keyword or paste a direct YouTube link.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {items.map((item) => (
            <MediaCard key={item.id} item={item} queueContext={items} />
          ))}
        </div>
      )}
    </div>
  );
};
