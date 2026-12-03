'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AGENT_NAME } from '@/lib/chat/types';
import { Chat } from './chat';

/** Balão no canto de todas as telas: abre o chat sem sair da página em que a pessoa está. Na própria página do chat ele some. */
export function ChatBubble({ brandId, brandName, hasKey }: { brandId: string; brandName: string; hasKey: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  const [launch, setLaunch] = useState<{ text: string; n: number } | undefined>();
  // botões do Início e o item "Chat" do menu abrem a janelinha daqui, com um pedido (ou sem)
  useEffect(() => {
    const h = (e: Event) => {
      const m = (e as CustomEvent<{ message?: string }>).detail?.message;
      setEverOpened(true); setOpen(true);
      if (m) setLaunch({ text: m, n: Date.now() });
    };
    window.addEventListener('clara:open', h);
    return () => window.removeEventListener('clara:open', h);
  }, []);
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
          <Chat brandId={brandId} brandName={brandName} firstName="" hasKey={hasKey} launch={launch} onClose={() => setOpen(false)} onExpand={() => { setOpen(false); router.push('/admin/chat'); }} />
        </div>
      )}
      <button type="button" className={`chat-bubble${open ? ' on' : ''}`} onClick={() => { setEverOpened(true); setOpen((o) => !o); }} aria-expanded={open} aria-label={open ? 'Fechar o chat' : `Falar com a ${AGENT_NAME}`} title={open ? 'Fechar o chat' : `Falar com a ${AGENT_NAME}`}>
        {open ? <span aria-hidden className="chat-bubble-x">✕</span> : <><span className="chat-bubble-label">Pergunte à {AGENT_NAME}</span><span className="chat-bubble-av" aria-hidden>{AGENT_NAME.slice(0, 1)}</span></>}
      </button>
    </>
  );
}
