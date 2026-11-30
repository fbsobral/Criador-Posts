'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { users } from '@/db/schema';
import { getCtx } from '@/lib/ctx';
import { EMAIL_FROM_KEY, EMAIL_KEY, NOT_CONFIGURED, emailConfigured, sendMail } from '@/lib/email';
import { deleteSetting, setSetting } from '@/lib/platform-settings';

/** Administração da plataforma (só o super-admin). */
type Result = { ok?: string; error?: string };

async function platformAdmin() {
  const c = await getCtx();
  if (!c?.isPlatformAdmin) throw new Error('Apenas o super-admin acessa esta área.');
  return c;
}
const done = () => { revalidatePath('/admin/plataforma'); revalidatePath('/admin/novidades'); };

/** Aceita "contato@dominio.com" ou "Nome <contato@dominio.com>". */
const FROM_RE = /^(?:[^<>"\r\n]{1,80}\s<[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)$/;

/** Salva o remetente e, se vier uma chave nova, a chave da API (criptografada). Chave vazia = mantém a atual. */
export async function saveEmailSettings(input: { apiKey: string; from: string }): Promise<Result> {
  let c; try { c = await platformAdmin(); } catch (e) { return { error: (e as Error).message }; }
  const from = input.from.trim(), apiKey = input.apiKey.trim();
  if (!FROM_RE.test(from)) return { error: 'O remetente precisa ser um e-mail (ex.: novidades@seudominio.com) ou "Nome <novidades@seudominio.com>".' };
  if (apiKey && !/^re_[A-Za-z0-9_\-]{10,}$/.test(apiKey)) return { error: 'A chave do Resend começa com "re_". Copie de novo no painel do Resend (API Keys).' };
  try {
    await setSetting(EMAIL_FROM_KEY, from, c.userId);
    if (apiKey) await setSetting(EMAIL_KEY, apiKey, c.userId, true);
    done();
    return { ok: apiKey ? 'Configuração salva. A chave ficou guardada com criptografia.' : 'Remetente salvo.' };
  } catch (e) { return { error: (e as Error).message || 'Não foi possível salvar.' }; }
}

export async function removeEmailSettings(): Promise<Result> {
  try { await platformAdmin(); } catch (e) { return { error: (e as Error).message }; }
  await deleteSetting(EMAIL_KEY); await deleteSetting(EMAIL_FROM_KEY);
  done();
  return { ok: 'Configuração removida.' };
}

/** Manda um e-mail simples só para o super-admin, para confirmar que a chave e o remetente funcionam. */
export async function sendConfigTest(): Promise<Result> {
  let c; try { c = await platformAdmin(); } catch (e) { return { error: (e as Error).message }; }
  if (!(await emailConfigured())) return { error: NOT_CONFIGURED };
  const [me] = await db.select({ email: users.email }).from(users).where(eq(users.id, c.userId));
  if (!me?.email) return { error: 'Não encontrei o seu e-mail.' };
  const r = await sendMail([{ to: me.email, subject: 'Teste de envio do Criador de Posts', text: 'Se você recebeu esta mensagem, o envio de e-mail está funcionando.', html: '<p style="font-family:sans-serif;font-size:15px">Se você recebeu esta mensagem, o envio de e-mail do Criador de Posts está funcionando.</p>' }]);
  return r.error ? { error: r.error } : { ok: `E-mail de teste enviado para ${me.email}. Confira a caixa de entrada (e o spam).` };
}
