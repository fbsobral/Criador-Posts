import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Criptografia dos segredos guardados no banco (ex.: chave da API de e-mail): AES-256-GCM.
 * A chave de criptografia é derivada de um segredo que o servidor já tem (SETTINGS_SECRET, se existir; senão CLERK_SECRET_KEY),
 * então quem lê só o banco não consegue ler os segredos. Trocar esse segredo do servidor invalida os valores guardados (é só digitar de novo).
 */
const root = () => process.env.SETTINGS_SECRET || process.env.CLERK_SECRET_KEY || '';
const key = () => {
  const r = root();
  if (!r) throw new Error('O servidor não tem um segredo para proteger as chaves guardadas (CLERK_SECRET_KEY).');
  return Buffer.from(hkdfSync('sha256', r, 'criador-de-posts', 'platform-settings-v1', 32));
};

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `v1:${Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64')}`;
}

/** Devolve null se o valor não é legível (segredo do servidor mudou, ou dado corrompido). */
export function decryptSecret(stored: string): string | null {
  try {
    if (!stored.startsWith('v1:')) return null;
    const buf = Buffer.from(stored.slice(3), 'base64');
    const d = createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }
}
