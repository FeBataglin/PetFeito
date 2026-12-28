export class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function check(condition, message = 'Confira os dados informados.', status = 400) {
  if (!condition) throw new ApiError(message, status);
}

export function text(value, max = 100, required = true) {
  const clean = typeof value === 'string' ? value.trim() : '';
  check(
    (clean || !required) && clean.length <= max,
    'Preencha os campos e confira o tamanho dos textos.',
  );
  return clean;
}

export function uuid(value) {
  check(typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value));
  return value;
}

export function date(value) {
  check(
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
    'Data inválida.',
  );
  return value;
}

export function image(value) {
  check(
    typeof value === 'string' &&
      value.length < 420000 &&
      /^data:image\/(jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo)[A-Za-z0-9+/=]+$/.test(value),
    'Imagem inválida ou muito grande.',
  );
  return value;
}

export function json(value, cookie) {
  const headers = { 'Cache-Control': 'no-store' };
  if (cookie) headers['Set-Cookie'] = cookie;
  return Response.json(value, { headers });
}

export function adminOnly(user) {
  check(user.perfil === 'admin', 'Acesso restrito à administração.', 403);
}
