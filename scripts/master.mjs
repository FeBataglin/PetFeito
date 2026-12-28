import { randomBytes, createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);
const token = randomBytes(32).toString('hex');
const hash = createHash('sha256').update(token).digest('hex');
const origin = new URL(process.env.APP_URL || 'http://localhost:8788');
if (origin.protocol !== 'https:' && origin.hostname !== 'localhost')
  throw new Error('Use uma origem HTTPS ou localhost.');
const address = new URL('/master#ativar=' + token, origin).href;
const [created] =
  await sql`UPDATE plataforma SET ativacao_hash=${hash},expira=now()+interval '48 hours'
 WHERE senha_hash IS NULL RETURNING unica`;
if (!created) {
  console.log('O superadministrador já foi cadastrado.');
} else {
  await mkdir('.wrangler', { recursive: true });
  await writeFile(
    '.wrangler/ativar-master.html',
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
 <meta name="referrer" content="no-referrer"><title>PetFeito · Primeiro acesso</title>
 <body style="font:18px system-ui;color:#184b40;margin:12vh auto;padding:1rem;max-width:28rem">
 <h1>PetFeito</h1><p>Este acesso é exclusivo do proprietário da plataforma e expira em 48 horas.</p>
 <a href="${address}">Criar acesso de superadministrador</a></body></html>`,
  );
  console.log('Abra .wrangler/ativar-master.html para ativar o painel.');
}
