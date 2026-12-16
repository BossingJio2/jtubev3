import React from 'react';
import { FolderHeart, Home, Music, Settings, Sparkles } from 'lucide-react';
import { useApp, type RouteName } from '../../state/AppContext';

const MOBILE_NAV: Array<{ route: RouteName; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { route: 'home', label: 'Video', icon: Home },
  { route: 'music', label: 'Music', icon: Music },
  { route: 'modes', label: 'Modes', icon: Sparkles },
  { route: 'library', label: 'Library', icon: FolderHeart },
  { route: 'settings', label: 'Settings', icon: Settings },
];

export const MobileNav: React.FC = () => {
  const { route, navigate, player } = useApp();

  return (
    <nav
      className={`md:hidden fixed inset-x-0 z-40 jtube-glass border-t flex items-center justify-around py-1.5 ${
        player.currentItem ? 'bottom-[68px]' : 'bottom-0'
      }`}
      aria-label="Mobile Navigation"
    >
      {MOBILE_NAV.map(({ route: r, label, icon: Icon }) => {
        const active = route.name === r || (r === 'home' && route.name === 'watch');
        return (
          <button
            key={r}
            type="button"
            onClick={() => navigate(r)}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-medium ${
              active ? 'jtube-accent-text' : 'jtube-muted'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
};
