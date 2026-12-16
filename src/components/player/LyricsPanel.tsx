import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Disc, ExternalLink, FileText, Globe, Info, Minus, Plus, X } from 'lucide-react';
import { fetchLyricsForItem, getActiveLyricState, getLyricsTrackInfo, formatImportedLyrics } from '../../services/lyrics';
import { fetchArtistBio } from '../../services/providers/itunes';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';
import type { LyricsResult } from '../../types/media';
import { formatDuration } from '../../utils/format';

export const LyricsPanel: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { player, lyricsOpen, setLyricsOpen, settings, updateSettings } = useApp();
  const [remoteLyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [artistBio, setArtistBio] = useState<{ summary: string; url?: string } | null>(null);
  const [panelTab, setPanelTab] = useState<'lyrics' | 'info'>('lyrics');
  const [manualLyrics, setManualLyrics] = useState<{ id: string; result: LyricsResult } | null>(null);
  const lyricFileRef = useRef<HTMLInputElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const item = player.currentItem;
  const lyrics = manualLyrics && manualLyrics.id === item?.id ? manualLyrics.result : remoteLyrics;
  const track = item ? getLyricsTrackInfo(item) : null;

  useEffect(() => {
    if (!item || (!lyricsOpen && !embedded)) return;
    let active = true;
    setLoading(true);
    setLyrics(null);
    setArtistBio(null);

    fetchLyricsForItem(item).then((res) => {
      if (active) {
        setLyrics(res);
        setLoading(false);
      }
    });

    fetchArtistBio(item.artistOrChannel).then((bio) => {
      if (active) setArtistBio(bio);
    });

    return () => {
      active = false;
    };
  }, [item?.id, item?.title, item?.artistOrChannel, lyricsOpen, embedded]);

  const { activeIndex, lineProgress } = useMemo(() => {
    if (!lyrics?.synced) return { activeIndex: -1, lineProgress: 0 };
    return getActiveLyricState(lyrics.lines, player.currentTime);
  }, [lyrics, player.currentTime]);

  useEffect(() => {
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: settings.reducedMotion ? 'auto' : 'smooth', block: 'center' });
    }
  }, [activeIndex, settings.reducedMotion]);

  if (!embedded && !lyricsOpen) return null;

  const content = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPanelTab('lyrics')}
            className={`px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 ${
              panelTab === 'lyrics' ? 'jtube-accent-bg text-white' : 'jtube-muted hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" /> Lyrics
          </button>
          <button
            type="button"
            onClick={() => setPanelTab('info')}
            className={`px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 ${
              panelTab === 'info' ? 'jtube-accent-bg text-white' : 'jtube-muted hover:text-white'
            }`}
          >
            <Info className="w-3.5 h-3.5" /> Track Info
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => updateSettings({ lyricsFontSize: Math.max(14, settings.lyricsFontSize - 2) })}
            className="p-1.5 rounded-lg jtube-muted hover:text-white"
            title="Decrease lyrics size"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ lyricsFontSize: Math.min(34, settings.lyricsFontSize + 2) })}
            className="p-1.5 rounded-lg jtube-muted hover:text-white"
            title="Increase lyrics size"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          {!embedded && (
            <button
              type="button"
              onClick={() => setLyricsOpen(false)}
              className="p-1.5 rounded-lg jtube-muted hover:text-white"
              aria-label="Close lyrics"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {item && panelTab === 'lyrics' && (
          <div className="flex flex-wrap gap-2 mb-4 text-xs">
            <input ref={lyricFileRef} type="file" accept=".lrc,.txt,text/plain" className="hidden"
              aria-label="Import lyrics file" onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (file.size > 500000) return;
                try {
                  const result = formatImportedLyrics(await file.text(), item);
                  if (result) setManualLyrics({ id: item.id, result });
                } catch { /* Leave current lyrics intact. */ }
              }} />
            <button type="button" onClick={() => lyricFileRef.current?.click()} className="px-3 py-1.5 rounded-lg jtube-surface-2 border">Import LRC / TXT</button>
            {manualLyrics?.id === item.id && <button type="button" onClick={() => setManualLyrics(null)} className="px-3 py-1.5 rounded-lg jtube-surface-2 border">Use online lyrics</button>}
            {track && <a href={'https://genius.com/search?q=' + encodeURIComponent(track.artist + ' ' + track.title)} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg jtube-surface-2 border">Find on Genius</a>}
          </div>
        )}
        {!item ? (
          <p className="text-sm jtube-muted text-center py-12">Play a song or video to view lyrics and details.</p>
        ) : panelTab === 'lyrics' ? (
          loading && !lyrics ? (
            <div className="space-y-3 animate-pulse py-6">
              {[...Array(8)].map((_, idx) => (
                <div key={idx} className="h-5 bg-white/10 rounded w-3/4 mx-auto" />
              ))}
            </div>
          ) : !lyrics ? (
            <div className="text-center py-10 space-y-3">
              <p className="text-sm font-medium">No lyrics found for “{item.title}”.</p>
              <p className="text-xs jtube-muted">Lyrics.ovh may not have this track. Search Genius or import your own LRC/TXT file; playback continues uninterrupted.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] jtube-muted mb-3 pb-2 border-b border-white/10">
                <span>{lyrics.synced ? 'Time-Synced • Tap any line to seek' : 'Plain Lyrics'}</span>
                <span>Source: {lyrics.source}</span>
              </div>
              {lyrics.lines.map((line, i) => {
                const isActive = lyrics.synced && i === activeIndex;
                return (
                  <button
                    key={`${line.time}-${i}`}
                    ref={isActive ? activeLineRef : undefined}
                    type="button"
                    disabled={!lyrics.synced}
                    onClick={() => {
                      if (lyrics.synced && line.time >= 0) playerManager.seekTo(line.time);
                    }}
                    style={{ fontSize: `${settings.lyricsFontSize}px` }}
                    className={`block w-full text-left leading-relaxed transition-all duration-200 rounded-lg px-2 py-1 ${
                      lyrics.synced ? 'cursor-pointer hover:bg-white/5' : 'cursor-default'
                    } ${
                      isActive
                        ? 'font-bold text-white scale-[1.01] origin-left'
                        : lyrics.synced && i < activeIndex
                        ? 'text-slate-400/70'
                        : 'text-slate-300/85'
                    }`}
                  >
                    {isActive && settings.karaokeHighlight ? (
                      <span
                        className="bg-clip-text text-transparent"
                        style={{
                          backgroundImage: `linear-gradient(90deg, #f43f5e ${Math.round(lineProgress * 100)}%, #ffffff ${Math.round(lineProgress * 100)}%)`,
                        }}
                      >
                        {line.text}
                      </span>
                    ) : (
                      line.text
                    )}
                  </button>
                );
              })}

              <div className="pt-4 mt-4 border-t border-white/10 flex items-center justify-between text-xs jtube-muted">
                <a
                  href={`https://translate.google.com/?sl=auto&tl=en&text=${encodeURIComponent(lyrics.plainText.slice(0, 1400))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-white"
                >
                  <Globe className="w-3.5 h-3.5" /> Translate Lyrics
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          )
        ) : (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-3">
              {item.thumbnail ? (
                <img src={item.thumbnail} alt="" className="w-16 h-16 rounded-xl object-cover" />
              ) : (
                <div className="w-16 h-16 rounded-xl jtube-accent-bg flex items-center justify-center">
                  <Disc className="w-8 h-8 text-white" />
                </div>
              )}
              <div>
                <h4 className="font-bold text-base">{item.title}</h4>
                <p className="jtube-muted">{item.artistOrChannel}</p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs jtube-surface-2 p-3.5 rounded-xl border">
              <div>
                <dt className="jtube-muted">Album</dt>
                <dd className="font-medium mt-0.5">{item.album || 'Single / Video'}</dd>
              </div>
              <div>
                <dt className="jtube-muted">Genre</dt>
                <dd className="font-medium mt-0.5">{item.genre || 'General'}</dd>
              </div>
              <div>
                <dt className="jtube-muted">Release</dt>
                <dd className="font-medium mt-0.5">{item.releaseDate || item.releaseYear || 'Unknown'}</dd>
              </div>
              <div>
                <dt className="jtube-muted">Duration</dt>
                <dd className="font-medium mt-0.5">{formatDuration(item.duration || player.duration)}</dd>
              </div>
              <div>
                <dt className="jtube-muted">Source</dt>
                <dd className="font-medium mt-0.5 capitalize">{item.provider}</dd>
              </div>
              <div>
                <dt className="jtube-muted">Web Audio DSP</dt>
                <dd className="font-medium mt-0.5">{player.dspAvailable ? 'Active' : 'Unavailable (Embed)'}</dd>
              </div>
            </dl>
            {artistBio && (
              <div className="jtube-surface-2 p-3.5 rounded-xl border space-y-2">
                <h5 className="font-semibold text-xs uppercase tracking-wider jtube-muted">Artist / Creator Bio</h5>
                <p className="text-xs leading-relaxed text-slate-300">{artistBio.summary}</p>
                {artistBio.url && (
                  <a href={artistBio.url} target="_blank" rel="noopener noreferrer" className="text-xs jtube-accent-text inline-flex items-center gap-1 hover:underline">
                    Read on Wikipedia <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (embedded) return content;

  return (
    <aside
      className="fixed top-0 right-0 bottom-20 w-full max-w-md z-40 jtube-glass border-l shadow-2xl flex flex-col"
      aria-label="Lyrics and Music Information"
    >
      {content}
    </aside>
  );
};
