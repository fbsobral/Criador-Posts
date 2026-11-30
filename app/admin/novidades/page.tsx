import { desc, isNotNull } from 'drizzle-orm';
import { count } from 'drizzle-orm';
import { db } from '@/db';
import { platformUpdates, users } from '@/db/schema';
import { getCtx } from '@/lib/ctx';
import { emailConfigured } from '@/lib/email';
import { DRAFTS } from '@/lib/updates/drafts';
import type { PublishedUpdate } from '@/lib/updates/types';
import { UpdatesView } from './updates-view';

export const metadata = { title: 'Novidades' };

export default async function NovidadesPage() {
  const c = (await getCtx())!;
  const rows = await db.select().from(platformUpdates).orderBy(desc(platformUpdates.publishedAt)).limit(50);
  const published: PublishedUpdate[] = rows.map((r) => ({ id: r.id, slug: r.slug, title: r.title, summary: r.summary, slides: r.slides, publishedAt: r.publishedAt.toISOString(), emailedAt: r.emailedAt?.toISOString() ?? null, emailCount: r.emailCount }));
  const taken = new Set(rows.map((r) => r.slug));
  const drafts = c.isPlatformAdmin ? DRAFTS.filter((d) => !taken.has(d.slug)) : [];
  const [{ n }] = c.isPlatformAdmin ? await db.select({ n: count() }).from(users).where(isNotNull(users.email)) : [{ n: 0 }];
  return <div className="page novidades"><UpdatesView published={published} drafts={drafts} isAdmin={c.isPlatformAdmin} recipients={n} emailReady={await emailConfigured()} /></div>;
}
