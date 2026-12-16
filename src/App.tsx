import React, { Suspense, lazy } from 'react';
import { CommandPalette } from './components/layout/CommandPalette';
import { MobileNav } from './components/layout/MobileNav';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { UpdateBanner } from './components/layout/UpdateBanner';
import { PlaylistPickerModal } from './components/media/PlaylistPickerModal';
import { ShareModal } from './components/media/ShareModal';
import { FullNowPlaying } from './components/player/FullNowPlaying';
import { LyricsPanel } from './components/player/LyricsPanel';
import { MiniPlayerBar } from './components/player/MiniPlayerBar';
import { PersistentPlayerDock } from './components/player/PersistentPlayerDock';
import { QueueDrawer } from './components/player/QueueDrawer';
import { SleepTimerModal } from './components/player/SleepTimerModal';
import { HomeView } from './components/views/HomeView';
import { MusicHomeView } from './components/views/MusicHomeView';
import { AppProvider, useApp } from './state/AppContext';

const WatchView = lazy(() => import('./components/views/WatchView').then((m) => ({ default: m.WatchView })));
const SearchView = lazy(() => import('./components/views/SearchView').then((m) => ({ default: m.SearchView })));
const ChannelArtistView = lazy(() => import('./components/views/ChannelArtistView').then((m) => ({ default: m.ChannelArtistView })));
const LibraryView = lazy(() => import('./components/views/LibraryView').then((m) => ({ default: m.LibraryView })));
const SmartModesView = lazy(() => import('./components/views/SmartModesView').then((m) => ({ default: m.SmartModesView })));
const SoundLabView = lazy(() => import('./components/views/SoundLabView').then((m) => ({ default: m.SoundLabView })));
const InsightsView = lazy(() => import('./components/views/InsightsView').then((m) => ({ default: m.InsightsView })));
const SettingsView = lazy(() => import('./components/views/SettingsView').then((m) => ({ default: m.SettingsView })));

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 text-center">
          <div className="max-w-md jtube-surface border rounded-2xl p-6 space-y-3">
            <h1 className="text-lg font-bold">JTube encountered an unexpected error</h1>
            <p className="text-xs jtube-muted">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-full jtube-accent-bg text-white text-xs font-semibold"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ViewRouter: React.FC = () => {
  const { route } = useApp();
  switch (route.name) {
    case 'watch':
      return <WatchView />;
    case 'music':
    case 'explore':
      return <MusicHomeView />;
    case 'videos':
      return <HomeView />;
    case 'search':
      return <SearchView />;
    case 'channel':
      return <ChannelArtistView />;
    case 'library':
      return <LibraryView key={route.params.toString()} />;
    case 'modes':
      return <SmartModesView />;
    case 'sound-lab':
      return <SoundLabView />;
    case 'insights':
      return <InsightsView />;
    case 'settings':
      return <SettingsView />;
    case 'home':
    default:
      return <MusicHomeView />;
  }
};

const AppShell: React.FC = () => {
  const { player, toastMessage } = useApp();

  return (
    <div className="min-h-screen flex">
      <Sidebar />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar />
        <UpdateBanner />

        <main
          className={`flex-1 px-3 sm:px-6 pt-5 max-w-[1500px] w-full mx-auto ${
            player.currentItem ? 'pb-36 md:pb-24' : 'pb-20 md:pb-8'
          }`}
        >
          <Suspense
            fallback={
              <div className="py-20 text-center text-sm jtube-muted animate-pulse">
                Loading JTube view...
              </div>
            }
          >
            <ViewRouter />
          </Suspense>
        </main>
      </div>

      {/* Permanent Media Host & Overlays */}
      <PersistentPlayerDock />
      <MiniPlayerBar />
      <MobileNav />
      <FullNowPlaying />
      <QueueDrawer />
      <LyricsPanel />
      <SleepTimerModal />
      <CommandPalette />
      <PlaylistPickerModal />
      <ShareModal />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 right-4 z-[90] px-4 py-2.5 rounded-xl jtube-glass border shadow-2xl text-xs font-medium"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </AppErrorBoundary>
  );
}

export default App;
