import { dispatchAnnouncements } from '../worker/announcements.mjs';
import { notifyAgenda } from '../worker/notifications.mjs';

async function tick() {
  try {
    await Promise.all([notifyAgenda(process.env), dispatchAnnouncements(process.env)]);
  } catch (error) {
    console.error('Falha ao processar a agenda.', error.code || error.name);
  }
  setTimeout(tick, 60000);
}
console.log('Lembretes da agenda a cada minuto. Use Ctrl+C para parar.');
await tick();
