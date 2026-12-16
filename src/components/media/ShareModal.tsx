import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Share2, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { formatDuration } from '../../utils/format';

export const ShareModal: React.FC = () => {
  const { shareItem, setShareItem, player, showToast } = useApp();
  const [includeTimestamp, setIncludeTimestamp] = useState(true);
  const [copied, setCopied] = useState(false);

  if (!shareItem) return null;

  const currentSec = player.currentItem?.id === shareItem.id ? Math.floor(player.currentTime) : 0;
  const baseHref = window.location.href.split('#')[0];
  const jtubeUrl = `${baseHref}#/watch?v=${encodeURIComponent(shareItem.id)}${includeTimestamp && currentSec > 0 ? `&t=${currentSec}` : ''}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(jtubeUrl);
      setCopied(true);
      showToast('Shareable link copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy failed — please select and copy the URL manually.');
    }
  };

  return (
    <div className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-label="Share Media">
      <div className="w-full max-w-md rounded-2xl jtube-surface border p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5 jtube-accent-text" />
            <h3 className="font-bold">Share Media</h3>
          </div>
          <button type="button" onClick={() => setShareItem(null)} className="p-1 jtube-muted hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm font-medium truncate">{shareItem.title}</p>

        {currentSec > 0 && (
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={includeTimestamp}
              onChange={(e) => setIncludeTimestamp(e.target.checked)}
              className="accent-rose-500"
            />
            Start at current timestamp ({formatDuration(currentSec)})
          </label>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={jtubeUrl}
            className="flex-1 px-3 py-2 rounded-xl jtube-surface-2 border text-xs"
            onClick={(e) => (e.target as HTMLInputElement).select()}
          />
          <button
            type="button"
            onClick={copyLink}
            className="px-3.5 py-2 rounded-xl jtube-accent-bg text-white text-xs font-semibold flex items-center gap-1.5"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        {shareItem.externalUrl && (
          <a
            href={shareItem.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs jtube-muted hover:text-white"
          >
            Open original source on {shareItem.provider} <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </div>
  );
};
