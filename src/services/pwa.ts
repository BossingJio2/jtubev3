export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PlatformKind = 'windows' | 'macos' | 'linux' | 'android' | 'ios' | 'chromeos' | 'other';

export function detectPlatform(): PlatformKind {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/android/.test(ua)) return 'android';
  if (/cros/.test(ua)) return 'chromeos';
  if (/win/.test(ua)) return 'windows';
  if (/mac/.test(ua)) return 'macos';
  if (/linux/.test(ua)) return 'linux';
  return 'other';
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function getInstallInstructions(platform: PlatformKind): { title: string; steps: string[] } {
  switch (platform) {
    case 'ios':
      return {
        title: 'Install on iOS / iPadOS (Safari)',
        steps: [
          'Open JTube in Safari (required on iOS/iPadOS for PWA install).',
          'Tap the Share icon in the Safari toolbar.',
          'Scroll down and tap "Add to Home Screen".',
          'Tap "Add" to launch JTube as a standalone app.',
        ],
      };
    case 'android':
      return {
        title: 'Install on Android (Chrome / Edge / Brave)',
        steps: [
          'Tap the "Install JTube App" button above if available, or open the browser menu (⋮).',
          'Select "Install app" or "Add to Home screen".',
          'Confirm installation for background Media Session controls and standalone launch.',
        ],
      };
    case 'windows':
    case 'macos':
    case 'linux':
    case 'chromeos':
      return {
        title: 'Install on Desktop (Chrome / Edge)',
        steps: [
          'Click the "Install JTube App" button or the install icon in the browser address bar.',
          'Confirm "Install" to create a dedicated desktop window and OS app shortcut.',
          'Once installed, JTube runs in its own standalone window with keyboard media keys support.',
        ],
      };
    default:
      return {
        title: 'Install JTube PWA',
        steps: [
          'Use a Chromium-based browser or Safari on iOS/iPadOS.',
          'Look for "Install app" or "Add to Home Screen" in your browser menu.',
        ],
      };
  }
}

export function registerServiceWorker(onUpdateReady: (registration: ServiceWorkerRegistration) => void): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (import.meta.env.DEV) return; // Keep Vite HMR clean in dev; active in production & GitHub Pages

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        if (reg.waiting) {
          onUpdateReady(reg);
        }
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              onUpdateReady(reg);
            }
          });
        });
      })
      .catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
  });
}

export function applyServiceWorkerUpdate(registration: ServiceWorkerRegistration): void {
  if (registration.waiting) {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => {
        window.location.reload();
      },
      { once: true }
    );
  }
}
