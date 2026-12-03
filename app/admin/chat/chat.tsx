'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AGENT_NAME, type ApiMsg, type Ask, type Card, type ChatEvent } from '@/lib/chat/types';
import { IconChat } from '../../icons';

type VItem =
  | { k: 'user'; text: string }
  | { k: 'bot'; text: string }
  | { k: 'cards'; cards: Card[] }
  | { k: 'ask'; ask: Ask; answered?: string };

const STARTERS = ['Quero um roteiro de vídeo', 'Preciso de ideias de conteúdo', 'Quero escrever um artigo', 'Não sei por onde começar'];
const KIND: Record<Card['kind'], string> = { post: 'Post de imagem', roteiro: 'Roteiro de vídeo', artigo: 'Artigo', ideia: 'Ideia de conteúdo', publico: 'Público', tema: 'Tema', marca: 'Sua marca' };
const MAX_SAVED = 80;

/** Texto do assistente com negrito e listas simples (sem HTML solto). */
function Rich({ text }: { text: string }) {
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : <span key={i}>{p}</span>));
  return (
    <>
      {text.trim().split(/\n{2,}/).map((block, i) => {
        const lines = block.split('\n').filter((l) => l.trim());
        if (lines.length && lines.every((l) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(l))) {
          const ordered = /^\s*\d+[.)]/.test(lines[0]);
          const items = lines.map((l, k) => <li key={k}>{inline(l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''))}</li>);
          return ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
        }
        return <p key={i}>{lines.map((l, k) => <span key={k}>{k > 0 && <br />}{inline(l)}</span>)}</p>;
      })}
    </>
  );
}

function CardView({ card }: { card: Card }) {
  const [open, setOpen] = useState(false);
  const long = (card.body?.length ?? 0) > 320;
  return (
    <div className={`pauta-card k-${card.kind}`}>
      <div className="pauta-card-kind">{KIND[card.kind]}</div>
      <b className="pauta-card-title">{card.title}</b>
      {card.subtitle && <div className="pauta-card-sub">{card.subtitle}</div>}
      {card.body && <div className={`pauta-card-body${open || !long ? '' : ' clamp'}`}>{card.body}</div>}
      <div className="pauta-card-actions">
        {long && <button type="button" className="btn small ghost" onClick={() => setOpen((o) => !o)}>{open ? 'Mostrar menos' : 'Ler tudo'}</button>}
        {card.href && <Link href={card.href} className="btn small">{card.kind === 'roteiro' || card.kind === 'artigo' || card.kind === 'post' ? 'Abrir no editor' : 'Ver na plataforma'}</Link>}
      </div>
    </div>
  );
}

function AskView({ ask, answered, disabled, onAnswer }: { ask: Ask; answered?: string; disabled: boolean; onAnswer: (a: string) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <div className="pauta-ask">
      <div className="pauta-ask-q">{ask.question}</div>
      <div className="pauta-opts">
        {ask.options.map((o) => {
          const on = answered ? answered.split(' · ').includes(o) : picked.includes(o);
          return (
            <button key={o} type="button" className={`pauta-opt${on ? ' on' : ''}`} disabled={!!answered || disabled}
              onClick={() => (ask.multiple ? setPicked((p) => (p.includes(o) ? p.filter((x) => x !== o) : [...p, o])) : onAnswer(o))}>
              {ask.multiple && <span className="pauta-box" aria-hidden>{on ? '✓' : ''}</span>}{o}
            </button>
          );
        })}
      </div>
      {ask.multiple && !answered && <button type="button" className="btn small primary" disabled={!picked.length || disabled} onClick={() => onAnswer(picked.join(' · '))}>Confirmar</button>}
      {!answered && <div className="pauta-ask-hint">Ou escreva a sua resposta aqui embaixo.</div>}
    </div>
  );
}

export function Chat({ brandId, brandName, firstName, hasKey, onClose, onExpand, launch, initialMessage = '' }: { brandId: string; brandName: string; firstName: string; hasKey: boolean; /** Um pedido novo vindo de um atalho (botão do Início, menu): começa uma conversa nova com ele. */ launch?: { text: string; n: number }; /** Na janelinha: abre o chat em tela cheia. */ onExpand?: () => void; /** Primeiro pedido vindo de um atalho (ex.: botão do Início): começa uma conversa nova com ele. */ initialMessage?: string; /** Quando o chat está no balão: mostra o botão de fechar. */ onClose?: () => void }) {
  const KEY = `pauta:v1:${brandId}`;
  const [view, setView] = useState<VItem[]>([]);
  const [api, setApi] = useState<ApiMsg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');
  const [loaded, setLoaded] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  // a conversa fica neste navegador (por marca)
  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s && Array.isArray(s.view) && Array.isArray(s.api)) { setView(s.view); setApi(s.api); } } catch { /* sem armazenamento */ }
    setLoaded(true);
  }, [KEY]);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(KEY, JSON.stringify({ view: view.slice(-MAX_SAVED), api: api.slice(-60) })); } catch { /* cheio ou bloqueado */ }
  }, [view, api, loaded, KEY]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [view, busy, status]);
  useEffect(() => { const el = box.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight + (el.offsetHeight - el.clientHeight), 180)}px`; } }, [text]);

  const lastAsk = (() => { const l = view[view.length - 1]; return l && l.k === 'ask' && !l.answered ? l.ask : null; })();

  const run = useCallback(async (msgs: ApiMsg[]) => {
    setBusy(true); setErr(''); setStatus('Pensando…');
    const ctl = new AbortController(); abort.current = ctl;
    let finished = false;
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: msgs }), signal: ctl.signal });
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({}));
        if (j.reset) { setView([]); setApi([]); setErr('A conversa ficou fora de sincronia e recomeçou do zero. Pode mandar sua mensagem de novo.'); return; }
        throw new Error(j.error || `Não consegui falar com a ${AGENT_NAME} agora.`);
      }
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = '';
      const handle = (e: ChatEvent) => {
        if (e.t === 'status') setStatus(e.text);
        else if (e.t === 'text') { setStatus('Pensando…'); setView((v) => [...v, { k: 'bot', text: e.text }]); }
        else if (e.t === 'cards') setView((v) => [...v, { k: 'cards', cards: e.cards }]);
        else if (e.t === 'ask') setView((v) => [...v, { k: 'ask', ask: e.ask }]);
        else if (e.t === 'done') { finished = true; setApi([...msgs, ...e.messages]); }
        else if (e.t === 'error') { finished = true; setErr(e.text); if (e.reset) { setView([]); setApi([]); } }
      };
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) { try { handle(JSON.parse(line)); } catch { /* linha incompleta */ } } }
      }
      if (!finished) setErr(`A conexão caiu antes de a ${AGENT_NAME} terminar. O que ela já criou está na plataforma; toque em "Tentar de novo" para continuar.`);
    } catch (e) {
      if ((e as Error).name === 'AbortError') setErr(`Você parou de esperar. Se a ${AGENT_NAME} já tinha começado a criar algo, vai aparecer na plataforma.`);
      else setErr(e instanceof Error ? e.message : 'Algo deu errado.');
    } finally { setBusy(false); setStatus(''); abort.current = null; }
  }, []);

  // atalho do Início: um pedido novo começa uma conversa nova
  const started = useRef(false);
  useEffect(() => {
    if (!loaded || started.current || !initialMessage || !hasKey) return;
    started.current = true;
    try { window.history.replaceState(null, '', window.location.pathname); } catch { /* sem histórico */ }
    const msg: ApiMsg = { role: 'user', content: initialMessage };
    setView([{ k: 'user', text: initialMessage }]); setApi([msg]); run([msg]);
  }, [loaded, initialMessage, hasKey, run]);

  const lastLaunch = useRef(0);
  useEffect(() => {
    if (!loaded || !launch || launch.n === lastLaunch.current || !hasKey || busy) return;
    lastLaunch.current = launch.n;
    const msg: ApiMsg = { role: 'user', content: launch.text };
    setView([{ k: 'user', text: launch.text }]); setApi([msg]); run([msg]);
  }, [loaded, launch, hasKey, busy, run]);

  const send = (said: string) => {
    const s = said.trim();
    if (!s || busy) return;
    const msg: ApiMsg = lastAsk ? { role: 'user', content: [{ type: 'tool_result', tool_use_id: lastAsk.id, content: `Resposta do usuário: ${s}` }] } : { role: 'user', content: s };
    setView((v) => [...v.map((x, i) => (i === v.length - 1 && x.k === 'ask' && !x.answered ? { ...x, answered: s } : x)), { k: 'user', text: s }]);
    const next = [...api, msg]; setApi(next); setText('');
    run(next);
  };
  const reset = () => { abort.current?.abort(); setView([]); setApi([]); setErr(''); setText(''); try { localStorage.removeItem(KEY); } catch { /* sem armazenamento */ } };
  const retry = () => { if (api.length && api[api.length - 1].role === 'user') run(api); };

  return (
    <div className="pauta">
      <header className="pauta-head">
        <span className="pauta-av"><IconChat /></span>
        <div><b>{AGENT_NAME}</b><small>Assistente de conteúdo de {brandName}</small></div>
        {view.length > 0 && <button type="button" className="btn small ghost" onClick={reset}>Nova conversa</button>}
        {onExpand && <button type="button" className="btn small ghost" onClick={onExpand} aria-label="Abrir em tela cheia" title="Abrir em tela cheia">⤢</button>}
        {onClose && <button type="button" className="btn small ghost" onClick={onClose} aria-label="Fechar o chat">✕</button>}
      </header>

      <div className="pauta-scroll">
        <div className="pauta-col">
          {view.length === 0 && (
            <div className="pauta-empty">
              <h1>{firstName ? `Oi, ${firstName}!` : 'Oi!'} Eu sou a {AGENT_NAME}.</h1>
              <p>Me conte o que você precisa e eu cuido do resto: ideias, roteiros de vídeo, artigos. Se faltar alguma informação sobre a sua marca ou o seu público, eu pergunto e já deixo tudo organizado.</p>
              {!hasKey && <div className="notice err">A IA ainda não está configurada neste servidor.</div>}
              <div className="pauta-starters">{STARTERS.map((s) => <button key={s} type="button" className="pauta-opt" onClick={() => send(s)} disabled={busy || !hasKey}>{s}</button>)}</div>
            </div>
          )}
          {view.map((it, i) => {
            if (it.k === 'user') return <div key={i} className="pauta-msg me"><div className="pauta-bubble">{it.text}</div></div>;
            if (it.k === 'bot') return <div key={i} className="pauta-msg"><span className="pauta-mini"><IconChat /></span><div className="pauta-bubble rich"><Rich text={it.text} /></div></div>;
            if (it.k === 'cards') return <div key={i} className="pauta-cards">{it.cards.map((c, k) => <CardView key={k} card={c} />)}</div>;
            return <div key={i} className="pauta-msg"><span className="pauta-mini"><IconChat /></span><AskView ask={it.ask} answered={it.answered} disabled={busy || i !== view.length - 1} onAnswer={send} /></div>;
          })}
          {busy && <div className="pauta-msg"><span className="pauta-mini"><IconChat /></span><div className="pauta-bubble working" role="status"><span className="vd-spin" aria-hidden /> {status || 'Pensando…'} <button type="button" className="vd-link" onClick={() => abort.current?.abort()}>parar de esperar</button></div></div>}
          {err && <div className="notice err pauta-err" role="alert"><span>{err}</span>{api.length > 0 && api[api.length - 1].role === 'user' && <button type="button" className="btn small" onClick={retry} disabled={busy}>Tentar de novo</button>}</div>}
          <div ref={bottom} />
        </div>
      </div>

      <form className="pauta-composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <div className="pauta-col">
          <div className="pauta-input">
            <textarea ref={box} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={lastAsk ? 'Escolha uma opção acima ou escreva a sua resposta…' : 'Escreva ou fale o que você quer criar…'} aria-label={`Mensagem para a ${AGENT_NAME}`} maxLength={4000} disabled={!hasKey}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
            <button type="submit" className="btn primary pauta-send" disabled={busy || !text.trim() || !hasKey} aria-label="Enviar">Enviar</button>
          </div>
        </div>
      </form>
    </div>
  );
}
