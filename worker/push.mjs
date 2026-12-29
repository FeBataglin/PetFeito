import { buildPushHTTPRequest } from '@pushforge/builder';

export function publicKey(env) {
  if (!env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) return null;
  const { x, y } = JSON.parse(env.VAPID_PRIVATE_KEY);
  const decode = (part) => atob(part.replaceAll('-', '+').replaceAll('_', '/'));
  return btoa('\x04' + decode(x) + decode(y))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

export function validEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2000 || !URL.canParse(endpoint))
    return false;
  const url = new URL(endpoint);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.hash ||
    url.pathname === '/'
  )
    return false;
  return (
    ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'].includes(
      url.hostname,
    ) ||
    ['.push.apple.com', '.notify.windows.com', '.notify.microsoft.com'].some((suffix) =>
      url.hostname.endsWith(suffix),
    )
  );
}

export async function sendPush(env, device, payload, ttl, transport = fetch) {
  if (!validEndpoint(device.endpoint)) return 400;
  const { endpoint, headers, body } = await buildPushHTTPRequest({
    privateJWK: JSON.parse(env.VAPID_PRIVATE_KEY),
    subscription: { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
    message: { payload, adminContact: env.VAPID_SUBJECT, options: { ttl, urgency: 'high' } },
  });
  const response = await transport(endpoint, {
    method: 'POST',
    // O runtime do Pages aceita 'manual'. O chamador só considera respostas 2xx.
    redirect: 'manual',
    headers,
    body,
    signal: AbortSignal.timeout(10000),
  });
  // Uma falha ao descartar o corpo não deve provocar reenvio de um push já aceito.
  await response.body?.cancel().catch(() => {});
  return response.status;
}
