import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';

async function start() {
  const root =
    location.pathname.split('/')[1] === 'master'
      ? (await import('./app/master')).Master
      : (await import('./app/app')).App;
  await bootstrapApplication(root, appConfig);
}

start().catch((error) => console.error(error));
