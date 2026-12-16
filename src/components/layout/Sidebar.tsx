import React from 'react';
import {
  Activity,
  Compass,
  FolderHeart,
  Home,
  Menu,
  Plus,
  Tv,
  Settings,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { useApp, type RouteName } from '../../state/AppContext';

const NAV_ITEMS: Array<{ route: RouteName; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { route: 'home', label: 'Home', icon: Home },
  { route: 'explore', label: 'Explore', icon: Compass },
  { route: 'library', label: 'Library', icon: FolderHeart },
  { route: 'videos', label: 'Videos', icon: Tv },
  { route: 'modes', label: 'Smart Modes', icon: Sparkles },
  { route: 'sound-lab', label: 'Sound Lab', icon: Sliders },
  { route: 'insights', label: 'Insights', icon: Activity },
  { route: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC = () => {
  const { route, navigate, sidebarCollapsed, setSidebarCollapsed, subscriptions, playlists, createPlaylist, showToast } = useApp();

  return (
    <aside
      className={`hidden md:flex sticky top-0 h-screen flex-col shrink-0 jtube-sidebar border-r transition-all duration-200 ${
        sidebarCollapsed ? 'w-[72px]' : 'w-[240px]'
      }`}
      aria-label="Primary Navigation"
    >
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="flex items-center gap-2.5 min-w-0"
          title="JTube Home"
        >
          <img src="./icons/jtube-logo.svg" alt="JTube" className="w-8 h-8 rounded-lg shrink-0" />
          {!sidebarCollapsed && (
            <div className="text-left leading-none">
              <span className="font-extrabold text-lg tracking-tight">JTube</span>
              <span className="block text-[10px] jtube-muted">Music</span>
            </div>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="p-1.5 rounded-lg jtube-muted hover:text-white hover:bg-white/10"
          aria-label="Toggle sidebar"
        >
          <Menu className="w-4 h-4" />
        </button>
      </div>

      <nav className="p-2.5 space-y-1 flex-1 overflow-y-auto">
        {NAV_ITEMS.map(({ route: r, label, icon: Icon }) => {
          const active = route.name === r || (r === 'home' && route.name === 'music') || (r === 'videos' && route.name === 'watch');
          return (
            <button
              key={r}
              type="button"
              onClick={() => navigate(r)}
              title={label}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                active
                  ? 'jtube-nav-active'
                  : 'jtube-muted hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">{label}</span>}
            </button>
          );
        })}

        {!sidebarCollapsed && (
          <>
            <div className="pt-4 mt-4 border-t border-white/10">
              <button type="button" onClick={async () => {
                const name = window.prompt('Playlist name');
                if (!name?.trim()) return;
                const pl = await createPlaylist(name.trim());
                showToast('Playlist created');
                navigate('library', { tab: 'playlists', id: pl.id });
              }} className="w-full flex items-center justify-center gap-2 rounded-full jtube-surface-2 px-3 py-2.5 mb-4 text-sm font-semibold"><Plus className="w-4 h-4" /> New playlist</button>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider jtube-muted mb-1.5">
                Playlists ({playlists.length})
              </p>
              {playlists.slice(0, 5).map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => navigate('library', { tab: 'playlists', id: pl.id })}
                  className="w-full text-left px-3 py-1.5 rounded-lg text-xs jtube-muted hover:text-white hover:bg-white/5 truncate flex items-center gap-2"
                >
                  <Compass className="w-3 h-3 shrink-0 opacity-60" />
                  <span className="truncate">{pl.name}</span>
                </button>
              ))}
            </div>

            {subscriptions.length > 0 && (
              <div className="pt-3 mt-3 border-t border-white/10">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider jtube-muted mb-1.5">
                  Following ({subscriptions.length})
                </p>
                {subscriptions.slice(0, 5).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => navigate('channel', { id: sub.id, name: sub.name })}
                    className="w-full text-left px-3 py-1.5 rounded-lg text-xs jtube-muted hover:text-white hover:bg-white/5 truncate flex items-center gap-2"
                  >
                    {sub.avatar ? (
                      <img src={sub.avatar} alt="" className="w-4 h-4 rounded-full object-cover shrink-0" />
                    ) : (
                      <div className="w-4 h-4 rounded-full jtube-accent-bg shrink-0" />
                    )}
                    <span className="truncate">{sub.name}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </nav>
    </aside>
  );
};
