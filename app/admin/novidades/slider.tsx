'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { markUpdatesSeen } from '@/lib/updates-actions';
import type { UpdateSlide } from '@/lib/updates/types';
import { IconBoard, IconBulb, IconImage, IconMap, IconPosts, IconSettings, IconSpark, IconTarget, IconTemplates, IconUsers, IconVideo } from '../../icons';

const ICONS: Record<string, () => React.ReactElement> = { spark: IconSpark, posts: IconPosts, image: IconImage, templates: IconTemplates, video: IconVideo, board: IconBoard, target: IconTarget, map: IconMap, bulb: IconBulb, settings: IconSettings, users: IconUsers };

export type SliderUpdate = { id: string; title: string; summary: string; slides: UpdateSlide[] };

/** Slider de novidades (mesmo visual dos guias): um passo por tela, com Voltar/Próximo, pontos de progresso e deslize no celular. */
export function UpdatesSlider({ updates, onClose, showAllLink = true }: { updates: SliderUpdate[]; onClose: () => void; showAllLink?: boolean }) {
  // a primeira tela de cada novidade é a capa (título + resumo); depois vêm os passos
  const steps = updates.flatMap((u, n) => [
    { kind: 'cover' as const, u, n },
    ...u.slides.map((s) => ({ kind: 'slide' as const, u, n, s })),
  ]);
  const [i, setI] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);
  const go = useCallback((d: number) => setI((v) => Math.min(steps.length - 1, Math.max(0, v + d))), [steps.length]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); };
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    box.current?.focus();
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [go, onClose]);
  const st = steps[i];
  if (!st) return null;
  const last = i === steps.length - 1;
  const Icon = st.kind === 'slide' ? ICONS[st.s.icon ?? ''] ?? IconSpark : IconSpark;

  return (
    <div className="gd-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="gd-modal" role="dialog" aria-modal="true" aria-labelledby="up-title" ref={box} tabIndex={-1}
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { if (touch.current === null) return; const dx = e.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); }}>
        <div className="gd-top">
          <span className="gd-kicker">Novidades</span>
          <button type="button" className="gd-skip" onClick={onClose}>{last ? 'Fechar' : 'Pular'}</button>
        </div>
        <div className="gd-prog" role="tablist" aria-label="Passos">
          {steps.map((_, k) => <button key={k} type="button" role="tab" aria-selected={k === i} aria-label={`Passo ${k + 1} de ${steps.length}`} className={k <= i ? 'on' : ''} onClick={() => setI(k)} />)}
        </div>
        <div className="gd-body" key={i}>
          <span className="gd-ic"><Icon /></span>
          {st.kind === 'cover' ? (
            <>
              {updates.length > 1 && <p className="gd-sub">Novidade {st.n + 1} de {updates.length}</p>}
              <h2 id="up-title">{st.u.title}</h2>
              <p className="gd-text">{st.u.summary}</p>
            </>
          ) : (
            <>
              <p className="gd-sub">{st.u.title}</p>
              <h2 id="up-title">{st.s.title}</h2>
              <p className="gd-text">{st.s.body}</p>
            </>
          )}
        </div>
        <div className="gd-foot">
          <button type="button" className="btn" onClick={() => go(-1)} disabled={i === 0}>Voltar</button>
          <span className="gd-count">{i + 1} / {steps.length}</span>
          {!last
            ? <button type="button" className="btn primary" onClick={() => go(1)}>Próximo</button>
            : showAllLink
              ? <Link href="/admin/novidades" className="btn primary" onClick={onClose}>Ver todas as novidades</Link>
              : <button type="button" className="btn primary" onClick={onClose}>Entendi</button>}
        </div>
      </div>
    </div>
  );
}

/** Abre sozinho quando o usuário volta e há novidades que ele ainda não viu. Espera o tour/guia de boas-vindas terminar, para não empilhar janelas. */
export function UpdatesGate({ updates }: { updates: SliderUpdate[] }) {
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!updates.length || closed) return;
    let tries = 0;
    const t = setInterval(() => {
      if (document.querySelector('.gd-back')) { if (++tries > 40) clearInterval(t); return; } // já há um guia aberto: espera
      clearInterval(t); setOpen(true);
    }, 1500);
    return () => clearInterval(t);
  }, [updates.length, closed]);
  const close = useCallback(() => {
    setOpen(false); setClosed(true);
    markUpdatesSeen(updates.map((u) => u.id)).catch(() => { /* sem conexão: aparece de novo na próxima visita */ });
  }, [updates]);
  if (!open || !updates.length) return null;
  return <UpdatesSlider updates={updates} onClose={close} />;
}
