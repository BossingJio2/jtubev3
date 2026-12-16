import React, { useEffect, useState } from 'react';
import { Filter, Search } from 'lucide-react';
import { contentRegistry } from '../../services/providers';
import { useApp } from '../../state/AppContext';
import type { MediaItem, MediaKind } from '../../types/media';
import { MediaCard, TrackRow } from '../media/MediaCard';
import { CatalogResults } from './CatalogResults';
import { extractPlaylistId } from '../../services/youtubeCatalog';

export const SearchView: React.FC = () => {
  const { route, settings } = useApp();
  const q = route.params.get('q') || '';
  const [kind, setKind] = useState<MediaKind | 'all' | 'playlists' | 'artists'>(extractPlaylistId(q) ? 'playlists' : route.params.get('kind') === 'video' ? 'video' : 'music');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [providersUsed, setProvidersUsed] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => { setKind(route.params.get('kind') === 'video' ? 'video' : 'music'); }, [q, route.params.get('kind')]);
  useEffect(() => {
    if (!q.trim() || kind === 'playlists' || kind === 'artists') { setItems([]); setLoading(false); return; }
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3">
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
          {(['all','music','video','playlists','artists','podcast'] as const).map(k=><button key={k} type="button" aria-pressed={kind===k} onClick={()=>setKind(k)} className="jtube-chip">{({all:'All',music:'Songs',video:'Videos',playlists:'Playlists',artists:'Artists',podcast:'Podcasts'})[k]}</button>)}

          <span className="text-xs jtube-muted">YouTube / Music</span>
        </div>
      </div>

      {kind === 'playlists' || kind === 'artists' ? <CatalogResults key={kind + q} query={q} kind={kind}/> : loading ? (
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
          <p className="text-xs jtube-muted">Try another keyword, configure a YouTube API key in Settings, or paste a YouTube / YouTube Music link.</p>
        </div>
      ) : (
        <div className={kind === 'video' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5' : 'max-w-4xl space-y-1'}>
          {items.map(item => kind === 'video' ? <MediaCard key={item.id} item={item} queueContext={items}/> : <TrackRow key={item.id} item={item} queueContext={items}/>)}
        </div>
      )}
    </div>
  );
};
