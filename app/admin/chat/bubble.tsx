'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AGENT_NAME } from '@/lib/chat/types';
import { IconChat } from '../../icons';
import { Chat } from './chat';

/** Balão no canto de todas as telas: abre o chat sem sair da página em que a pessoa está. Na própria página do chat ele some. */
export function ChatBubble({ brandId, brandName, hasKey }: { brandId: string; brandName: string; hasKey: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [open]);
  if (path.startsWith('/admin/chat')) return null;
  return (
    <>
      {everOpened && (
        <div className={`chat-panel${open ? ' open' : ''}`} role="dialog" aria-label={`Chat com a ${AGENT_NAME}`} aria-hidden={!open}>
          <Chat brandId={brandId} brandName={brandName} firstName="" hasKey={hasKey} onClose={() => setOpen(false)} />
        </div>
      )}
      <button type="button" className={`chat-bubble${open ? ' on' : ''}`} onClick={() => { setEverOpened(true); setOpen((o) => !o); }} aria-expanded={open} aria-label={open ? 'Fechar o chat' : `Falar com a ${AGENT_NAME}`} title={open ? 'Fechar o chat' : `Falar com a ${AGENT_NAME}`}>
        {open ? <span aria-hidden className="chat-bubble-x">✕</span> : <><IconChat /><span className="chat-bubble-label">{AGENT_NAME}</span></>}
      </button>
    </>
  );
}
