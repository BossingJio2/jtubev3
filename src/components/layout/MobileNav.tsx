import React from 'react';
import { Compass, FolderHeart, Home, Settings } from 'lucide-react';
import { useApp, type RouteName } from '../../state/AppContext';

const MOBILE_NAV: Array<{ route: RouteName; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { route: 'home', label: 'Home', icon: Home },
  { route: 'explore', label: 'Explore', icon: Compass },
  { route: 'library', label: 'Library', icon: FolderHeart },
  { route: 'settings', label: 'Settings', icon: Settings },
];

export const MobileNav: React.FC = () => {
  const { route, navigate } = useApp();

  return (
    <nav
      className="md:hidden fixed inset-x-0 bottom-0 z-40 jtube-mobile-nav border-t flex items-center justify-around"
      aria-label="Mobile Navigation"
    >
      {MOBILE_NAV.map(({ route: r, label, icon: Icon }) => {
        const active = route.name === r || (r === 'home' && route.name === 'music');
        return (
          <button
            key={r}
            type="button"
            onClick={() => navigate(r)}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-medium ${
              active ? 'jtube-accent-text' : 'jtube-muted'
            }`}
          >
            <Icon className="w-6 h-6" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
};
