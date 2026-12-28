import { createRemoteJWKSet, jwtVerify } from 'jose';
import { check, json, text } from './shared';
import { joinShop, passwordDigest, startSession } from './auth';

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export async function googleIdentity(token, clientId, verificationKeys = keys) {
  check(clientId, 'O login com Google ainda não foi configurado.', 503);
  let claims;
  try {
    const result = await jwtVerify(token, verificationKeys, {
      algorithms: ['RS256'],
      audience: clientId,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      requiredClaims: ['sub', 'email', 'exp', 'iat'],
    });
    claims = result.payload;
  } catch {
    check(false, 'Não foi possível validar a conta. Entre novamente com o Google.', 401);
  }
  check(
    claims.email_verified === true && (!claims.azp || claims.azp === clientId),
    'Confirme o endereço de e-mail na sua conta Google.',
    403,
  );
  return {
    sub: text(claims.sub, 255),
    email: text(claims.email, 200).toLowerCase(),
    nome: String(claims.name || '').slice(0, 100),
  };
}

export async function googleLogin(ctx) {
  return signInVerified(ctx, await googleIdentity(text(ctx.body.credential, 10000), ctx.clientId));
}

export async function signInVerified(ctx, { sub, email, nome }) {
  const { sql, slug, body, url } = ctx;
  const tutor = url.searchParams.get('portal') === 'tutor';
  const [account] = await sql`SELECT i.email,i.google_sub,u.id,u.perfil,u.ativo
    FROM identidades i LEFT JOIN usuarios u ON u.email=i.email AND u.loja=${slug}
      AND (u.ativo OR u.perfil='admin')
    WHERE i.google_sub=${sub} OR i.email=${email}
    ORDER BY (i.google_sub=${sub}) DESC NULLS LAST LIMIT 1`;
  const unavailable = 'Esta conta não está disponível neste acesso.';
  const password = body.senha ? await passwordDigest(body.senha) : null;
  if (body.convite) {
    check(
      !tutor && email === body.email && (!account || account.email === email),
      'Use a conta Google do convite.',
      403,
    );
    if (account && !account.google_sub && !password) return json({ step: 'link', email });
    return joinShop(ctx, email, password, sub);
  }
  if (account?.id) {
    check(account.ativo && account.perfil === (tutor ? 'tutor' : 'admin'), unavailable, 403);
    if (account.google_sub === sub) return startSession(ctx, account);
    check(!account.google_sub, unavailable, 403);
    if (!password) return json({ step: 'link', email });
    const [linked] = await sql`UPDATE identidades SET google_sub=${sub}
      WHERE email=${email} AND google_sub IS NULL AND senha_hash=crypt(${password},senha_hash) RETURNING email`;
    check(linked, 'Confira a senha atual do PetFeito.', 401);
    return startSession(ctx, account);
  }
  check(tutor, 'Use o e-mail do administrador ou abra seu convite de ativação.', 403);
  check(!account?.google_sub || account.google_sub === sub, unavailable, 403);
  if (!body.whatsapp)
    return json({
      step: 'signup',
      email: account?.email || email,
      nome,
      senhaNecessaria: !!account && !account.google_sub,
    });
  return joinShop(ctx, account?.email || email, password, sub);
}
