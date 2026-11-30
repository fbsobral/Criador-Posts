import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { platformSettings } from '@/db/schema';
import { decryptSecret, encryptSecret } from './secrets';

/** Leitura e gravação das configurações da plataforma (tabela platform_settings). Nunca derruba a tela se a tabela ainda não existir. */
export async function getSetting(key: string): Promise<string> {
  try { const [r] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, key)); return r?.value ?? ''; } catch { return ''; }
}
/** null = há um valor guardado, mas não dá para ler. */
export async function getSecret(key: string): Promise<string | null> {
  const v = await getSetting(key);
  return v ? decryptSecret(v) : '';
}
export async function setSetting(key: string, value: string, userId: string, secret = false) {
  const v = secret ? encryptSecret(value) : value;
  await db.insert(platformSettings).values({ key, value: v, updatedBy: userId }).onConflictDoUpdate({ target: platformSettings.key, set: { value: v, updatedAt: new Date(), updatedBy: userId } });
}
export const deleteSetting = (key: string) => db.delete(platformSettings).where(eq(platformSettings.key, key));
