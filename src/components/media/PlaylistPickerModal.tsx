import React, { useState } from 'react';
import { ListPlus, Plus, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';

export const PlaylistPickerModal: React.FC = () => {
  const { playlistPickerItem, setPlaylistPickerItem, playlists, addItemToPlaylist, createPlaylist } = useApp();
  const [newName, setNewName] = useState('');

  if (!playlistPickerItem) return null;

  return (
    <div className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-label="Add to Playlist">
      <div className="w-full max-w-sm rounded-2xl jtube-surface border p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListPlus className="w-5 h-5 jtube-accent-text" />
            <h3 className="font-bold">Save to Playlist</h3>
          </div>
          <button type="button" onClick={() => setPlaylistPickerItem(null)} className="p-1 jtube-muted hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs jtube-muted truncate">{playlistPickerItem.title}</p>

        <div className="max-h-56 overflow-y-auto space-y-1.5">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={async () => {
                await addItemToPlaylist(pl.id, playlistPickerItem);
                setPlaylistPickerItem(null);
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl jtube-surface-2 border hover:bg-white/10 flex items-center justify-between text-sm"
            >
              <span className="truncate font-medium">{pl.name}</span>
              <span className="text-xs jtube-muted">{pl.items.length} items</span>
            </button>
          ))}
          {playlists.length === 0 && (
            <p className="text-xs jtube-muted text-center py-4">No playlists yet. Create one below.</p>
          )}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            await createPlaylist(newName, '', [playlistPickerItem]);
            setNewName('');
            setPlaylistPickerItem(null);
          }}
          className="flex gap-2 pt-2 border-t border-white/10"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New playlist name..."
            className="flex-1 px-3 py-2 rounded-xl jtube-surface-2 border text-sm"
          />
          <button type="submit" className="px-3 py-2 rounded-xl jtube-accent-bg text-white text-sm font-semibold flex items-center gap-1">
            <Plus className="w-4 h-4" /> Create
          </button>
        </form>
      </div>
    </div>
  );
};
