import { adminOnly, check, json, uuid } from './shared';

// O histórico fica vinculado à loja. A identidade de login é compartilhada com outras lojas.
export async function removeRecord({ sql, slug, user, body }) {
  adminOnly(user);
  check(['tutor', 'pet'].includes(body.tipo), 'Cadastro inválido.');
  const id = uuid(body.id);
  const tutor = body.tipo === 'tutor';
  const [removed] = await sql.transaction([
    tutor
      ? sql`UPDATE usuarios SET ativo=false,avisos=false,promocoes=false
      WHERE loja=${slug} AND id=${id} AND perfil='tutor' AND ativo RETURNING id`
      : sql`UPDATE pets SET ativo=false WHERE loja=${slug} AND id=${id} AND ativo RETURNING id`,
    ...(tutor
      ? [
          sql`DELETE FROM notificacoes_destinos WHERE loja=${slug} AND usuario_id=${id}
          AND EXISTS (SELECT FROM usuarios WHERE loja=${slug} AND id=${id} AND perfil='tutor' AND NOT ativo)`,
          sql`DELETE FROM sessoes WHERE usuario_id IN
        (SELECT id FROM usuarios WHERE loja=${slug} AND id=${id} AND perfil='tutor' AND NOT ativo)`,
          sql`UPDATE pets SET ativo=false WHERE loja=${slug} AND tutor_id=${id} AND ativo
        AND EXISTS (SELECT FROM usuarios WHERE loja=${slug} AND id=${id} AND perfil='tutor' AND NOT ativo)`,
        ]
      : []),
    sql`UPDATE agendamentos a SET estado='cancelado' FROM pets p
      WHERE a.loja=${slug} AND p.loja=a.loja AND p.id=a.pet_id AND NOT p.ativo
        AND CASE WHEN ${tutor} THEN p.tutor_id=${id} ELSE p.id=${id} END
        AND a.estado IN ('agendado','confirmado') AND a.fim>now()`,
    sql`UPDATE mensagens m SET estado='ignorada' WHERE m.loja=${slug} AND m.estado='pendente'
      AND ((${tutor} AND m.usuario_id=${id} AND EXISTS(
        SELECT FROM usuarios WHERE id=m.usuario_id AND loja=m.loja AND perfil='tutor' AND NOT ativo))
        OR EXISTS(SELECT FROM boletins b JOIN pets p ON p.id=b.pet_id AND p.loja=b.loja
          WHERE b.id=m.boletim_id AND b.loja=m.loja AND p.id=${id} AND NOT ${tutor} AND NOT p.ativo)
        OR EXISTS(SELECT FROM agendamentos a JOIN pets p ON p.id=a.pet_id AND p.loja=a.loja
          WHERE a.id=m.agendamento_id AND a.loja=m.loja AND p.id=${id} AND NOT ${tutor} AND NOT p.ativo))`,
  ]);
  check(removed.length, 'Cadastro não encontrado nesta loja.', 404);
  return json({ ok: true });
}
