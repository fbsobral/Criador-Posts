import { desc, eq, gt } from 'drizzle-orm';
import { db } from '@/db';
import { platformUpdates, users } from '@/db/schema';
import { seenKey, type UpdateSlide } from './types';

/** Novidades publicadas depois que o usuário entrou na plataforma e que ele ainda não viu (da mais antiga para a mais nova). */
export async function unseenUpdates(userId: string, seen: string[]): Promise<{ id: string; title: string; summary: string; slides: UpdateSlide[] }[]> {
  try {
    const [u] = await db.select({ createdAt: users.createdAt }).from(users).where(eq(users.id, userId));
    if (!u) return [];
    const rows = await db.select().from(platformUpdates).where(gt(platformUpdates.publishedAt, u.createdAt)).orderBy(desc(platformUpdates.publishedAt)).limit(4);
    return rows.filter((r) => !seen.includes(seenKey(r.id))).reverse().map((r) => ({ id: r.id, title: r.title, summary: r.summary, slides: r.slides }));
  } catch {
    return []; // a tabela pode ainda não existir (migração pendente): nunca derruba a tela
  }
}
