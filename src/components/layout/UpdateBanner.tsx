import React from 'react';
import { RefreshCw, RotateCcw, Sparkles } from 'lucide-react';
import { useApp } from '../../state/AppContext';

export const UpdateBanner: React.FC = () => {
  const { swRegistration, applyUpdate, settings, savedSessionAvailable, restoreSavedSession } = useApp();

  return (
    <>
      {swRegistration && settings.showUpdateNotifications && (
        <div className="bg-rose-500/15 border-b border-rose-500/30 px-4 py-2 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 jtube-accent-text" />
            <span>A new version of JTube is ready.</span>
          </div>
          <button
            type="button"
            onClick={applyUpdate}
            className="px-3 py-1 rounded-full jtube-accent-bg text-white font-semibold flex items-center gap-1.5"
          >
            <RefreshCw className="w-3 h-3" /> Update Now
          </button>
        </div>
      )}

      {savedSessionAvailable?.currentItem && (
        <div className="bg-indigo-500/15 border-b border-indigo-500/30 px-4 py-2 flex items-center justify-between gap-3 text-xs">
          <span className="truncate">
            Resume where you left off: <strong>{savedSessionAvailable.currentItem.title}</strong>
          </span>
          <button
            type="button"
            onClick={restoreSavedSession}
            className="px-3 py-1 rounded-full bg-indigo-500 text-white font-semibold flex items-center gap-1.5 shrink-0 hover:bg-indigo-400"
          >
            <RotateCcw className="w-3 h-3" /> Restore Session
          </button>
        </div>
      )}
    </>
  );
};
