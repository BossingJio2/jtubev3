import React, { useMemo } from 'react';
import { Activity, Clock, Disc3, Play, Sparkles, TrendingUp, Users } from 'lucide-react';
import { playerManager } from '../../services/playerManager';
import { computeListeningInsights } from '../../services/smartFeatures';
import { useApp } from '../../state/AppContext';
import { formatDuration } from '../../utils/format';

export const InsightsView: React.FC = () => {
  const { history } = useApp();
  const insights = useMemo(() => computeListeningInsights(history), [history]);
  const maxMin = Math.max(1, ...insights.dailyActivity.map((d) => d.minutes));

  const hours = Math.floor(insights.totalListenSeconds / 3600);
  const mins = Math.floor((insights.totalListenSeconds % 3600) / 60);

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Activity className="w-6 h-6 jtube-accent-text" /> JTube Listening Insights
        </h1>
        <p className="text-xs jtube-muted mt-0.5">
          Computed locally from your playback history — zero external analytics tracking.
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Listening Time', value: `${hours}h ${mins}m`, icon: Clock },
          { label: 'Total Plays', value: String(insights.totalPlays), icon: TrendingUp },
          { label: 'Unique Titles', value: String(insights.uniqueTracks), icon: Disc3 },
          { label: 'Discovery Diversity', value: `${insights.discoveryRatio}%`, icon: Sparkles },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="jtube-surface border rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs jtube-muted">
              <span>{label}</span>
              <Icon className="w-4 h-4 jtube-accent-text" />
            </div>
            <div className="text-2xl font-black tabular-nums">{value}</div>
          </div>
        ))}
      </div>

      {/* 7-Day Bar Chart + Genre Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="jtube-surface border rounded-2xl p-5 space-y-4">
          <h2 className="font-bold text-sm">7-Day Listening Activity (Minutes)</h2>
          <div className="flex items-end justify-between gap-2 h-44 pt-4">
            {insights.dailyActivity.map((d) => (
              <div key={d.day} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <span className="text-[10px] jtube-muted tabular-nums">{d.minutes}m</span>
                <div
                  className="w-full max-w-[36px] rounded-t-lg jtube-accent-bg transition-all"
                  style={{ height: `${Math.max(6, Math.round((d.minutes / maxMin) * 100))}%` }}
                />
                <span className="text-xs font-medium jtube-muted">{d.day}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="jtube-surface border rounded-2xl p-5 space-y-4">
          <h2 className="font-bold text-sm">Preferred Genres &amp; Formats</h2>
          {insights.topGenres.length === 0 ? (
            <p className="text-xs jtube-muted py-12 text-center">Play media to populate your genre insights.</p>
          ) : (
            <div className="space-y-3">
              {insights.topGenres.map((g) => (
                <div key={g.genre} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{g.genre}</span>
                    <span className="jtube-muted tabular-nums">{g.percentage}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full jtube-accent-bg rounded-full" style={{ width: `${g.percentage}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top Songs + Top Artists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="jtube-surface border rounded-2xl p-5 space-y-3">
          <h2 className="font-bold text-sm">Most Played Songs &amp; Videos</h2>
          {insights.topTracks.length === 0 ? (
            <p className="text-xs jtube-muted py-8 text-center">No playback statistics yet.</p>
          ) : (
            <div className="space-y-2">
              {insights.topTracks.map((t, i) => (
                <button
                  key={t.item.id}
                  type="button"
                  onClick={() => playerManager.playItem(t.item)}
                  className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 text-left"
                >
                  <span className="w-5 text-xs font-bold jtube-muted text-center">{i + 1}</span>
                  <img src={t.item.thumbnail} alt="" className="w-10 h-10 rounded-lg object-cover bg-slate-800 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">{t.item.title}</div>
                    <div className="text-[11px] jtube-muted truncate">{t.item.artistOrChannel}</div>
                  </div>
                  <span className="text-xs jtube-accent-text font-semibold shrink-0">{t.playCount}x</span>
                  <Play className="w-3.5 h-3.5 jtube-muted shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="jtube-surface border rounded-2xl p-5 space-y-3">
          <h2 className="font-bold text-sm flex items-center gap-2">
            <Users className="w-4 h-4 jtube-accent-text" /> Favorite Artists &amp; Channels
          </h2>
          {insights.topArtists.length === 0 ? (
            <p className="text-xs jtube-muted py-8 text-center">No artist statistics yet.</p>
          ) : (
            <div className="space-y-2">
              {insights.topArtists.map((a, i) => (
                <div key={a.name} className="flex items-center justify-between p-2.5 rounded-xl jtube-surface-2 border text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-bold jtube-muted w-4">{i + 1}</span>
                    <span className="font-semibold truncate">{a.name}</span>
                  </div>
                  <div className="jtube-muted tabular-nums shrink-0">
                    {a.playCount} plays • {formatDuration(a.listenSeconds)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
