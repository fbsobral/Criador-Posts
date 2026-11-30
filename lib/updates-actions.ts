'use server';

import { and, eq, isNotNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { onboardingSeen, platformUpdates, users } from '@/db/schema';
import { getCtx } from '@/lib/ctx';
import { NOT_CONFIGURED, appUrl, emailConfigured, sendMail } from '@/lib/email';
import { updateEmail } from '@/lib/updates/email';
import { seenKey, type UpdateSlide } from '@/lib/updates/types';

/** Novidades da plataforma: publicar, despublicar, enviar por e-mail (só o super-admin) e marcar como vistas (qualquer usuário). */

type Result = { ok?: string; error?: string };
const str = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
const done = () => { revalidatePath('/admin/novidades'); revalidatePath('/admin'); };

async function platformAdmin() {
  const c = await getCtx();
  if (!c?.isPlatformAdmin) throw new Error('Apenas o super-admin gerencia as novidades.');
  return c;
}

function cleanSlides(v: unknown): UpdateSlide[] {
  return (Array.isArray(v) ? v : []).map((s) => ({ title: str((s as UpdateSlide)?.title, 90), body: str((s as UpdateSlide)?.body, 700), ...((s as UpdateSlide)?.icon ? { icon: str((s as UpdateSlide).icon, 20) } : {}) })).filter((s) => s.title && s.body).slice(0, 12);
}

export async function publishUpdate(input: { slug: string; title: string; summary: string; slides: UpdateSlide[] }): Promise<Result & { id?: string }> {
  let c; try { c = await platformAdmin(); } catch (e) { return { error: (e as Error).message }; }
  const slug = str(input.slug, 80), title = str(input.title, 120), summary = str(input.summary, 500), slides = cleanSlides(input.slides);
  if (!slug) return { error: 'Rascunho inválido.' };
  if (!title) return { error: 'Dê um título à novidade.' };
  if (slides.length < 1) return { error: 'Inclua pelo menos um passo com título e texto.' };
  try {
    const [r] = await db.insert(platformUpdates).values({ slug, title, summary, slides, createdBy: c.userId }).onConflictDoNothing().returning({ id: platformUpdates.id });
    if (!r) return { error: 'Esta novidade já foi publicada.' };
    done();
    return { ok: 'Publicada. Os usuários verão o slider na próxima vez que entrarem.', id: r.id };
  } catch { return { error: 'Não foi possível publicar agora.' }; }
}

/** Tira do ar (volta a ser rascunho). Quem já viu continua com a marca de visto; se for publicada de novo, não reaparece para eles. */
export async function unpublishUpdate(id: string): Promise<Result> {
  try { await platformAdmin(); } catch (e) { return { error: (e as Error).message }; }
  await db.delete(platformUpdates).where(eq(platformUpdates.id, id));
  done();
  return { ok: 'Voltou a ser rascunho.' };
}

/** Envia o e-mail: "test" só para quem está logado; "all" para todos os usuários com e-mail cadastrado (uma vez por pessoa). */
export async function sendUpdateEmail(id: string, mode: 'test' | 'all'): Promise<Result & { sent?: number }> {
  let c; try { c = await platformAdmin(); } catch (e) { return { error: (e as Error).message }; }
  if (!(await emailConfigured())) return { error: NOT_CONFIGURED };
  const [u] = await db.select().from(platformUpdates).where(eq(platformUpdates.id, id));
  if (!u) return { error: 'Novidade não encontrada.' };
  const mail = updateEmail(u, await appUrl());
  let to: string[];
  if (mode === 'test') {
    const [me] = await db.select({ email: users.email }).from(users).where(eq(users.id, c.userId));
    if (!me?.email) return { error: 'Não encontrei o seu e-mail para o teste.' };
    to = [me.email];
  } else {
    const rows = await db.select({ email: users.email }).from(users).where(isNotNull(users.email));
    to = [...new Set(rows.map((r) => (r.email ?? '').trim().toLowerCase()).filter((e) => /^\S+@\S+\.\S+$/.test(e)))];
    if (!to.length) return { error: 'Nenhum usuário com e-mail cadastrado.' };
  }
  const r = await sendMail(to.map((email) => ({ to: email, ...mail })));
  if (mode === 'all' && r.sent > 0) await db.update(platformUpdates).set({ emailedAt: new Date(), emailCount: r.sent }).where(eq(platformUpdates.id, id));
  done();
  if (r.error) return { error: r.error, sent: r.sent };
  return { ok: mode === 'test' ? `E-mail de teste enviado para ${to[0]}.` : `Enviado para ${r.sent} ${r.sent === 1 ? 'pessoa' : 'pessoas'}.`, sent: r.sent };
}

/** O usuário viu (ou dispensou) o slider: não aparece de novo para ele. */
export async function markUpdatesSeen(ids: string[]): Promise<Result> {
  const c = await getCtx();
  if (!c) return { error: 'Não autorizado' };
  const clean = ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 10);
  if (!clean.length) return {};
  try {
    await db.insert(onboardingSeen).values(clean.map((id) => ({ userId: c.userId, key: seenKey(id) }))).onConflictDoNothing();
    return {};
  } catch { return { error: 'Não foi possível salvar.' }; }
}

/** Manda para o super-admin, antes de publicar, o e-mail como ficaria (com o texto que está na tela, mesmo editado). */
export async function sendDraftTest(input: { title: string; summary: string; slides: UpdateSlide[] }): Promise<Result> {
  let c; try { c = await platformAdmin(); } catch (e) { return { error: (e as Error).message }; }
  if (!(await emailConfigured())) return { error: NOT_CONFIGURED };
  const title = str(input.title, 120), slides = cleanSlides(input.slides);
  if (!title || !slides.length) return { error: 'Preencha o título e pelo menos um passo.' };
  const [me] = await db.select({ email: users.email }).from(users).where(eq(users.id, c.userId));
  if (!me?.email) return { error: 'Não encontrei o seu e-mail para o teste.' };
  const mail = updateEmail({ title, summary: str(input.summary, 500), slides }, await appUrl());
  const r = await sendMail([{ to: me.email, ...mail, subject: `[Teste] ${mail.subject}`.slice(0, 150) }]);
  return r.error ? { error: r.error } : { ok: `E-mail de teste enviado para ${me.email}. Confira a caixa de entrada (e o spam).` };
}
