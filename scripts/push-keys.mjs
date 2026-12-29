import { appendFileSync, readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

const filename = '.dev.vars';
const env = readFileSync(filename, 'utf8');
if (/^\s*VAPID_PRIVATE_KEY\s*=/m.test(env)) {
  console.log('A chave Web Push já existe. Nenhum valor foi alterado.');
} else {
  const keys = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ]);
  const jwk = await webcrypto.subtle.exportKey('jwk', keys.privateKey);
  appendFileSync(filename, "\nVAPID_PRIVATE_KEY='" + JSON.stringify(jwk) + "'\n");
  if (!/^\s*VAPID_SUBJECT\s*=/m.test(env)) {
    appendFileSync(filename, 'VAPID_SUBJECT="https://github.com/FeBataglin/PetFeito"\n');
  }
  console.log('Chave local salva em .dev.vars. Mantenha esse arquivo fora do Git.');
}
