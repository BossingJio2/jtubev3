import React, { useState } from 'react';
import { Moon, X } from 'lucide-react';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';
import { formatDuration } from '../../utils/format';

export const SleepTimerModal: React.FC = () => {
  const { sleepModalOpen, setSleepModalOpen, player, showToast } = useApp();
  const [customMin, setCustomMin] = useState(25);

  if (!sleepModalOpen) return null;

  const setMinutes = (m: number | null) => {
    playerManager.setSleepTimer(m);
    showToast(m ? `Sleep timer set for ${m} minutes (with gradual fade-out).` : 'Sleep timer cancelled.');
    setSleepModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-label="JTube Sleep Timer">
      <div className="w-full max-w-sm rounded-2xl jtube-surface border p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Moon className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-lg">JTube Sleep Timer</h3>
          </div>
          <button type="button" onClick={() => setSleepModalOpen(false)} className="p-1.5 rounded-lg jtube-muted hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs jtube-muted">
          Gradually lowers playback volume over the final 30 seconds before pausing automatically.
        </p>

        {player.sleepTimerRemainingSec !== null && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-sm">
            <span>Remaining: <strong className="tabular-nums">{formatDuration(player.sleepTimerRemainingSec)}</strong></span>
            <button type="button" onClick={() => setMinutes(null)} className="text-xs text-rose-400 hover:underline">
              Cancel
            </button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          {[10, 15, 30, 45, 60, 90].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMinutes(m)}
              className="py-2.5 rounded-xl jtube-surface-2 border text-sm font-medium hover:bg-white/10 transition"
            >
              {m} min
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 pt-2">
          <input
            type="number"
            min={1}
            max={360}
            value={customMin}
            onChange={(e) => setCustomMin(Number(e.target.value))}
            className="w-24 px-3 py-2 rounded-xl jtube-surface-2 border text-sm"
            aria-label="Custom minutes"
          />
          <button
            type="button"
            onClick={() => setMinutes(customMin)}
            className="flex-1 py-2 rounded-xl jtube-accent-bg text-white text-sm font-semibold"
          >
            Start Custom Timer
          </button>
        </div>
      </div>
    </div>
  );
};
