'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { publishUpdate, sendDraftTest, sendUpdateEmail, unpublishUpdate } from '@/lib/updates-actions';
import type { PublishedUpdate, UpdateDraft, UpdateSlide } from '@/lib/updates/types';
import { UpdatesSlider } from './slider';

const fmt = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

function Steps({ slides }: { slides: UpdateSlide[] }) {
  return <ol className="up-steps">{slides.map((s, i) => <li key={i}><b>{s.title}</b><span>{s.body}</span></li>)}</ol>;
}

/** Tela de novidades: todos veem o que foi publicado (com o passo a passo); o super-admin também vê os rascunhos e envia por e-mail. */
export function UpdatesView({ published, drafts, isAdmin, recipients, emailReady }: { published: PublishedUpdate[]; drafts: UpdateDraft[]; isAdmin: boolean; recipients: number; emailReady: boolean }) {
  const [replay, setReplay] = useState<PublishedUpdate | null>(null);
  const [editing, setEditing] = useState<UpdateDraft | null>(null);
  const [preview, setPreview] = useState<UpdateDraft | null>(null);
  return (
    <>
      <div className="page-head"><div><h1>Novidades</h1><p>O que mudou na plataforma, em linguagem simples.</p></div></div>

      {published.length === 0 && <div className="card-surface up-empty">Ainda não há novidades publicadas. Quando houver, elas aparecem aqui e você é avisado ao entrar.</div>}
      <div className="up-list">
        {published.map((u) => (
          <article key={u.id} className="card-surface up-card">
            <div className="up-date">{fmt(u.publishedAt)}</div>
            <h2>{u.title}</h2>
            <p className="up-sum">{u.summary}</p>
            <Steps slides={u.slides} />
            <div className="row-actions"><button type="button" className="btn small" onClick={() => setReplay(u)}>Ver em slides</button></div>
            {isAdmin && <AdminBar u={u} recipients={recipients} emailReady={emailReady} />}
          </article>
        ))}
      </div>

      {isAdmin && (
        <>
          <div className="section-title" style={{ marginTop: 28 }}><h2>Rascunhos</h2><span className="pill dark">super-admin</span></div>
          <p className="muted" style={{ margin: '0 0 12px' }}>Os rascunhos são preparados pela Claude depois de combinarmos o que vale contar. Revise, ajuste o texto se quiser e publique.</p>
          {!emailReady && <div className="notice warn" style={{ marginBottom: 12 }}>O envio por e-mail ainda não está configurado. <Link href="/admin/plataforma" className="vd-link">Configurar em Administração</Link>. Publicar e o slider funcionam sem isso.</div>}
          {drafts.length === 0 && <div className="card-surface up-empty">Nenhum rascunho no momento.</div>}
          <div className="up-list">
            {drafts.map((d) => (
              <article key={d.slug} className="card-surface up-card draft">
                <div className="up-date">Rascunho · {fmt(d.date)}</div>
                <h2>{d.title}</h2>
                <p className="up-sum">{d.summary}</p>
                <Steps slides={d.slides} />
                <DraftActions draft={d} emailReady={emailReady} onPreview={() => setPreview(d)} onPublish={() => setEditing(d)} />
              </article>
            ))}
          </div>
        </>
      )}

      {replay && <UpdatesSlider updates={[replay]} onClose={() => setReplay(null)} showAllLink={false} />}
      {preview && <UpdatesSlider updates={[{ id: 'previa', title: preview.title, summary: preview.summary, slides: preview.slides }]} onClose={() => setPreview(null)} showAllLink={false} />}
      {editing && <PublishModal key={editing.slug} draft={editing} emailReady={emailReady} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Botões do rascunho: ver o slider como o usuário veria, receber o e-mail de teste e publicar. */
function DraftActions({ draft, emailReady, onPreview, onPublish }: { draft: UpdateDraft; emailReady: boolean; onPreview: () => void; onPublish: () => void }) {
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  return (
    <>
      <div className="row-actions">
        <button type="button" className="btn small" onClick={onPreview}>Ver como slider</button>
        <button type="button" className="btn small" disabled={pending || !emailReady} onClick={() => start(async () => setMsg(await sendDraftTest(draft)))} title={emailReady ? 'Manda o e-mail só para você' : 'Configure o envio de e-mail em Administração'}>{pending ? 'Enviando…' : 'Enviar teste para mim'}</button>
        <button type="button" className="btn primary small" onClick={onPublish}>Revisar e publicar</button>
      </div>
      {msg.ok && <div className="notice ok">{msg.ok}</div>}
      {msg.error && <div className="notice err">{msg.error}</div>}
    </>
  );
}

function AdminBar({ u, recipients, emailReady }: { u: PublishedUpdate; recipients: number; emailReady: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok?: string; error?: string }>) => start(async () => { const r = await fn(); setMsg(r); router.refresh(); });
  return (
    <div className="up-admin">
      <div className="up-admin-row">
        <b>E-mail</b>
        <span className="muted">{u.emailedAt ? `Enviado em ${fmt(u.emailedAt)} para ${u.emailCount} ${u.emailCount === 1 ? 'pessoa' : 'pessoas'}.` : 'Ainda não enviado.'}</span>
        <button type="button" className="btn small" disabled={pending || !emailReady} onClick={() => run(() => sendUpdateEmail(u.id, 'test'))} title={emailReady ? 'Manda o e-mail só para você ver como fica' : 'Configure o envio de e-mail primeiro'}>Enviar teste para mim</button>
        <button type="button" className="btn small primary" disabled={pending || !emailReady || !recipients}
          onClick={() => { if (confirm(`Enviar "${u.title}" por e-mail para ${recipients} ${recipients === 1 ? 'pessoa' : 'pessoas'}?${u.emailedAt ? '\n\nAtenção: este e-mail já foi enviado antes e as pessoas vão receber de novo.' : ''}`)) run(() => sendUpdateEmail(u.id, 'all')); }}>
          {pending ? 'Enviando…' : `Enviar para todos (${recipients})`}
        </button>
        <button type="button" className="btn small ghost danger" disabled={pending} onClick={() => { if (confirm('Tirar esta novidade do ar? Ela volta a ser rascunho.')) run(() => unpublishUpdate(u.id)); }}>Despublicar</button>
      </div>
      {msg.ok && <div className="notice ok">{msg.ok}</div>}
      {msg.error && <div className="notice err">{msg.error}</div>}
    </div>
  );
}

function PublishModal({ draft, emailReady, onClose }: { draft: UpdateDraft; emailReady: boolean; onClose: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState(draft.title);
  const [summary, setSummary] = useState(draft.summary);
  const [slides, setSlides] = useState<UpdateSlide[]>(draft.slides);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const [showSlider, setShowSlider] = useState(false);
  const set = (i: number, p: Partial<UpdateSlide>) => setSlides((l) => l.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const publish = () => start(async () => {
    const r = await publishUpdate({ slug: draft.slug, title, summary, slides });
    setMsg(r);
    if (r.ok) { router.refresh(); setTimeout(onClose, 900); }
  });
  return (
    <div className="pe-overlay center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pe-modal pu-modal up-modal" role="dialog" aria-modal="true" aria-label="Publicar novidade">
        <header><h2>Revisar e publicar</h2><button type="button" className="btn small ghost" onClick={onClose} aria-label="Fechar">✕</button></header>
        <div className="pe-modal-body">
          <label className="field">Título<input type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></label>
          <label className="field">Resumo (a capa do slider e o início do e-mail)<textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={500} /></label>
          <div className="lbl" style={{ marginTop: 6 }}>Passos do slider</div>
          {slides.map((s, i) => (
            <div key={i} className="up-edit-slide">
              <div className="up-edit-head"><b>Passo {i + 1}</b><button type="button" className="btn small ghost danger" onClick={() => setSlides((l) => l.filter((_, k) => k !== i))} disabled={slides.length <= 1}>Remover</button></div>
              <input type="text" value={s.title} onChange={(e) => set(i, { title: e.target.value })} maxLength={90} placeholder="Título do passo" aria-label={`Título do passo ${i + 1}`} />
              <textarea rows={3} value={s.body} onChange={(e) => set(i, { body: e.target.value })} maxLength={700} placeholder="Explique em poucas frases" aria-label={`Texto do passo ${i + 1}`} />
            </div>
          ))}
          {slides.length < 12 && <button type="button" className="btn small" onClick={() => setSlides((l) => [...l, { title: '', body: '' }])}>+ Adicionar passo</button>}
          {msg.error && <div className="notice err">{msg.error}</div>}
          {msg.ok && <div className="notice ok">{msg.ok}</div>}
        </div>
        <footer>
          <span className="up-foot-l">
            <button type="button" className="btn small" onClick={() => setShowSlider(true)} disabled={!title.trim() || !slides.some((s) => s.title.trim() && s.body.trim())}>Ver como slider</button>
            <button type="button" className="btn small" disabled={pending || !emailReady || !title.trim()} onClick={() => start(async () => setMsg(await sendDraftTest({ title, summary, slides })))} title={emailReady ? 'Manda o e-mail, com o texto que está aqui, só para você' : 'Configure o envio de e-mail em Administração'}>Enviar teste para mim</button>
          </span>
          <button type="button" className="btn primary" disabled={pending || !title.trim()} onClick={publish}>{pending ? 'Aguarde…' : 'Publicar'}</button>
        </footer>
        {showSlider && <UpdatesSlider updates={[{ id: 'previa', title, summary, slides: slides.filter((s) => s.title.trim() && s.body.trim()) }]} onClose={() => setShowSlider(false)} showAllLink={false} />}
      </div>
    </div>
  );
}
