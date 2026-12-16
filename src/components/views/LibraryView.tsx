import React, { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Copy,
  Download,
  FolderPlus,
  GripVertical,
  Heart,
  History,
  ImagePlus,
  ListMusic,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { playerManager } from '../../services/playerManager';
import {
  buildSmartMix,
  detectPlaylistDuplicates,
  exportPlaylistToM3U,
  importPlaylistFromText,
} from '../../services/smartFeatures';
import { useApp } from '../../state/AppContext';
import type { MediaItem, Playlist } from '../../types/media';
import { formatDuration } from '../../utils/format';
import { MediaCard } from '../media/MediaCard';

type LibraryTab = 'playlists' | 'liked' | 'watch-later' | 'history' | 'local';

export const LibraryView: React.FC = () => {
  const {
    route,
    playlists,
    folders,
    history,
    liked,
    watchLater,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
    createFolder,
    deleteFolder,
    clearHistory,
    importLocalFiles,
    showToast,
  } = useApp();

  const initialTab = (route.params.get('tab') as LibraryTab) || 'playlists';
  const [tab, setTab] = useState<LibraryTab>(initialTab);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(route.params.get('id'));
  const [newPlName, setNewPlName] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [filterQuery, setFilterQuery] = useState('');
  const [sortBy, setSortBy] = useState<'custom' | 'title' | 'artist' | 'duration'>('custom');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [localItems, setLocalItems] = useState<MediaItem[]>([]);

  const importFileRef = useRef<HTMLInputElement | null>(null);
  const localMediaRef = useRef<HTMLInputElement | null>(null);
  const artworkRef = useRef<HTMLInputElement | null>(null);

  const selectedPlaylist = useMemo(
    () => playlists.find((p) => p.id === selectedPlaylistId) || playlists[0] || null,
    [playlists, selectedPlaylistId]
  );

  const filteredPlaylistItems = useMemo(() => {
    if (!selectedPlaylist) return [];
    let list = [...selectedPlaylist.items];
    if (filterQuery.trim()) {
      const q = filterQuery.toLowerCase();
      list = list.filter(
        (i) => i.title.toLowerCase().includes(q) || i.artistOrChannel.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === 'artist') list.sort((a, b) => a.artistOrChannel.localeCompare(b.artistOrChannel));
    else if (sortBy === 'duration') list.sort((a, b) => a.duration - b.duration);
    return list;
  }, [selectedPlaylist, filterQuery, sortBy]);

  const duplicates = useMemo(
    () => (selectedPlaylist ? detectPlaylistDuplicates(selectedPlaylist.items) : []),
    [selectedPlaylist]
  );

  const handleReorder = (from: number, to: number) => {
    if (!selectedPlaylist || from === to || sortBy !== 'custom' || filterQuery.trim()) return;
    const next = [...selectedPlaylist.items];
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(to, 0, moved);
    updatePlaylist({ ...selectedPlaylist, items: next });
  };

  const handleRemoveDuplicates = () => {
    if (!selectedPlaylist || duplicates.length === 0) return;
    const dupIndices = new Set(duplicates.map((d) => d.index));
    const cleaned = selectedPlaylist.items.filter((_, idx) => !dupIndices.has(idx));
    updatePlaylist({ ...selectedPlaylist, items: cleaned });
    showToast(`Removed ${duplicates.length} duplicate item(s).`);
  };

  const handleGenerateSmartPlaylist = async () => {
    const pool = [...liked, ...history.map((h) => h.item), ...watchLater];
    const smartItems = buildSmartMix(history, liked, pool, undefined, 25);
    if (smartItems.length === 0) {
      showToast('Play or like a few songs/videos first so Smart Playlist has tastes to learn from.');
      return;
    }
    const created = await createPlaylist(
      `Smart Mix (${new Date().toLocaleDateString()})`,
      'Auto-generated from your listening history and favorites',
      smartItems
    );
    setSelectedPlaylistId(created.id);
  };

  const handleExportM3U = (pl: Playlist) => {
    const text = exportPlaylistToM3U(pl);
    const blob = new Blob([text], { type: 'audio/x-mpegurl' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pl.name.replace(/[^a-z0-9_-]/gi, '_')}.m3u8`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportPlaylistFile = async (file: File) => {
    try {
      const text = await file.text();
      const imported = importPlaylistFromText(text, file.name.replace(/\.[^/.]+$/, ''));
      const saved = await createPlaylist(imported.name, imported.description, imported.items);
      setSelectedPlaylistId(saved.id);
    } catch {
      showToast('Could not parse playlist file. Supported formats: M3U, M3U8, JSON.');
    }
  };

  const handleArtworkUpload = (file: File) => {
    if (!selectedPlaylist) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updatePlaylist({ ...selectedPlaylist, artwork: reader.result });
        showToast('Updated playlist artwork.');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold">Your Library &amp; Collections</h1>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'playlists' as const, label: `Playlists (${playlists.length})`, icon: ListMusic },
            { id: 'liked' as const, label: `Liked (${liked.length})`, icon: Heart },
            { id: 'watch-later' as const, label: `Watch Later (${watchLater.length})`, icon: Bookmark },
            { id: 'history' as const, label: `History (${history.length})`, icon: History },
            { id: 'local' as const, label: 'Local Media', icon: Upload },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
                tab === id ? 'jtube-accent-bg text-white' : 'jtube-surface border jtube-muted hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'playlists' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Playlists + Folders */}
          <div className="space-y-4">
            <div className="jtube-surface border rounded-2xl p-4 space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newPlName.trim()) return;
                  const created = await createPlaylist(newPlName);
                  setNewPlName('');
                  setSelectedPlaylistId(created.id);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newPlName}
                  onChange={(e) => setNewPlName(e.target.value)}
                  placeholder="New playlist name..."
                  className="flex-1 px-3 py-2 rounded-xl jtube-surface-2 border text-sm"
                />
                <button type="submit" className="px-3 py-2 rounded-xl jtube-accent-bg text-white text-sm font-semibold">
                  <Plus className="w-4 h-4" />
                </button>
              </form>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleGenerateSmartPlaylist}
                  className="flex-1 py-2 px-3 rounded-xl jtube-surface-2 border text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white/10"
                >
                  <Wand2 className="w-3.5 h-3.5 jtube-accent-text" /> Smart Playlist
                </button>
                <input
                  ref={importFileRef}
                  type="file"
                  accept=".m3u,.m3u8,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportPlaylistFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => importFileRef.current?.click()}
                  className="flex-1 py-2 px-3 rounded-xl jtube-surface-2 border text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white/10"
                >
                  <Upload className="w-3.5 h-3.5" /> Import M3U/JSON
                </button>
              </div>
            </div>

            {/* Folders */}
            <div className="jtube-surface border rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider jtube-muted">
                <span>Collection Folders</span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newFolderName.trim()) return;
                  createFolder(newFolderName);
                  setNewFolderName('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Create folder..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg jtube-surface-2 border text-xs"
                />
                <button type="submit" className="px-2.5 py-1.5 rounded-lg jtube-surface-2 border text-xs hover:bg-white/10">
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </form>
              {folders.map((fld) => (
                <div key={fld.id} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg jtube-surface-2 text-xs">
                  <span className="font-medium truncate">{fld.name}</span>
                  <button type="button" onClick={() => deleteFolder(fld.id)} className="jtube-muted hover:text-rose-400">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Playlist List */}
            <div className="space-y-1.5">
              {playlists.map((pl) => {
                const active = selectedPlaylist?.id === pl.id;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setSelectedPlaylistId(pl.id)}
                    className={`w-full text-left p-3 rounded-2xl border flex items-center gap-3 transition ${
                      active ? 'bg-rose-500/15 border-rose-500/40' : 'jtube-surface hover:border-white/25'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center">
                      {pl.artwork ? (
                        <img src={pl.artwork} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <ListMusic className="w-5 h-5 jtube-muted" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold truncate">{pl.name}</div>
                      <div className="text-xs jtube-muted">{pl.items.length} items</div>
                    </div>
                  </button>
                );
              })}
              {playlists.length === 0 && (
                <p className="text-xs jtube-muted text-center py-6 jtube-surface border rounded-2xl">
                  Create your first mixed video &amp; music playlist above!
                </p>
              )}
            </div>
          </div>

          {/* Right Column: Selected Playlist Editor */}
          <div className="lg:col-span-2">
            {!selectedPlaylist ? (
              <div className="jtube-surface border rounded-3xl p-10 text-center jtube-muted text-sm">
                Select or create a playlist to view, reorder, and manage tracks.
              </div>
            ) : (
              <div className="jtube-surface border rounded-3xl p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative w-20 h-20 rounded-2xl overflow-hidden bg-slate-800 shrink-0 group">
                      {selectedPlaylist.artwork ? (
                        <img src={selectedPlaylist.artwork} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full jtube-accent-bg flex items-center justify-center">
                          <ListMusic className="w-8 h-8 text-white" />
                        </div>
                      )}
                      <input
                        ref={artworkRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleArtworkUpload(f);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => artworkRef.current?.click()}
                        title="Upload custom playlist artwork"
                        className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition"
                      >
                        <ImagePlus className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <input
                        type="text"
                        value={selectedPlaylist.name}
                        onChange={(e) => updatePlaylist({ ...selectedPlaylist, name: e.target.value })}
                        className="text-xl font-extrabold bg-transparent border-b border-transparent focus:border-rose-500 focus:outline-none w-full"
                        aria-label="Playlist name"
                      />
                      <div className="flex flex-wrap items-center gap-2 text-xs jtube-muted">
                        <span>{selectedPlaylist.items.length} items</span>
                        {folders.length > 0 && (
                          <select
                            value={selectedPlaylist.folderId || ''}
                            onChange={(e) => updatePlaylist({ ...selectedPlaylist, folderId: e.target.value || undefined })}
                            className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-xs"
                            aria-label="Assign folder"
                          >
                            <option value="" className="bg-slate-900">No Folder</option>
                            {folders.map((f) => (
                              <option key={f.id} value={f.id} className="bg-slate-900">{f.name}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedPlaylist.items.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          playerManager.playItem(selectedPlaylist.items[0], {
                            queue: selectedPlaylist.items,
                            queueIndex: 0,
                          })
                        }
                        className="px-4 py-2 rounded-full jtube-accent-bg text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" fill="currentColor" /> Play All
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        createPlaylist(
                          `${selectedPlaylist.name} (Copy)`,
                          selectedPlaylist.description,
                          selectedPlaylist.items
                        )
                      }
                      className="p-2 rounded-full jtube-surface-2 border jtube-muted hover:text-white"
                      title="Duplicate Playlist"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportM3U(selectedPlaylist)}
                      className="p-2 rounded-full jtube-surface-2 border jtube-muted hover:text-white"
                      title="Export M3U8"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePlaylist(selectedPlaylist.id)}
                      className="p-2 rounded-full jtube-surface-2 border jtube-muted hover:text-rose-400"
                      title="Delete Playlist"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Search, Sort & Duplicate Detection */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl jtube-surface-2 border flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 jtube-muted" />
                    <input
                      type="text"
                      value={filterQuery}
                      onChange={(e) => setFilterQuery(e.target.value)}
                      placeholder="Filter within playlist..."
                      className="bg-transparent text-xs w-full focus:outline-none"
                    />
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="px-3 py-1.5 rounded-xl jtube-surface-2 border text-xs bg-transparent"
                    aria-label="Sort playlist"
                  >
                    <option value="custom" className="bg-slate-900">Custom Order (Drag)</option>
                    <option value="title" className="bg-slate-900">Sort by Title</option>
                    <option value="artist" className="bg-slate-900">Sort by Artist</option>
                    <option value="duration" className="bg-slate-900">Sort by Duration</option>
                  </select>
                </div>

                {duplicates.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-amber-200">
                      <Sparkles className="w-4 h-4" /> Detected {duplicates.length} duplicate entry(ies) in this playlist.
                    </span>
                    <button
                      type="button"
                      onClick={handleRemoveDuplicates}
                      className="px-3 py-1 rounded-full bg-amber-500 text-black font-semibold"
                    >
                      Remove Duplicates
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  {filteredPlaylistItems.map((item, idx) => (
                    <div
                      key={`${item.id}-${idx}`}
                      draggable={sortBy === 'custom' && !filterQuery.trim()}
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIdx !== null) handleReorder(dragIdx, idx);
                        setDragIdx(null);
                      }}
                      className="flex items-center gap-2.5 p-2 rounded-xl jtube-surface-2 border hover:border-white/25"
                    >
                      {sortBy === 'custom' && !filterQuery.trim() && (
                        <GripVertical className="w-4 h-4 jtube-muted cursor-grab shrink-0" />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          playerManager.playItem(item, {
                            queue: filteredPlaylistItems,
                            queueIndex: idx,
                          })
                        }
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <img src={item.thumbnail} alt="" className="w-11 h-11 rounded-lg object-cover bg-slate-800 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold truncate">{item.title}</div>
                          <div className="text-xs jtube-muted truncate">
                            {item.artistOrChannel} • <span className="capitalize">{item.kind}</span>
                          </div>
                        </div>
                      </button>
                      <span className="text-xs jtube-muted tabular-nums hidden sm:inline">
                        {formatDuration(item.duration)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = selectedPlaylist.items.filter((_, i) => i !== idx);
                          updatePlaylist({ ...selectedPlaylist, items: updated });
                        }}
                        className="p-1.5 jtube-muted hover:text-rose-400"
                        aria-label="Remove from playlist"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  {filteredPlaylistItems.length === 0 && (
                    <p className="text-center text-xs jtube-muted py-8">No items in this playlist yet.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'liked' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {liked.length === 0 ? (
            <p className="col-span-full text-center py-12 jtube-muted text-sm">You haven’t liked any songs or videos yet.</p>
          ) : (
            liked.map((item) => <MediaCard key={item.id} item={item} queueContext={liked} />)
          )}
        </div>
      )}

      {tab === 'watch-later' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {watchLater.length === 0 ? (
            <p className="col-span-full text-center py-12 jtube-muted text-sm">Your Watch Later list is empty.</p>
          ) : (
            watchLater.map((item) => <MediaCard key={item.id} item={item} queueContext={watchLater} />)
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={clearHistory}
              className="px-3.5 py-1.5 rounded-full jtube-surface-2 border text-xs font-medium text-rose-300 hover:bg-rose-500/10"
            >
              Clear Watch &amp; Listening History
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {history.length === 0 ? (
              <p className="col-span-full text-center py-12 jtube-muted text-sm">No playback history recorded yet.</p>
            ) : (
              history.map((h) => (
                <MediaCard key={h.item.id} item={h.item} queueContext={history.map((x) => x.item)} />
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'local' && (
        <div className="space-y-4">
          <div className="rounded-3xl jtube-surface border p-8 text-center space-y-4">
            <Upload className="w-10 h-10 jtube-accent-text mx-auto" />
            <div>
              <h2 className="text-lg font-bold">Play Local Audio &amp; Video Files</h2>
              <p className="text-xs jtube-muted max-w-md mx-auto mt-1">
                Play MP3, FLAC, WAV, OGG, M4A, MP4, or WebM directly from your device — works 100% offline with full Web Audio DSP and equalizer support.
              </p>
            </div>
            <input
              ref={localMediaRef}
              type="file"
              accept="audio/*,video/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  const loaded = importLocalFiles(e.target.files);
                  setLocalItems((prev) => [...loaded, ...prev]);
                }
              }}
            />
            <button
              type="button"
              onClick={() => localMediaRef.current?.click()}
              className="px-5 py-2.5 rounded-full jtube-accent-bg text-white text-sm font-semibold"
            >
              Select Media Files
            </button>
          </div>

          {localItems.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {localItems.map((item) => (
                <MediaCard key={item.id} item={item} queueContext={localItems} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
