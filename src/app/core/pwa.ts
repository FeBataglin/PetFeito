import { signal } from '@angular/core';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
export const isIos =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const standalone = signal(
  matchMedia('(display-mode: standalone)').matches ||
    !!(navigator as Navigator & { standalone?: boolean }).standalone,
);
export const installPrompt = signal<InstallPrompt | null>(null);

export function prepareInstall() {
  const [, slug, portal] = location.pathname.split('/');
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug) || slug === 'master' || portal === 'admin') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt.set(event as InstallPrompt);
  });
  window.addEventListener('appinstalled', () => {
    installPrompt.set(null);
    standalone.set(true);
  });
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = '/api/manifest?loja=' + slug;
  document.head.appendChild(link);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('/sw.js')
      .catch(() => console.warn('Notificações indisponíveis.'));
  }
}

export async function deviceSubscription() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    return (await registration?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}
