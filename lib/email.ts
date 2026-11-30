import { headers } from 'next/headers';

/** Envio de e-mail pelo Resend (https://resend.com). Precisa de RESEND_API_KEY e EMAIL_FROM (ex.: "Criador de Posts <novidades@seudominio.com>", com o domínio verificado no Resend). */
export const emailConfigured = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;

export type Mail = { to: string; subject: string; html: string; text: string };

/** Endereço público do app (para os links nos e-mails). */
export async function appUrl(): Promise<string> {
  const env = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '');
  if (env) return env;
  const h = await headers();
  const rawHost = h.get('x-forwarded-host') ?? h.get('host');
  const host = rawHost && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost) ? rawHost : null;
  const proto = h.get('x-forwarded-proto') ?? (host?.startsWith('localhost') ? 'http' : 'https');
  return host ? `${proto}://${host}` : '';
}

/** Envia em lotes de 100. Para no primeiro erro e diz quantos já saíram. */
export async function sendMail(mails: Mail[]): Promise<{ sent: number; error?: string }> {
  if (!emailConfigured()) return { sent: 0, error: 'O envio de e-mail ainda não está configurado neste servidor (faltam RESEND_API_KEY e EMAIL_FROM).' };
  let sent = 0;
  for (let i = 0; i < mails.length; i += 100) {
    const chunk = mails.slice(i, i + 100);
    try {
      const r = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify(chunk.map((m) => ({ from: process.env.EMAIL_FROM, to: [m.to], subject: m.subject, html: m.html, text: m.text }))),
      });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { message?: string };
        return { sent, error: `O serviço de e-mail recusou o envio${j.message ? `: ${j.message}` : ` (erro ${r.status})`}.${sent ? ` ${sent} e-mails já tinham saído.` : ''}` };
      }
      sent += chunk.length;
    } catch {
      return { sent, error: `Não consegui falar com o serviço de e-mail.${sent ? ` ${sent} e-mails já tinham saído.` : ''}` };
    }
  }
  return { sent };
}
