import React, { useState } from 'react';
import { GripVertical, ListMusic, Play, PlusSquare, Repeat, Shuffle, Trash2, X } from 'lucide-react';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';
import { formatDuration } from '../../utils/format';

export const QueueDrawer: React.FC<{embedded?:boolean}> = ({embedded=false}) => {
  const { player, queueOpen, setQueueOpen, createPlaylist, settings, updateSettings } = useApp();
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  if (!queueOpen && !embedded) return null;

  return (
    <aside
      className={embedded ? 'h-full w-full flex flex-col' : 'fixed top-0 right-0 bottom-20 w-full max-w-sm z-40 jtube-glass border-l shadow-2xl flex flex-col'}
      aria-label="Playback Queue"
    >
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
        <div className="flex items-center gap-2">
          <ListMusic className="w-5 h-5 jtube-accent-text" />
          <h3 className="font-semibold">Up Next Queue ({player.queue.length})</h3>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => playerManager.toggleShuffle()}
            className={`p-1.5 rounded-lg ${player.shuffle ? 'jtube-accent-text bg-white/10' : 'jtube-muted hover:text-white'}`}
            title="Shuffle"
          >
            <Shuffle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => playerManager.cycleRepeat()}
            className={`p-1.5 rounded-lg ${player.repeat !== 'off' ? 'jtube-accent-text bg-white/10' : 'jtube-muted hover:text-white'}`}
            title={`Repeat: ${player.repeat}`}
          >
            <Repeat className="w-4 h-4" />
          </button>
          {!embedded && <button
            type="button"
            onClick={() => setQueueOpen(false)}
            className="p-1.5 rounded-lg jtube-muted hover:text-white"
            aria-label="Close queue"
          >
            <X className="w-4 h-4" />
          </button>}
        </div>
      </div>

      <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 text-xs">
        <button
          type="button"
          onClick={() => {
            if (player.queue.length > 0) {
              createPlaylist(`Queue Mix (${new Date().toLocaleDateString()})`, 'Saved from playback queue', player.queue);
            }
          }}
          className="flex items-center gap-1.5 jtube-accent-text hover:underline"
        >
          <PlusSquare className="w-3.5 h-3.5" /> Save Queue as Playlist
        </button>
        <button
          type="button"
          onClick={() => playerManager.clearQueue()}
          className="jtube-muted hover:text-rose-400"
        >
          Clear Upcoming
        </button>
      </div>

      <label className="flex items-center justify-between px-4 py-2 border-b border-white/10 text-xs"><span>Autoplay related songs after queue ends</span><input type="checkbox" checked={settings.continuousQueue} onChange={e=>updateSettings({continuousQueue:e.target.checked})} className="accent-rose-500"/></label>
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {player.radioLoading && <p role="status" className="text-xs jtube-muted px-3 py-3">Finding related songs for Up Next…</p>}
        {player.queue.length === 0 && (
          <p className="text-center text-sm jtube-muted py-12">Your queue is empty.</p>
        )}
        {player.queue.map((item, idx) => {
          const isCurrent = idx === player.queueIndex;
          return (
            <div
              key={`${item.id}-${idx}`}
              draggable
              onDragStart={() => setDragIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIdx !== null && dragIdx !== idx) {
                  playerManager.reorderQueue(dragIdx, idx);
                }
                setDragIdx(null);
              }}
              className={`flex items-center gap-2 p-2 rounded-xl transition cursor-grab active:cursor-grabbing ${
                isCurrent ? 'bg-rose-500/15 border border-rose-500/30' : 'hover:bg-white/5'
              }`}
            >
              <GripVertical className="w-4 h-4 jtube-muted shrink-0" />
              <button
                type="button"
                onClick={() => playerManager.playItem(item, { queue: player.queue, queueIndex: idx })}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
              >
                <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-slate-800 shrink-0">
                  {item.thumbnail && <img src={item.thumbnail} alt="" className="w-full h-full object-cover" />}
                  {isCurrent && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                      <Play className="w-3.5 h-3.5 text-white" fill="currentColor" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`text-xs font-medium truncate ${isCurrent ? 'jtube-accent-text' : ''}`}>{item.title}</div>
                  <div className="text-[11px] jtube-muted truncate">
                    {item.artistOrChannel} {item.duration > 0 ? `• ${formatDuration(item.duration)}` : ''}
                  </div>
                </div>
              </button>
              <button
                type="button"
                disabled={isCurrent}
                onClick={() => playerManager.removeFromQueue(idx)}
                className="p-1.5 rounded-lg jtube-muted hover:text-rose-400"
                aria-label="Remove from queue"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
