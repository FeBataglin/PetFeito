import { bootstrapApplication } from '@angular/platform-browser';
import { prepareInstall } from './app/core/pwa';
import { appConfig } from './app/app.config';

// Um link colado na própria tela de login pode mudar somente o fragmento.
window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#redefinir=')) location.reload();
});

async function start() {
  prepareInstall();
  const root =
    location.pathname.split('/')[1] === 'master'
      ? (await import('./app/features/master/master')).Master
      : (await import('./app/app')).App;
  await bootstrapApplication(root, appConfig);
}

start().catch((error) => console.error(error));
