import { neon } from '@neondatabase/serverless';

export async function onRequestGet({ env }) {
  const headers = { 'Cache-Control': 'no-store' };
  if (env.DATABASE_URL) {
    try {
      const sql = neon(env.DATABASE_URL);
      await sql`SELECT id FROM public.agendamentos LIMIT 0`;
      return Response.json({ ready: true }, { headers });
    } catch {
      // O diagnóstico público expõe apenas a disponibilidade da agenda.
    }
  }
  return Response.json({ ready: false }, { status: 503, headers });
}
