import { headers } from 'next/headers';
import { getSecret, getSetting } from '@/lib/platform-settings';

/**
 * Envio de e-mail pelo Resend (https://resend.com). A chave e o remetente são configurados na tela Administração (ficam no banco, a chave criptografada);
 * se não houver nada lá, vale o que estiver em RESEND_API_KEY e EMAIL_FROM no servidor.
 */
export const EMAIL_KEY = 'email.resend_api_key';
export const EMAIL_FROM_KEY = 'email.from';

export type EmailConfig = { apiKey: string; from: string };
export type EmailStatus = { configured: boolean; source: 'admin' | 'env' | 'none'; from: string; keyHint: string; keyUnreadable: boolean };

export async function emailStatus(): Promise<EmailStatus> {
  const [stored, fromDb] = await Promise.all([getSecret(EMAIL_KEY), getSetting(EMAIL_FROM_KEY)]);
  const apiKey = stored || process.env.RESEND_API_KEY || '';
  const from = fromDb || process.env.EMAIL_FROM || '';
  const fromAdmin = !!(stored || fromDb);
  return {
    configured: !!apiKey && !!from, source: apiKey || from ? (fromAdmin ? 'admin' : 'env') : 'none',
    from, keyHint: apiKey ? `••••${apiKey.slice(-4)}` : '', keyUnreadable: stored === null && !process.env.RESEND_API_KEY,
  };
}

export async function emailConfig(): Promise<EmailConfig | null> {
  const [stored, fromDb] = await Promise.all([getSecret(EMAIL_KEY), getSetting(EMAIL_FROM_KEY)]);
  const apiKey = stored || process.env.RESEND_API_KEY || '', from = fromDb || process.env.EMAIL_FROM || '';
  return apiKey && from ? { apiKey, from } : null;
}
export const emailConfigured = async () => !!(await emailConfig());

export const NOT_CONFIGURED = 'O envio de e-mail ainda não está configurado. Configure em Administração.';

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
  const cfg = await emailConfig();
  if (!cfg) return { sent: 0, error: NOT_CONFIGURED };
  let sent = 0;
  for (let i = 0; i < mails.length; i += 100) {
    const chunk = mails.slice(i, i + 100);
    try {
      const r = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: { authorization: `Bearer ${cfg.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify(chunk.map((m) => ({ from: cfg.from, to: [m.to], subject: m.subject, html: m.html, text: m.text }))),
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
