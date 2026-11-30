'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { removeEmailSettings, saveEmailSettings, sendConfigTest } from '@/lib/platform-actions';
import type { EmailStatus } from '@/lib/email';

/** Chave do Resend e remetente dos e-mails da plataforma (novidades). A chave nunca volta para a tela: só os 4 últimos caracteres. */
export function EmailSettings({ status }: { status: EmailStatus }) {
  const router = useRouter();
  const [apiKey, setApiKey] = useState('');
  const [from, setFrom] = useState(status.from);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok?: string; error?: string }>, after?: () => void) => start(async () => { const r = await fn(); setMsg(r); if (r.ok) { after?.(); router.refresh(); } });
  const dirty = apiKey.trim() !== '' || from.trim() !== status.from;
  return (
    <section className="card-surface form-card plat-card">
      <div className="id-fhead">
        <b style={{ fontFamily: 'var(--font-head)', fontSize: 17 }}>E-mail das novidades</b>
        <span className={`pill ${status.configured ? 'dark' : 'draft'}`}>{status.configured ? 'Configurado' : 'Não configurado'}</span>
      </div>
      <p className="muted" style={{ margin: '0 0 12px' }}>
        Os e-mails saem pelo <b>Resend</b> (resend.com). Crie uma conta lá, verifique o domínio de onde os e-mails vão sair e gere uma chave em <i>API Keys</i>.
        {status.source === 'env' && ' Hoje o envio usa as variáveis do servidor (RESEND_API_KEY e EMAIL_FROM); o que você salvar aqui passa a valer no lugar delas.'}
      </p>
      {status.keyUnreadable && <div className="notice warn" style={{ marginBottom: 12 }}>A chave que estava guardada não pôde ser lida (o segredo do servidor mudou). Digite a chave de novo.</div>}
      <label className="field">Chave da API do Resend
        <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete="new-password" data-no-voice placeholder={status.keyHint ? `Guardada (${status.keyHint}). Deixe em branco para manter.` : 're_...'} />
      </label>
      <label className="field">Remetente (quem aparece como autor do e-mail)
        <input type="text" name="sender" value={from} onChange={(e) => setFrom(e.target.value)} data-no-voice placeholder="Criador de Posts <novidades@seudominio.com>" />
        <small className="muted">O domínio precisa estar verificado no Resend.</small>
      </label>
      {msg.error && <div className="notice err">{msg.error}</div>}
      {msg.ok && <div className="notice ok">{msg.ok}</div>}
      <div className="row-actions">
        <button type="button" className="btn primary" disabled={pending || !dirty || !from.trim()} onClick={() => run(() => saveEmailSettings({ apiKey, from }), () => setApiKey(''))}>{pending ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" className="btn" disabled={pending || !status.configured} onClick={() => run(sendConfigTest)} title={status.configured ? 'Manda um e-mail simples para você' : 'Salve a configuração primeiro'}>Enviar e-mail de teste para mim</button>
        {status.source === 'admin' && <button type="button" className="btn ghost danger" disabled={pending} onClick={() => { if (confirm('Remover a chave e o remetente guardados aqui?')) run(removeEmailSettings, () => { setApiKey(''); setFrom(''); }); }}>Remover</button>}
      </div>
    </section>
  );
}
