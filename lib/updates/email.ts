import type { UpdateSlide } from './types';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** O e-mail de uma novidade: o resumo, os passos e um botão para abrir a página de novidades. */
export function updateEmail(u: { title: string; summary: string; slides: UpdateSlide[] }, url: string) {
  const link = url ? `${url}/admin/novidades` : '';
  const logo = url ? `${url}/icon-192.png` : ''; // arquivo público (fora da proteção de login), para o e-mail conseguir carregar
  const subject = `Novidades: ${u.title}`.slice(0, 150);
  const steps = u.slides.map((s) => `<tr><td style="padding:14px 0;border-top:1px solid #EAE5D8"><div style="font-size:16px;font-weight:700;color:#16140F;margin:0 0 4px">${esc(s.title)}</div><div style="font-size:15px;line-height:1.6;color:#4A463B">${esc(s.body)}</div></td></tr>`).join('');
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F4F1EB;padding:24px 12px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;padding:28px 28px 24px">
<tr><td style="padding-bottom:18px;border-bottom:1px solid #EAE5D8"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
${logo ? `<td style="padding-right:12px;vertical-align:middle"><img src="${esc(logo)}" width="44" height="44" alt="" style="display:block;border:0;border-radius:12px"></td>` : ''}
<td style="vertical-align:middle"><div style="font-size:19px;font-weight:800;letter-spacing:-.01em;color:#16140F;line-height:1.2">Criador de Posts</div><div style="font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#F97335;margin-top:3px">Novidades</div></td>
</tr></table></td></tr>
<tr><td style="padding-top:22px"><h1 style="font-size:24px;line-height:1.25;margin:0 0 10px;color:#16140F">${esc(u.title)}</h1>
<p style="font-size:16px;line-height:1.6;color:#4A463B;margin:0 0 14px">${esc(u.summary)}</p></td></tr>
${steps}
${link ? `<tr><td style="padding:22px 0 6px"><a href="${esc(link)}" style="display:inline-block;background:#F97335;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 22px;border-radius:12px">Ver as novidades na plataforma</a></td></tr>` : ''}
<tr><td style="padding-top:18px;font-size:12px;line-height:1.5;color:#8A8576">Você recebe este e-mail porque tem uma conta no Criador de Posts.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Criador de Posts · Novidades\n\n${u.title}\n\n${u.summary}\n\n${u.slides.map((s) => `${s.title}\n${s.body}`).join('\n\n')}${link ? `\n\nVer as novidades: ${link}` : ''}\n\nVocê recebe este e-mail porque tem uma conta no Criador de Posts.`;
  return { subject, html, text };
}
